import { runtimeScope } from '../shared-runtime';
import type { RuntimeSource } from '../shared-runtime';
import type { ImgTextSelectionDelegateOptions } from '../delegation';
import type {
    ImgTextSelectionAttachOptions,
    ImgTextSelectionRuntime,
    ImgTextSelectionState,
} from '../runtime';
import type { Directive, DirectiveBinding, InjectionKey, Plugin } from 'vue';

export interface ImgTextSelectionDirectiveValue extends ImgTextSelectionAttachOptions {
    onStateChange?: (state: ImgTextSelectionState) => void;
    onError?: (error: unknown) => void;
}

export interface VueImgTextSelectionOptions {
    runtime?: ImgTextSelectionRuntime;
}

export const runtimeKey: InjectionKey<RuntimeSource> = Symbol('img-text-selection');

type Value = ImgTextSelectionDirectiveValue | ImgTextSelectionDelegateOptions | undefined;

interface BindingRecord {
    delegate: boolean;
    setting: string | undefined;
    value: Value;
    dispose: () => void;
}

function createDirective(getRuntime: () => ImgTextSelectionRuntime): Directive<HTMLElement, Value> {
    const records = new WeakMap<HTMLElement, BindingRecord>();

    function update(element: HTMLElement, { value, modifiers }: DirectiveBinding<Value>) {
        const delegate = !!modifiers.delegate;
        const selector = value && 'selector' in value ? value.selector : undefined;
        const trigger = value && 'trigger' in value ? value.trigger : undefined;
        const setting = delegate ? (selector ?? 'img') : trigger;
        const previous = records.get(element);
        if (previous && previous.delegate === delegate && previous.setting === setting) {
            previous.value = value;
            return;
        }
        previous?.dispose();
        records.delete(element);
        const record: BindingRecord = { delegate, setting, value, dispose() {} };
        if (delegate) {
            const delegation = getRuntime().delegate(element, {
                selector: selector ?? 'img',
                onStateChange: (state, image) => record.value?.onStateChange?.(state, image),
                onError: (error, image) => record.value?.onError?.(error, image),
            });
            record.dispose = () => delegation.dispose();
        } else if (element instanceof HTMLImageElement) {
            const runtime = getRuntime();
            const binding = trigger
                ? runtime.attach(element, { trigger })
                : runtime.attach(element);
            const unsubscribe = binding.subscribe((state) => {
                const callbacks = record.value as ImgTextSelectionDirectiveValue | undefined;
                callbacks?.onStateChange?.(state);
                if (state.status === 'error') callbacks?.onError?.(state.error);
            });
            record.dispose = () => {
                unsubscribe();
                binding.dispose();
            };
        } else {
            console.warn('[img-text-selection] v-img-text-selection 只能用于原生 <img> 元素。');
            return;
        }
        records.set(element, record);
    }

    return {
        mounted: update,
        updated: update,
        unmounted(element) {
            records.get(element)?.dispose();
            records.delete(element);
        },
    };
}

export function createImgTextSelectionPlugin(options: VueImgTextSelectionOptions = {}): Plugin {
    return {
        install(app) {
            const source = options.runtime ?? runtimeScope();
            app.provide(runtimeKey, source);
            app.directive(
                'img-text-selection',
                createDirective(() => ('get' in source ? source.get() : source)),
            );
            if ('get' in source) app.onUnmount(source.dispose);
        },
    };
}

export default createImgTextSelectionPlugin();

export type { ImgTextSelectionState };