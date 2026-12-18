import { afterEach, describe, expect, test, vi } from 'vitest';
import { ImgTextSelectionRuntime } from '../src';
import type { OcrResult } from '../src';

const result: OcrResult = { width: 10, height: 10, backend: 'wasm', lines: [] };
const recognize = vi.fn(async (_image: HTMLImageElement) => result);
const engine = { recognize, dispose: vi.fn() };
let runtime: ImgTextSelectionRuntime;

function gallery(trigger: 'manual' | 'click' = 'click') {
    runtime = new ImgTextSelectionRuntime({ engine, trigger, cache: { maxEntries: 0 } });
    const container = document.createElement('article');
    const image = new Image();
    image.src = 'first.png';
    container.append(image);
    document.body.append(container);
    return { container, image };
}

afterEach(async () => {
    await runtime.dispose();
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

describe('trigger', () => {
    test('defaults to click and supports per-image manual activation and load invalidation', async () => {
        const { image } = gallery();
        const listen = vi.spyOn(image, 'addEventListener');
        const binding = runtime.attach('img', { trigger: 'manual' });
        expect(listen.mock.calls.map(([name]) => name)).toEqual(['load']);
        image.click();
        expect(recognize).not.toHaveBeenCalled();
        await binding.activate();
        expect(binding.state.status).toBe('active');
        image.src = 'new.png';
        image.dispatchEvent(new Event('load'));
        expect(binding.state.status).toBe('idle');
        binding.dispose();
        const automatic = runtime.attach(image);
        image.click();
        expect(automatic.state.status).toBe('recognizing');
    });

    test('overrides a manual runtime with click', () => {
        const { image } = gallery('manual');
        runtime.attach(image);
        image.click();
        expect(recognize).not.toHaveBeenCalled();
        runtime.attach(image, { trigger: 'click' });
        image.click();
        expect(recognize).toHaveBeenCalledOnce();
    });
});

describe('delegate', () => {
    test('binds lazily on actual image clicks, including later insertions, without consuming events', async () => {
        const { container, image } = gallery('manual');
        const attach = vi.spyOn(runtime, 'attach');
        const delegation = runtime.delegate('article', { selector: '.document img' });
        const listener = vi.fn();
        const off = delegation.subscribe(listener);
        expect(listener).toHaveBeenCalledWith({ status: 'idle' }, null);
        const wrapper = document.createElement('div');
        wrapper.className = 'document';
        container.append(wrapper);
        image.click();
        wrapper.click();
        expect(attach).not.toHaveBeenCalled();
        wrapper.append(image);
        const business = vi.fn();
        document.body.addEventListener('click', business, { once: true });
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        expect(image.dispatchEvent(click)).toBe(true);
        expect(business).toHaveBeenCalledOnce();
        const binding = delegation.activeBinding;
        image.click();
        await vi.waitFor(() => expect(delegation.state.status).toBe('active'));
        image.click();
        expect(delegation.activeBinding).toBe(binding);
        expect(attach).toHaveBeenCalledExactlyOnceWith(image, { trigger: 'manual' });
        expect(recognize).toHaveBeenCalledOnce();
        expect(document.querySelectorAll('.img-text-selection-host')).toHaveLength(1);
        expect(listener).toHaveBeenCalledTimes(3);
        off();
        delegation.deactivate();
        expect(listener).toHaveBeenCalledTimes(3);
        expect(delegation.activeImage).toBeNull();
        image.click();
        expect(delegation.activeBinding).toBe(binding);
        binding!.dispose();
        image.click();
        expect(delegation.activeBinding).not.toBe(binding);
    });

    test('releases replaced or moved images, keeping in-container moves alive', async () => {
        const { image, container } = gallery();
        const delegation = runtime.delegate(container);
        image.click();
        const first = delegation.activeBinding!;
        const next = new Image();
        image.replaceWith(next);
        await vi.waitFor(() => expect(first.state.status).toBe('disposed'));
        expect(delegation.activeBinding).toBeNull();
        next.click();
        const second = delegation.activeBinding!;
        container.append(next);
        await vi.waitFor(() => expect(second.state.status).toBe('active'));
        document.body.append(next);
        await vi.waitFor(() => expect(second.state.status).toBe('disposed'));
        expect(delegation.state.status).toBe('idle');
    });

    test.each([true, false])(
        'borrows attached bindings without taking ownership (attach first: %s)',
        async (first) => {
            const { container, image } = gallery();
            const external = first ? runtime.attach(image) : null;
            const outer = runtime.delegate(document.body);
            const inner = runtime.delegate(container);
            const binding = external ?? runtime.attach(image);
            const activate = vi.spyOn(binding, 'activate');
            image.click();
            expect(activate).toHaveBeenCalledOnce();
            expect(inner.activeBinding).toBe(binding);
            expect(outer.activeImage).toBeNull();
            inner.dispose();
            inner.dispose();
            await vi.waitFor(() => expect(binding.state.status).toBe('active'));
            expect(inner.state.status).toBe('disposed');
            binding.deactivate();
            image.click();
            expect(outer.activeBinding).toBe(binding);
            expect(inner.activeBinding).toBeNull();
        },
    );

    test('ignores stale async results on switch, dispose and runtime shutdown', async () => {
        const { image, container } = gallery();
        const other = new Image();
        other.src = 'second.png';
        container.append(other);
        let finish!: (result: OcrResult) => void;
        recognize.mockReturnValueOnce(
            new Promise((resolve) => {
                finish = resolve;
            }),
        );
        const outer = runtime.delegate(document.body);
        const inner = runtime.delegate(container);
        image.click();
        const first = inner.activeBinding!;
        expect(outer.activeImage).toBeNull();
        other.click();
        expect(first.state.status).toBe('idle');
        finish(result);
        await vi.waitFor(() => expect(inner.state.status).toBe('active'));
        expect(inner.activeImage).toBe(other);
        expect(document.querySelectorAll('.img-text-selection-host')).toHaveLength(1);
        inner.dispose();
        expect(first.state.status).toBe('disposed');
        image.click();
        const last = outer.activeBinding!;
        await runtime.dispose();
        image.click();
        expect(last.state.status).toBe('disposed');
        expect(outer.activeImage).toBeNull();
        expect(outer.state.status).toBe('disposed');
        expect(recognize).toHaveBeenCalledTimes(3);
        expect(document.querySelector('.img-text-selection-host')).toBeNull();
        expect(() => runtime.delegate(container)).toThrow(/disposed/);
    });

    test('moving a borrowed image releases only the old subscription', async () => {
        const { image, container } = gallery();
        const other = document.createElement('section');
        document.body.append(other);
        const binding = runtime.attach(image);
        const from = runtime.delegate(container);
        const to = runtime.delegate(other);
        image.click();
        other.append(image);
        image.click();
        await vi.waitFor(() => expect(from.activeImage).toBeNull());
        expect(to.activeBinding).toBe(binding);
        expect(to.state.status).toBe('active');
        expect(recognize).toHaveBeenCalledOnce();
    });

    test('forwards errors with the image and allows retry', async () => {
        const { image, container } = gallery();
        const error = new Error('failed');
        recognize.mockRejectedValueOnce(error);
        const onStateChange = vi.fn();
        const onError = vi.fn();
        const delegation = runtime.delegate(container, { onError, onStateChange });
        image.click();
        await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(error, image));
        expect(onStateChange).toHaveBeenCalledWith({ status: 'error', error }, image);
        image.click();
        await vi.waitFor(() => expect(delegation.state.status).toBe('active'));
    });
});