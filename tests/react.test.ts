import { act, createElement as h, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ImgTextSelectionRuntime } from '../src';
import {
    ImgTextSelectionProvider as Provider,
    useImgTextSelection,
    useImgTextSelectionDelegate,
} from '../src/react';

function mockRuntime() {
    const engine = {
        recognize: vi.fn(async () => ({
            width: 1,
            height: 1,
            lines: [],
            backend: 'wasm' as const,
        })),
        dispose: vi.fn(),
    };
    return { runtime: new ImgTextSelectionRuntime({ engine }), engine };
}

const container = document.createElement('div');
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    document.body.append(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test('keeps a stable ref, swaps conditional nodes and uses latest callbacks in StrictMode', async () => {
    const { runtime, engine } = mockRuntime();
    const attach = vi.spyOn(runtime, 'attach');
    let selection!: ReturnType<typeof useImgTextSelection>;
    let onStateChange = vi.fn();
    function App({ id }: { id: number }) {
        selection = useImgTextSelection({ runtime, trigger: 'manual', onStateChange });
        return id ? h('img', { key: id, ref: selection.ref }) : null;
    }
    const render = (id: number) => act(() => root.render(h(StrictMode, null, h(App, { id }))));
    render(1);
    const { ref, binding } = selection;
    const count = attach.mock.calls.length;
    onStateChange = vi.fn();
    render(1);
    expect(selection.ref).toBe(ref);
    expect(attach).toHaveBeenCalledTimes(count);
    expect(selection.binding).toBe(binding);
    binding!.image.click();
    expect(engine.recognize).not.toHaveBeenCalled();
    await act(async () => {
        await selection.activate();
    });
    expect(selection.state.status).toBe('active');
    expect(onStateChange).toHaveBeenCalledWith({ status: 'recognizing' });
    expect(engine.recognize).toHaveBeenCalledOnce();
    act(() => selection.deactivate());
    expect(selection.state.status).toBe('idle');
    render(2);
    expect(binding!.state.status).toBe('disposed');
    expect(selection.binding?.image).toBe(container.querySelector('img'));
    const next = selection.binding!;
    render(0);
    expect(next.state.status).toBe('disposed');
    expect(selection.binding).toBeNull();
    expect(selection.state.status).toBe('idle');
    expect(runtime.disposed).toBe(false);
    await runtime.dispose();
});

test('delegates dynamic images and tracks callbacks, selector and container changes', async () => {
    const { runtime, engine } = mockRuntime();
    const delegate = vi.spyOn(runtime, 'delegate');
    let selection!: ReturnType<typeof useImgTextSelectionDelegate>;
    let onError = vi.fn();
    const onStateChange = vi.fn();
    function Gallery({ selector, id }: { selector: string; id: number }) {
        selection = useImgTextSelectionDelegate({ runtime, selector, onError, onStateChange });
        return h('section', { ref: selection.ref, key: id });
    }
    const render = (selector: string, id = 1) =>
        act(() => root.render(h(Gallery, { id, selector })));
    render('img');
    onError = vi.fn();
    render('img');
    expect(delegate).toHaveBeenCalledOnce();
    const image = new Image();
    container.querySelector('section')!.append(image);
    const error = new Error('failed');
    engine.recognize.mockRejectedValueOnce(error);
    await act(async () => image.click());
    expect(onError).toHaveBeenCalledExactlyOnceWith(error, image);
    expect(selection.state.status).toBe('error');
    await act(async () => image.click());
    expect(onStateChange).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' }),
        image,
    );
    expect(selection.activeImage).toBe(image);
    const old = selection.activeBinding!;
    render('img.other');
    expect(old.state.status).toBe('disposed');
    image.click();
    expect(selection.activeImage).toBeNull();
    render('img.other', 2);
    expect(delegate.mock.results[1]!.value.state.status).toBe('disposed');
    act(() => root.render(null));
    expect(delegate.mock.results[2]!.value.state.status).toBe('disposed');
    await runtime.dispose();
});

test('hydrates the server node before attaching and detaches on unmount', async () => {
    const { runtime, engine } = mockRuntime();
    const host = document.createElement('div');
    document.body.append(host);
    const tree = h(Child, { runtime });
    host.innerHTML = renderToString(tree);
    const image = host.querySelector('img')!;
    let hydrated!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
        hydrated = hydrateRoot(host, tree);
    });
    expect(host.querySelector('img')).toBe(image);
    await act(async () => image.click());
    expect(engine.recognize).toHaveBeenCalledOnce();
    act(() => hydrated.unmount());
    expect(document.querySelector('.img-text-selection-host')).toBeNull();
    host.remove();
    await runtime.dispose();
});

function Child({ runtime }: { runtime?: ImgTextSelectionRuntime }) {
    const selection = useImgTextSelection(runtime ? { runtime } : {});
    return h('img', { ref: selection.ref });
}

test('uses nested providers and explicit overrides without disposing borrowed runtimes', () => {
    const outer = mockRuntime().runtime;
    const inner = mockRuntime().runtime;
    const explicit = mockRuntime().runtime;
    const attach = vi.spyOn(ImgTextSelectionRuntime.prototype, 'attach');
    act(() =>
        root.render(
            h(
                Provider,
                { runtime: outer },
                h(Child),
                h(Provider, { runtime: inner }, h(Child), h(Child, { runtime: explicit })),
            ),
        ),
    );
    expect(attach.mock.contexts).toEqual([outer, inner, explicit]);
    act(() => root.render(null));
    for (const runtime of [outer, inner, explicit]) {
        expect(runtime.disposed).toBe(false);
        void runtime.dispose();
    }
});

test.each([false, true])(
    'shares a runtime across children and cleans up (provider: %s)',
    (provider) => {
        vi.useFakeTimers();
        const attach = vi.spyOn(ImgTextSelectionRuntime.prototype, 'attach');
        const render = (count: number) => {
            const children = Array.from({ length: count }, (_, key) => h(Child, { key }));
            act(() =>
                root.render(
                    h(
                        StrictMode,
                        null,
                        provider
                            ? h(Provider, { options: { trigger: 'manual' } }, children)
                            : children,
                    ),
                ),
            );
        };
        render(3);
        const [runtime] = attach.mock.contexts as ImgTextSelectionRuntime[];
        expect(runtime).toBeInstanceOf(ImgTextSelectionRuntime);
        expect(new Set(attach.mock.contexts).size).toBe(1);
        render(1);
        vi.advanceTimersByTime(30_000);
        expect(runtime!.disposed).toBe(false);
        render(3);
        expect(new Set(attach.mock.contexts).size).toBe(1);
        act(() => root.render(null));
        expect(attach.mock.results.every(({ value }) => value.state.status === 'disposed')).toBe(
            true,
        );
        expect(runtime!.disposed).toBe(provider);
        if (!provider) {
            render(1);
            expect(attach.mock.contexts.at(-1)).toBe(runtime);
            act(() => root.render(null));
        }
        vi.advanceTimersByTime(30_000);
        expect(runtime!.disposed).toBe(true);
    },
);