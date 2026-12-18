import { createImgTextSelection } from './index';
import type { ImgTextSelectionOptions, ImgTextSelectionRuntime } from './runtime';

/** Plugin / Provider 仅持有工厂，首次绑定 DOM 时才创建实例。 */
export function runtimeScope(options?: ImgTextSelectionOptions) {
    let runtime: ImgTextSelectionRuntime | undefined;
    return {
        get() {
            if (!runtime || runtime.disposed) runtime = createImgTextSelection(options);
            return runtime;
        },
        dispose() {
            void runtime?.dispose();
            runtime = undefined;
        },
    };
}

export type RuntimeSource = ImgTextSelectionRuntime | ReturnType<typeof runtimeScope>;

const shared = runtimeScope();
let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function acquireRuntime(source?: RuntimeSource) {
    if (source) {
        const runtime = 'get' in source ? source.get() : source;
        if (runtime.disposed) throw new Error('OCR runtime has been disposed');
        return { runtime, release() {} };
    }
    const runtime = shared.get();
    clearTimeout(timer);
    users++;
    return {
        runtime,
        release() {
            if (--users === 0) timer = setTimeout(shared.dispose, 30_000);
        },
    };
}