import tinyModel from '@img-text-selection/model-ppocrv6-tiny';
import smallModel from '../runtime-assets/small';
import { describe, expect, test, vi } from 'vitest';
import { createImgTextSelection, JSDELIVR_MODELS } from '../src/index';
import { WorkerOcrEngine } from '../src/worker-engine';
import type { OcrResult } from '../src/runtime';

const result: OcrResult = {
    width: 100,
    height: 50,
    backend: 'wasm',
    lines: [],
};

class FakeWorker extends EventTarget {
    readonly postMessage = vi.fn((message: { type: string; taskId: string }) => {
        if (message.type !== 'recognize') return;
        queueMicrotask(() => {
            this.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'result', taskId: message.taskId, result },
                }),
            );
        });
    });
    readonly terminate = vi.fn();
}

class FailingWorker extends EventTarget {
    readonly postMessage = vi.fn((message: { type: string; taskId: string }) => {
        queueMicrotask(() => {
            this.dispatchEvent(
                new MessageEvent('message', {
                    data: {
                        type: 'error',
                        taskId: message.taskId,
                        code: 'init_failed',
                        message: 'init failed',
                    },
                }),
            );
        });
    });
    readonly terminate = vi.fn();
}

describe('WorkerOcrEngine', () => {
    test('lazily reuses one worker and transfers image bytes', async () => {
        const worker = new FakeWorker();
        const workerFactory = vi.fn(() => worker as unknown as Worker);
        const readImage = vi.fn(async () => new Uint8Array([1, 2, 3]).buffer);
        const engine = new WorkerOcrEngine({
            workerFactory,
            readImage,
        });
        const image = document.createElement('img');

        await expect(engine.recognize(image)).resolves.toEqual(result);
        await expect(engine.recognize(image)).resolves.toEqual(result);

        expect(workerFactory).toHaveBeenCalledTimes(1);
        expect(readImage).toHaveBeenCalledTimes(2);
        expect(worker.postMessage).toHaveBeenCalledWith(
            {
                type: 'recognize',
                taskId: expect.any(String),
                image: expect.any(ArrayBuffer),
                assets: {
                    detection: tinyModel.det,
                    recognition: tinyModel.rec,
                    dictionary: tinyModel.dictionary,
                    wasm: expect.stringContaining('/ort/ort-wasm-simd-threaded.asyncify.wasm'),
                    wasmModule: expect.stringContaining('/ort/ort-wasm-simd-threaded.asyncify.mjs'),
                },
            },
            [expect.any(ArrayBuffer)],
        );
    });

    const bundled = '__IMG_TEXT_SELECTION_ASSET__./assets/';
    const tiny = new URL('.', tinyModel.det).href;
    const small = new URL('.', smallModel.det).href;
    const local = new URL('/ocr-assets/', document.baseURI).href;
    const remote = 'https://models.example.com/ocr/small/';
    test.each([
        [undefined, tiny, tiny],
        [tinyModel, tiny, tiny],
        [smallModel, small, small],
        [JSDELIVR_MODELS.ppocrv6Small, JSDELIVR_MODELS.ppocrv6Small, JSDELIVR_MODELS.ppocrv6Small],
        ['https://models.example.com/ocr/small', remote, remote],
        ['/ocr-assets/', local, local],
        [{ detection: tinyModel, recognition: remote }, tiny, remote],
        [{ detection: remote, recognition: tinyModel }, remote, tiny],
        [{ detection: '/ocr-assets', recognition: tinyModel }, local, tiny],
        [
            { detection: remote, recognition: JSDELIVR_MODELS.ppocrv6Tiny },
            remote,
            JSDELIVR_MODELS.ppocrv6Tiny,
        ],
        [{ detection: tinyModel, recognition: smallModel }, tiny, small],
        [{ detection: smallModel, recognition: tinyModel }, small, tiny],
    ] as const)('uses bundled ONNX Runtime with model %j', async (model, det, rec) => {
        const worker = new FakeWorker();
        vi.stubGlobal(
            'Worker',
            vi.fn(function () {
                return worker;
            }),
        );
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(new ArrayBuffer(1))),
        );
        const runtime = createImgTextSelection(model ? { model } : {});
        try {
            expect(Worker).not.toHaveBeenCalled();
            expect(fetch).not.toHaveBeenCalled();
            const image = document.createElement('img');
            image.src = '/image.png';
            await runtime.recognize(image);
            expect(worker.postMessage).toHaveBeenCalledWith(
                expect.objectContaining({
                    assets: {
                        detection: det + 'det.onnx',
                        recognition: rec + 'rec.onnx',
                        dictionary: rec + 'dictionary.json',
                        wasm: bundled + 'ort/ort-wasm-simd-threaded.asyncify.wasm',
                        wasmModule: bundled + 'ort/ort-wasm-simd-threaded.asyncify.mjs',
                    },
                }),
                [expect.any(ArrayBuffer)],
            );
        } finally {
            await runtime.dispose();
            vi.unstubAllGlobals();
        }
    });

    test('terminates the worker on dispose', async () => {
        const worker = new FakeWorker();
        const engine = new WorkerOcrEngine({
            workerFactory: () => worker as unknown as Worker,
            readImage: async () => new ArrayBuffer(0),
        });
        await engine.recognize(document.createElement('img'));

        await engine.dispose();

        expect(worker.terminate).toHaveBeenCalledOnce();
        await expect(engine.recognize(document.createElement('img'))).rejects.toThrow('disposed');
    });

    test('recreates a worker after a task error so retry can recover', async () => {
        const failed = new FailingWorker();
        const recovered = new FakeWorker();
        const workerFactory = vi
            .fn<() => Worker>()
            .mockReturnValueOnce(failed as unknown as Worker)
            .mockReturnValueOnce(recovered as unknown as Worker);
        const engine = new WorkerOcrEngine({
            workerFactory,
            readImage: async () => new ArrayBuffer(0),
        });

        await expect(engine.recognize(document.createElement('img'))).rejects.toThrow(
            'init failed',
        );
        await expect(engine.recognize(document.createElement('img'))).resolves.toEqual(result);

        expect(failed.terminate).toHaveBeenCalledOnce();
        expect(workerFactory).toHaveBeenCalledTimes(2);
    });
});