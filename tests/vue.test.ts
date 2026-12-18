import {
    createApp,
    createSSRApp,
    h,
    nextTick,
    resolveDirective,
    shallowRef,
    withDirectives,
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, test, vi } from 'vitest';
import { ImgTextSelectionRuntime } from '../src';
import {
    createImgTextSelectionPlugin,
    useImgTextSelection,
    useImgTextSelectionDelegate,
} from '../src/vue';

function setup() {
    const root = document.createElement('div');
    document.body.append(root);
    const engine = {
        recognize: vi.fn(async () => ({
            width: 1,
            height: 1,
            lines: [],
            backend: 'wasm' as const,
        })),
        dispose: vi.fn(),
    };
    return { root, engine, runtime: new ImgTextSelectionRuntime({ engine }) };
}

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

test('hydrates an existing image and binds only on the client', async () => {
    const { root, runtime } = setup();
    const attach = vi.spyOn(runtime, 'attach');
    const component = {
        setup() {
            const { imageRef } = useImgTextSelection({ runtime });
            return () => h('img', { ref: imageRef });
        },
    };
    root.innerHTML = await renderToString(createSSRApp(component));
    const image = root.querySelector('img')!;
    expect(attach).not.toHaveBeenCalled();
    const app = createSSRApp(component);
    app.mount(root);
    await nextTick();
    expect(attach).toHaveBeenCalledOnce();
    expect(attach.mock.calls[0]![0]).toBe(image);
    app.unmount();
    expect(attach.mock.results[0]!.value.state.status).toBe('disposed');
    await runtime.dispose();
});

test('updates directive callbacks in place and rebinds only changed settings', async () => {
    const { runtime, root, engine } = setup();
    const delegate = vi.spyOn(runtime, 'delegate');
    const attach = vi.spyOn(runtime, 'attach');
    const callback = shallowRef(vi.fn());
    const selector = shallowRef('img');
    const app = createApp({
        setup() {
            const directive = resolveDirective('img-text-selection')!;
            return () =>
                h('main', [
                    withDirectives(h('section', { innerHTML: '<img class="item">' }), [
                        [
                            directive,
                            { selector: selector.value, onStateChange: callback.value },
                            undefined,
                            { delegate: true },
                        ],
                    ]),
                    withDirectives(h('img', { src: 'single.png' }), [
                        [directive, { onStateChange: callback.value }],
                    ]),
                ]);
        },
    });
    app.use(createImgTextSelectionPlugin({ runtime })).mount(root);
    const first = callback.value;
    callback.value = vi.fn();
    await nextTick();
    expect(delegate).toHaveBeenCalledOnce();
    expect(attach).toHaveBeenCalledOnce();
    const item = root.querySelector('img')!;
    item.click();
    expect(callback.value).toHaveBeenCalledWith({ status: 'recognizing' }, item);
    root.querySelectorAll('img')[1]!.click();
    expect(callback.value).toHaveBeenCalledWith({ status: 'recognizing' });
    expect(first).toHaveBeenCalledExactlyOnceWith({ status: 'idle' });
    selector.value = 'img.other';
    await nextTick();
    expect(delegate).toHaveBeenCalledTimes(2);
    expect(delegate.mock.results[0]!.value.state.status).toBe('disposed');
    item.click();
    expect(engine.recognize).toHaveBeenCalledTimes(2);
    app.unmount();
    expect(delegate.mock.results[1]!.value.state.status).toBe('disposed');
    expect(runtime.disposed).toBe(false);
    await runtime.dispose();
});

test('uses the plugin runtime, tracks manual state and disposes replaced template refs', async () => {
    const { runtime, root } = setup();
    const attach = vi.spyOn(runtime, 'attach');
    let selection!: ReturnType<typeof useImgTextSelection>;
    const key = shallowRef(1);
    const app = createApp({
        setup() {
            selection = useImgTextSelection({ trigger: 'manual' });
            return () => (key.value ? h('img', { ref: selection.imageRef, key: key.value }) : null);
        },
    });
    app.use(createImgTextSelectionPlugin({ runtime })).mount(root);
    await nextTick();
    const binding = selection.binding.value!;
    expect(binding).toBe(attach.mock.results[0]!.value);
    binding.image.click();
    expect(selection.state.value.status).toBe('idle');
    await selection.activate();
    expect(selection.state.value.status).toBe('active');
    key.value++;
    await nextTick();
    expect(binding.state.status).toBe('disposed');
    expect(selection.binding.value?.image).toBe(root.querySelector('img'));
    key.value = 0;
    await nextTick();
    expect(selection.binding.value).toBeNull();
    expect(selection.state.value.status).toBe('idle');
    app.unmount();
    await runtime.dispose();
});

test('delegate prioritizes explicit runtime, updates callbacks and follows container replacement', async () => {
    const { root, runtime } = setup();
    const plugin = setup().runtime;
    const delegate = vi.spyOn(runtime, 'delegate');
    const callback = shallowRef(vi.fn());
    const key = shallowRef(1);
    let selection!: ReturnType<typeof useImgTextSelectionDelegate>;
    const app = createApp({
        setup() {
            selection = useImgTextSelectionDelegate({
                runtime,
                get onStateChange() {
                    return callback.value;
                },
            });
            return () => h('section', { ref: selection.containerRef, key: key.value }, [h('img')]);
        },
    });
    app.use(createImgTextSelectionPlugin({ runtime: plugin })).mount(root);
    await nextTick();
    callback.value = vi.fn();
    const image = root.querySelector('img')!;
    image.click();
    expect(selection.activeImage.value).toBe(image);
    expect(callback.value).toHaveBeenCalledWith({ status: 'recognizing' }, image);
    const old = selection.activeBinding.value!;
    key.value++;
    await nextTick();
    expect(old.state.status).toBe('disposed');
    expect(selection.activeImage.value).toBeNull();
    expect(delegate).toHaveBeenCalledTimes(2);
    root.querySelector('img')!.click();
    selection.deactivate();
    expect(selection.state.value.status).toBe('idle');
    app.unmount();
    expect(delegate.mock.results[1]!.value.state.status).toBe('disposed');
    await runtime.dispose();
    await plugin.dispose();
});

test.each([true, false])(
    'shares one owned runtime across children (plugin: %s)',
    async (plugin) => {
        vi.useFakeTimers();
        const attach = vi.spyOn(ImgTextSelectionRuntime.prototype, 'attach');
        const child = {
            setup() {
                const { imageRef } = useImgTextSelection();
                return () => h('img', { ref: imageRef });
            },
        };
        const app = createApp({ render: () => h('div', [h(child), h(child)]) });
        if (plugin) app.use(createImgTextSelectionPlugin());
        app.mount(setup().root);
        await nextTick();
        const [runtime, other] = attach.mock.contexts as ImgTextSelectionRuntime[];
        expect(runtime).toBe(other);
        app.unmount();
        expect(runtime!.disposed).toBe(plugin);
        vi.advanceTimersByTime(30_000);
        expect(runtime!.disposed).toBe(true);
    },
);