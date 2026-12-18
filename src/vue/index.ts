import { inject, shallowReadonly, shallowRef, toRaw, watch } from 'vue';
import { acquireRuntime } from '../shared-runtime';
import type { ImgTextSelectionDelegateOptions } from '../delegation';
import type { ImgTextSelectionBinding, ImgTextSelectionState } from '../runtime';
import { runtimeKey } from './directive';
import type { ImgTextSelectionDirectiveValue, VueImgTextSelectionOptions } from './directive';

export { createImgTextSelectionPlugin, default } from './directive';
export type {
    ImgTextSelectionDirectiveValue,
    VueImgTextSelectionOptions,
    ImgTextSelectionState,
} from './directive';

export function useImgTextSelection(
    options: VueImgTextSelectionOptions & ImgTextSelectionDirectiveValue = {},
) {
    const provided = inject(runtimeKey, undefined);
    const imageRef = shallowRef<HTMLImageElement | null>(null);
    const binding = shallowRef<ImgTextSelectionBinding | null>(null);
    const state = shallowRef<ImgTextSelectionState>({ status: 'idle' });

    watch(
        [imageRef, () => options.trigger, () => options.runtime],
        ([image, trigger, runtime], _, cleanup) => {
            if (!image) return;
            const lease = acquireRuntime(toRaw(runtime) ?? provided);
            const current = lease.runtime.attach(image, trigger ? { trigger } : {});
            binding.value = current;
            const unsubscribe = current.subscribe((next) => {
                state.value = next;
                options.onStateChange?.(next);
                if (next.status === 'error') options.onError?.(next.error);
            });
            cleanup(() => {
                unsubscribe();
                current.dispose();
                binding.value = null;
                state.value = { status: 'idle' };
                lease.release();
            });
        },
        { flush: 'post' },
    );

    return {
        imageRef,
        binding: shallowReadonly(binding),
        state: shallowReadonly(state),
        activate: async (): Promise<void> => binding.value?.activate(),
        deactivate: () => binding.value?.deactivate(),
    };
}

export function useImgTextSelectionDelegate(
    options: VueImgTextSelectionOptions & ImgTextSelectionDelegateOptions = {},
) {
    const provided = inject(runtimeKey, undefined);
    const containerRef = shallowRef<HTMLElement | null>(null);
    const activeBinding = shallowRef<ImgTextSelectionBinding | null>(null);
    const activeImage = shallowRef<HTMLImageElement | null>(null);
    const state = shallowRef<ImgTextSelectionState>({ status: 'idle' });

    watch(
        [containerRef, () => options.selector, () => options.runtime],
        ([container, selector, runtime], _, cleanup) => {
            if (!container) return;
            const lease = acquireRuntime(toRaw(runtime) ?? provided);
            const delegation = lease.runtime.delegate(container, {
                selector: selector ?? 'img',
                onStateChange: (next, image) => options.onStateChange?.(next, image),
                onError: (error, image) => options.onError?.(error, image),
            });
            const unsubscribe = delegation.subscribe((next, image) => {
                state.value = next;
                activeImage.value = image;
                activeBinding.value = delegation.activeBinding;
            });
            cleanup(() => {
                unsubscribe();
                delegation.dispose();
                activeBinding.value = null;
                activeImage.value = null;
                state.value = { status: 'idle' };
                lease.release();
            });
        },
        { flush: 'post' },
    );

    return {
        containerRef,
        state: shallowReadonly(state),
        activeImage: shallowReadonly(activeImage),
        activeBinding: shallowReadonly(activeBinding),
        deactivate: () => activeBinding.value?.deactivate(),
    };
}