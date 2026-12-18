import { afterEach, describe, expect, test, vi } from 'vitest';
import { ImgTextSelectionRuntime } from '../src/runtime';
import type { OcrEngine, OcrResult } from '../src/runtime';

const result: OcrResult = {
    width: 300,
    height: 160,
    backend: 'wasm',
    lines: [
        {
            text: '可选择文字',
            confidence: 0.99,
            box: [
                [20, 20],
                [220, 20],
                [220, 60],
                [20, 60],
            ],
        },
    ],
};

function image(src: string): HTMLImageElement {
    const element = document.createElement('img');
    element.src = src;
    Object.defineProperties(element, {
        naturalWidth: { configurable: true, value: 300 },
        naturalHeight: { configurable: true, value: 160 },
        complete: { configurable: true, value: true },
    });
    document.body.append(element);
    return element;
}

describe('ImgTextSelectionRuntime', () => {
    afterEach(() => {
        vi.useRealTimers();
        document.body.replaceChildren();
    });

    test('activates a selectable layer and reuses the in-memory result', async () => {
        const recognize = vi.fn(async () => result);
        const engine: OcrEngine = { recognize, dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const binding = runtime.attach(image('data:image/png;base64,first'));
        const states: string[] = [];
        binding.subscribe((state) => states.push(state.status));

        await binding.activate();

        expect(states).toContain('recognizing');
        expect(binding.state).toMatchObject({ status: 'active', backend: 'wasm' });
        expect(document.querySelector('.img-text-selection-text-layer')?.textContent).toBe(
            '可选择文字',
        );

        binding.deactivate();
        await binding.activate();

        expect(recognize).toHaveBeenCalledTimes(1);
        expect(recognize).toHaveBeenCalledWith(binding.image);
        await runtime.dispose();
    });

    test('bounds the default cache and evicts the least recently used result', async () => {
        const runtime = new ImgTextSelectionRuntime({
            engine: { recognize: vi.fn(), dispose: vi.fn() },
        });
        for (let i = 0; i < 100; i++) runtime.cache(String(i), result);
        expect(runtime.cached('0')).toBe(result);

        runtime.cache('100', result);
        expect(runtime.cached('1')).toBeUndefined();
        expect(runtime.cached('0')).toBe(result);
        expect(runtime.cached('100')).toBe(result);
        await runtime.dispose();
    });

    test('recognizes again at the TTL boundary even after a cache hit', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        const engine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine, cache: { ttl: 100 } });
        const binding = runtime.attach(image('first.png'));

        await binding.activate();
        vi.advanceTimersByTime(99);
        await binding.activate();
        expect(engine.recognize).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1);
        await binding.activate();
        expect(engine.recognize).toHaveBeenCalledTimes(2);
        await runtime.dispose();
    });

    test('reclaims expired results before evicting live ones', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        const engine = { recognize: vi.fn(), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine, cache: { maxEntries: 2 } });
        runtime.cache('old', result);
        vi.advanceTimersByTime(1);
        runtime.cache('live', result);
        expect(runtime.cached('old')).toBe(result);

        vi.advanceTimersByTime(3_599_999);
        runtime.cache('new', result);
        expect(runtime.cached('live')).toBe(result);
        expect(runtime.cached('old')).toBeUndefined();
        await runtime.dispose();
    });

    test.each([{ maxEntries: 0 }, { ttl: 0 }])('disables caching with %j', async (cache) => {
        const engine = { recognize: vi.fn(), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine, cache });
        runtime.cache('first', result);
        expect(runtime.cached('first')).toBeUndefined();
        await runtime.dispose();
    });

    test.each([{ maxEntries: NaN }, { maxEntries: 1.5 }, { ttl: -1 }, { ttl: Infinity }])(
        'rejects invalid cache options %j',
        (cache) => {
            const engine = { recognize: vi.fn(), dispose: vi.fn() };
            expect(() => new ImgTextSelectionRuntime({ engine, cache })).toThrow(RangeError);
        },
    );

    test('disposes all bindings on a removed image and watches later attachments', async () => {
        const engine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const element = image('first.png');
        const first = runtime.attach(element);
        const second = runtime.attach(element);
        await first.activate();

        element.remove();
        await vi.waitFor(() => expect(first.state.status).toBe('disposed'));
        expect(second.state.status).toBe('disposed');
        expect(document.querySelector('.img-text-selection-host')).toBeNull();
        element.click();
        expect(document.querySelector('.img-text-selection-host')).toBeNull();

        const next = runtime.attach(image('first.png'));
        await next.activate();
        expect(engine.recognize).toHaveBeenCalledTimes(1);
        next.image.remove();
        await vi.waitFor(() => expect(next.state.status).toBe('disposed'));
        await runtime.dispose();
    });

    test('disposes a removed subtree without releasing moved or not yet mounted images', async () => {
        const engine = { recognize: vi.fn(), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const container = document.createElement('div');
        document.body.append(container);
        const child = image('removed.png');
        container.append(child);
        const removed = runtime.attach(child);
        const moved = runtime.attach(image('moved.png'));
        const pending = runtime.attach(document.createElement('img'));
        container.append(moved.image);
        document.body.append(moved.image);
        container.remove();

        await vi.waitFor(() => expect(removed.state.status).toBe('disposed'));
        expect(moved.state.status).toBe('idle');
        expect(pending.state.status).toBe('idle');
        document.body.append(pending.image);
        pending.image.remove();
        await vi.waitFor(() => expect(pending.state.status).toBe('disposed'));
        await runtime.dispose();
    });

    test('ignores recognition completed after automatic disposal', async () => {
        let finish!: (result: OcrResult) => void;
        const recognition = new Promise<OcrResult>((resolve) => {
            finish = resolve;
        });
        const runtime = new ImgTextSelectionRuntime({
            engine: { recognize: () => recognition, dispose: vi.fn() },
        });
        const binding = runtime.attach(image('first.png'));
        const activation = binding.activate();
        binding.image.remove();
        await vi.waitFor(() => expect(binding.state.status).toBe('disposed'));
        finish(result);
        await activation;
        expect(document.querySelector('.img-text-selection-host')).toBeNull();
        expect(binding.state.status).toBe('disposed');
        await runtime.dispose();
    });

    test('keeps only one binding active in a runtime', async () => {
        const engine: OcrEngine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const first = runtime.attach(image('data:image/png;base64,first'));
        const second = runtime.attach(image('data:image/png;base64,second'));

        await first.activate();
        await second.activate();

        expect(first.state.status).toBe('idle');
        expect(second.state.status).toBe('active');
        expect(document.querySelectorAll('.img-text-selection-text-layer')).toHaveLength(1);
        await runtime.dispose();
    });

    test('invalidates the old layer when the image source changes', async () => {
        const engine: OcrEngine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const element = image('data:image/png;base64,first');
        const binding = runtime.attach(element);
        await binding.activate();

        element.src = 'data:image/png;base64,second';
        element.dispatchEvent(new Event('load'));

        expect(binding.state.status).toBe('idle');
        expect(document.querySelector('.img-text-selection-text-layer')).toBeNull();
        await runtime.dispose();
    });

    test('keeps the overlay aligned when the page layout moves', async () => {
        const engine: OcrEngine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const element = image('data:image/png;base64,moving');
        let rect = { left: 10, top: 20, width: 300, height: 160 };
        vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => ({
            ...rect,
            right: rect.left + rect.width,
            bottom: rect.top + rect.height,
            x: rect.left,
            y: rect.top,
            toJSON: () => ({}),
        }));
        const binding = runtime.attach(element);
        await binding.activate();
        rect = { left: 40, top: 60, width: 600, height: 320 };

        window.dispatchEvent(new Event('scroll'));

        const host = document.querySelector<HTMLElement>('.img-text-selection-host')!;
        expect(host.style.cssText).toContain('left: 40px');
        expect(host.style.cssText).toContain('top: 60px');
        expect(host.style.cssText).toContain('width: 600px');
        expect(host.style.cssText).toContain('height: 320px');
        await runtime.dispose();
    });

    test('attaches an image via a CSS selector', async () => {
        const engine: OcrEngine = { recognize: vi.fn(async () => result), dispose: vi.fn() };
        const runtime = new ImgTextSelectionRuntime({ engine });
        const element = image('data:image/png;base64,selector');
        element.id = 'document';

        const binding = runtime.attach('#document');
        await binding.activate();

        expect(binding.image).toBe(element);
        expect(engine.recognize).toHaveBeenCalledWith(element);
        await runtime.dispose();
    });

    test('throws when a CSS selector matches no element', () => {
        const runtime = new ImgTextSelectionRuntime({
            engine: { recognize: vi.fn(), dispose: vi.fn() },
        });

        expect(() => runtime.attach('#missing')).toThrowError(
            'No element matches the selector "#missing"',
        );
    });

    test('throws when a CSS selector matches a non-image element', () => {
        const runtime = new ImgTextSelectionRuntime({
            engine: { recognize: vi.fn(), dispose: vi.fn() },
        });
        const div = document.createElement('div');
        div.id = 'not-an-image';
        document.body.append(div);

        expect(() => runtime.attach('#not-an-image')).toThrowError(
            'Selector "#not-an-image" matched a <div> element, expected an <img>',
        );
    });

    test('shows an inline retry action after recognition fails', async () => {
        const recognize = vi
            .fn<() => Promise<OcrResult>>()
            .mockRejectedValueOnce(new Error('model failed'))
            .mockResolvedValueOnce(result);
        const runtime = new ImgTextSelectionRuntime({ engine: { recognize, dispose: vi.fn() } });
        const binding = runtime.attach(image('data:image/png;base64,retry'));

        await binding.activate();
        expect(binding.state.status).toBe('error');
        const retry = document.querySelector<HTMLButtonElement>('.img-text-selection-retry')!;
        expect(retry.textContent).toBe('重试');

        retry.click();
        await vi.waitFor(() => expect(binding.state.status).toBe('active'));
        expect(recognize).toHaveBeenCalledTimes(2);
        await runtime.dispose();
    });
});