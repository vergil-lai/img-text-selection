import tinyPackage from '../runtime-assets/tiny/package.json';
import smallPackage from '../runtime-assets/small/package.json';
import tiny from '@img-text-selection/model-ppocrv6-tiny';
import type {
    OcrEngine,
    OcrModel,
    OcrModelSource,
    OcrResult,
    ImgTextSelectionOptions,
} from './runtime';
import type { OcrWorkerAssets, OcrWorkerRequest, OcrWorkerResponse } from './worker-protocol';

type WorkerFactory = () => Worker;
type ImageReader = (image: HTMLImageElement) => Promise<ArrayBuffer>;

interface WorkerEngineOptions {
    model?: ImgTextSelectionOptions['model'];
    assetBaseUrl?: string | undefined;
    workerFactory?: WorkerFactory;
    readImage?: ImageReader;
}

interface PendingTask {
    resolve: (result: OcrResult) => void;
    reject: (error: Error) => void;
}

function jsDelivrDirectory(pkg: Pick<OcrModel, 'name' | 'version'>) {
    return `https://cdn.jsdelivr.net/npm/${pkg.name}@${pkg.version}/`;
}

export const JSDELIVR_MODELS = {
    ppocrv6Tiny: jsDelivrDirectory(tinyPackage),
    ppocrv6Small: jsDelivrDirectory(smallPackage),
} as const;

const bundledOrt = {
    wasm: '__IMG_TEXT_SELECTION_ASSET__./assets/ort/ort-wasm-simd-threaded.asyncify.wasm',
    wasmModule: '__IMG_TEXT_SELECTION_ASSET__./assets/ort/ort-wasm-simd-threaded.asyncify.mjs',
};

type ModelFiles = Pick<OcrModel, 'det' | 'rec' | 'dictionary'>;

function modelFiles(source: OcrModelSource): ModelFiles {
    if (typeof source !== 'string') {
        if (!source?.det || !source.rec || !source.dictionary) {
            throw new TypeError('Expected a model package or model directory URL');
        }
        return source;
    }
    const url = new URL(source, /^(?:\.{1,2})?\//.test(source) ? document.baseURI : undefined);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new TypeError('Expected an HTTP or HTTPS model directory URL');
    }
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    return {
        det: new URL('det.onnx', url).href,
        rec: new URL('rec.onnx', url).href,
        dictionary: new URL('dictionary.json', url).href,
    };
}

/** 在页面中解析相对路径，避免 Worker 按自身脚本地址解析。 */
function resolveAssets(
    assetBaseUrl: string | undefined,
    detection: ModelFiles,
    recognition: ModelFiles,
): OcrWorkerAssets {
    const base = assetBaseUrl ? new URL(assetBaseUrl, document.baseURI) : undefined;
    if (base && !base.pathname.endsWith('/')) base.pathname += '/';
    return {
        detection: detection.det,
        recognition: recognition.rec,
        dictionary: recognition.dictionary,
        wasm: base
            ? new URL('ort/ort-wasm-simd-threaded.asyncify.wasm', base).href
            : bundledOrt.wasm,
        wasmModule: base
            ? new URL('ort/ort-wasm-simd-threaded.asyncify.mjs', base).href
            : bundledOrt.wasmModule,
    };
}

/** 读取图片源字节并遵循图片元素声明的跨域凭据策略。 */
async function readImageBytes(image: HTMLImageElement): Promise<ArrayBuffer> {
    const source = image.currentSrc || image.src;
    if (!source) throw new Error('Image source is empty');
    const response = await fetch(source, {
        credentials: image.crossOrigin === 'use-credentials' ? 'include' : 'same-origin',
    });
    if (!response.ok) throw new Error(`Image request failed: ${response.status}`);
    return response.arrayBuffer();
}

function defaultWorkerFactory(): Worker {
    return new Worker(new URL('./ocr.worker.ts', import.meta.url), { type: 'module' });
}

/** 通过模块 Worker 执行 OCR，并管理在途任务与 Worker 生命周期。 */
export class WorkerOcrEngine implements OcrEngine {
    readonly #assetBaseUrl: string | undefined;
    readonly #detection: ModelFiles;
    readonly #recognition: ModelFiles;
    readonly #workerFactory: WorkerFactory;
    readonly #readImage: ImageReader;
    readonly #pending = new Map<string, PendingTask>();
    #worker: Worker | undefined;
    #disposed = false;

    constructor(options: WorkerEngineOptions = {}) {
        const { model = tiny } = options;
        const mixed = typeof model === 'object' && 'detection' in model;
        this.#detection = modelFiles(mixed ? model.detection : model);
        this.#recognition = mixed ? modelFiles(model.recognition) : this.#detection;
        this.#assetBaseUrl = options.assetBaseUrl;
        this.#workerFactory = options.workerFactory ?? defaultWorkerFactory;
        this.#readImage = options.readImage ?? readImageBytes;
    }

    /** 将图片字节转交给 Worker，并等待关联任务的识别结果。 */
    async recognize(image: HTMLImageElement): Promise<OcrResult> {
        if (this.#disposed) throw new Error('OCR engine has been disposed');
        const bytes = await this.#readImage(image);
        if (this.#disposed) throw new Error('OCR engine has been disposed');
        const worker = this.#ensureWorker();
        const taskId = crypto.randomUUID();
        const request: OcrWorkerRequest = {
            type: 'recognize',
            taskId,
            image: bytes,
            assets: resolveAssets(this.#assetBaseUrl, this.#detection, this.#recognition),
        };
        return new Promise<OcrResult>((resolve, reject) => {
            this.#pending.set(taskId, { resolve, reject });
            try {
                worker.postMessage(request, [bytes]);
            } catch (error) {
                this.#pending.delete(taskId);
                reject(
                    error instanceof Error
                        ? error
                        : new Error('Failed to send image to OCR worker'),
                );
            }
        });
    }

    /** 拒绝在途任务并终止 Worker。 */
    dispose(): void {
        if (this.#disposed) return;
        this.#disposed = true;
        const error = new Error('OCR engine has been disposed');
        for (const task of this.#pending.values()) task.reject(error);
        this.#pending.clear();
        this.#worker?.removeEventListener('message', this.#handleMessage);
        this.#worker?.removeEventListener('error', this.#handleError);
        this.#worker?.terminate();
        this.#worker = undefined;
    }

    #ensureWorker(): Worker {
        if (this.#worker) return this.#worker;
        const worker = this.#workerFactory();
        worker.addEventListener('message', this.#handleMessage);
        worker.addEventListener('error', this.#handleError);
        this.#worker = worker;
        return worker;
    }

    readonly #handleMessage = (event: MessageEvent<OcrWorkerResponse>): void => {
        const response = event.data;
        if (response.type === 'progress') return;
        const task = this.#pending.get(response.taskId);
        if (!task) return;
        this.#pending.delete(response.taskId);
        if (response.type === 'result') task.resolve(response.result);
        else {
            this.#resetWorker();
            task.reject(Object.assign(new Error(response.message), { code: response.code }));
        }
    };

    readonly #handleError = (event: ErrorEvent): void => {
        const error = new Error(event.message || 'OCR worker failed');
        for (const task of this.#pending.values()) task.reject(error);
        this.#pending.clear();
        this.#resetWorker();
    };

    #resetWorker(): void {
        this.#worker?.removeEventListener('message', this.#handleMessage);
        this.#worker?.removeEventListener('error', this.#handleError);
        this.#worker?.terminate();
        this.#worker = undefined;
    }
}