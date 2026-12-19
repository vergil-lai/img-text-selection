import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { OcrWorkerResponse } from '../src/worker-protocol';

const { create, run } = vi.hoisted(() => ({ create: vi.fn(), run: vi.fn() }));
vi.mock('onnxruntime-web/webgpu', () => ({
    env: { wasm: {} },
    InferenceSession: { create },
}));
vi.mock('../src/ocr/pipeline', () => ({ runOcrPipeline: run }));

const decode = vi.fn();
let worker: EventTarget;

beforeEach(async () => {
    vi.resetModules();
    vi.resetAllMocks();
    worker = new EventTarget();
    vi.stubGlobal('addEventListener', worker.addEventListener.bind(worker));
    vi.stubGlobal('navigator', { gpu: {} });
    vi.stubGlobal('fetch', async () => Response.json(['A']));
    vi.stubGlobal(
        'createImageBitmap',
        decode.mockResolvedValue({ width: 1, height: 1, close() {} }),
    );
    vi.stubGlobal(
        'OffscreenCanvas',
        class {
            getContext() {
                return {
                    drawImage() {},
                    getImageData: () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
                };
            }
        },
    );
    create.mockImplementation(async () => ({ release: vi.fn() }));
    run.mockResolvedValue([
        {
            text: 'A',
            confidence: 1,
            box: [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
        },
    ]);
    await import('../src/ocr.worker');
});

afterEach(() => {
    vi.unstubAllGlobals();
});

function recognize() {
    return new Promise<OcrWorkerResponse>((resolve) => {
        vi.stubGlobal('postMessage', (response: OcrWorkerResponse) => {
            if (response.type !== 'progress') resolve(response);
        });
        const data = { type: 'recognize', taskId: 'image', image: new ArrayBuffer(1), assets: {} };
        worker.dispatchEvent(new MessageEvent('message', { data }));
    });
}

test('a bad image after WebGPU success is decoded once and leaves the sessions usable', async () => {
    await expect(recognize()).resolves.toMatchObject({ result: { backend: 'webgpu' } });
    decode.mockRejectedValueOnce(new Error('bad image'));
    await expect(recognize()).resolves.toMatchObject({ type: 'error', code: 'decode_failed' });
    expect(decode).toHaveBeenCalledTimes(2);
    await expect(recognize()).resolves.toMatchObject({ result: { backend: 'webgpu' } });
    expect(create).toHaveBeenCalledTimes(2);
});

test('reuses decoded pixels when WebGPU inference needs a WASM retry', async () => {
    run.mockRejectedValueOnce(new Error('GPU failed'));
    await expect(recognize()).resolves.toMatchObject({ result: { backend: 'wasm' } });
    expect(decode).toHaveBeenCalledOnce();
});

test('does not retry an empty OCR result on WASM', async () => {
    run.mockResolvedValueOnce([]);
    await expect(recognize()).resolves.toMatchObject({ type: 'error', code: 'no_reliable_text' });
    expect(run).toHaveBeenCalledOnce();
});

test('releases both sessions if loading the dictionary fails', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    const detection = { release: vi.fn() };
    const recognition = { release: vi.fn() };
    create.mockResolvedValueOnce(detection).mockResolvedValueOnce(recognition);
    await expect(recognize()).resolves.toMatchObject({ type: 'error' });
    expect(detection.release).toHaveBeenCalledOnce();
    expect(recognition.release).toHaveBeenCalledOnce();
});