import type { ImgTextSelectionBinding, ImgTextSelectionState } from './runtime';

export type ImgTextSelectionContainer = HTMLElement | string;

export interface ImgTextSelectionDelegateOptions {
    selector?: string;
    onStateChange?: (state: ImgTextSelectionState, image: HTMLImageElement) => void;
    onError?: (error: unknown, image: HTMLImageElement) => void;
}

type Subscriber = (state: ImgTextSelectionState, image: HTMLImageElement | null) => void;

export interface ImgTextSelectionDelegation {
    readonly container: HTMLElement;
    readonly activeImage: HTMLImageElement | null;
    readonly activeBinding: ImgTextSelectionBinding | null;
    readonly state: ImgTextSelectionState;
    subscribe(subscriber: Subscriber): () => void;
    deactivate(): void;
    dispose(): void;
}

// 只标记实际命中的事件，让最内层匹配的委托处理，保留正常冒泡。
const handled = new WeakSet<Event>();

export function createDelegation(
    target: ImgTextSelectionContainer,
    options: ImgTextSelectionDelegateOptions,
    bindingFor: (image: HTMLImageElement) => ImgTextSelectionBinding,
    cleanup: () => void,
): ImgTextSelectionDelegation & { releaseMovedImage(): void } {
    const element = typeof target === 'string' ? document.querySelector(target) : target;
    if (!(element instanceof HTMLElement))
        throw new Error(`Expected an HTML container for "${target}"`);
    const container = element;
    const selector = options.selector ?? 'img';
    const subscribers = new Set<Subscriber>();
    let active: ImgTextSelectionBinding | null = null;
    let state: ImgTextSelectionState = { status: 'idle' };
    let unsubscribe: (() => void) | undefined;

    function publish(next: ImgTextSelectionState) {
        const image = active?.image;
        state = next;
        if (state.status === 'idle' || state.status === 'disposed') {
            unsubscribe?.();
            unsubscribe = undefined;
            active = null;
        }
        for (const subscriber of subscribers) subscriber(state, active?.image ?? null);
        if (image && next.status !== 'disposed') {
            options.onStateChange?.(next, image);
            if (next.status === 'error') options.onError?.(next.error, image);
        }
    }

    function click(event: MouseEvent) {
        const image = event.target;
        if (
            handled.has(event) ||
            !(image instanceof HTMLImageElement) ||
            !container.contains(image) ||
            !image.matches(selector)
        )
            return;
        handled.add(event);
        const binding = bindingFor(image);
        if (active !== binding) {
            active?.deactivate();
            if (state.status === 'disposed') return;
            active = binding;
            // 跳过同步回放的 idle，已由 attach 激活的绑定则直接同步状态。
            unsubscribe = binding.subscribe((next) => {
                if (unsubscribe) publish(next.status === 'disposed' ? { status: 'idle' } : next);
            });
            if (binding.state.status !== 'idle') publish(binding.state);
        }
        if (binding.state.status === 'idle' || binding.state.status === 'error')
            void binding.activate();
    }

    container.addEventListener('click', click);
    return {
        container,
        get activeImage() {
            return active?.image ?? null;
        },
        get activeBinding() {
            return active;
        },
        get state() {
            return state;
        },
        subscribe(subscriber) {
            if (state.status !== 'disposed') subscribers.add(subscriber);
            subscriber(state, active?.image ?? null);
            return () => subscribers.delete(subscriber);
        },
        deactivate() {
            active?.deactivate();
        },
        releaseMovedImage() {
            // 外部绑定可能已在另一个容器激活，只解除当前订阅。
            if (active && !container.contains(active.image)) publish({ status: 'idle' });
        },
        dispose() {
            if (state.status === 'disposed') return;
            container.removeEventListener('click', click);
            publish({ status: 'disposed' });
            subscribers.clear();
            cleanup();
        },
    };
}