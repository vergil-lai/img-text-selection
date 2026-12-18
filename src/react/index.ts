'use client';

import {
    createContext,
    createElement,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import type { ReactElement, ReactNode, RefCallback } from 'react';
import { acquireRuntime, runtimeScope } from '../shared-runtime';
import type { RuntimeSource } from '../shared-runtime';
import type { ImgTextSelectionDelegateOptions, ImgTextSelectionDelegation } from '../delegation';
import type {
    ImgTextSelectionAttachOptions,
    ImgTextSelectionBinding,
    ImgTextSelectionOptions,
    ImgTextSelectionRuntime,
    ImgTextSelectionState,
} from '../runtime';

const RuntimeContext = createContext<RuntimeSource | undefined>(undefined);

export interface ImgTextSelectionProviderProps {
    children?: ReactNode;
    runtime?: ImgTextSelectionRuntime;
    options?: ImgTextSelectionOptions;
}

export function ImgTextSelectionProvider({
    children,
    runtime,
    options,
}: ImgTextSelectionProviderProps): ReactElement {
    const [scope] = useState(() => runtimeScope(options));
    useEffect(() => scope.dispose, [scope, runtime]);
    return createElement(RuntimeContext.Provider, { value: runtime ?? scope }, children);
}

const idle: ImgTextSelectionState = { status: 'idle' };
const serverSnapshot = () => idle;

function useSelectionState(source: ImgTextSelectionBinding | ImgTextSelectionDelegation | null) {
    const subscribe = useCallback(
        (notify: () => void) => source?.subscribe(notify) ?? (() => {}),
        [source],
    );
    return useSyncExternalStore(subscribe, () => source?.state ?? idle, serverSnapshot);
}

function useLatest<T>(value: T) {
    const latest = useRef(value);
    useEffect(() => {
        latest.current = value;
    });
    return latest;
}

export interface UseImgTextSelectionOptions extends ImgTextSelectionAttachOptions {
    runtime?: ImgTextSelectionRuntime;
    onStateChange?: (state: ImgTextSelectionState) => void;
    onError?: (error: unknown) => void;
}

export function useImgTextSelection(options: UseImgTextSelectionOptions = {}) {
    const provided = useContext(RuntimeContext);
    const source = options.runtime ?? provided;
    const { trigger } = options;
    const latest = useLatest(options);
    const [image, ref] = useState<HTMLImageElement | null>(null);
    const [binding, setBinding] = useState<ImgTextSelectionBinding | null>(null);

    useEffect(() => {
        if (!image) {
            setBinding(null);
            return;
        }
        const lease = acquireRuntime(source);
        const current = lease.runtime.attach(image, trigger ? { trigger } : {});
        setBinding(current);
        const unsubscribe = current.subscribe((state) => {
            latest.current.onStateChange?.(state);
            if (state.status === 'error') latest.current.onError?.(state.error);
        });
        return () => {
            unsubscribe();
            current.dispose();
            lease.release();
        };
    }, [image, source, trigger, latest]);

    return {
        ref: ref as RefCallback<HTMLImageElement>,
        binding,
        state: useSelectionState(binding),
        activate: useCallback(async (): Promise<void> => binding?.activate(), [binding]),
        deactivate: useCallback(() => binding?.deactivate(), [binding]),
    };
}

export interface UseImgTextSelectionDelegateOptions extends ImgTextSelectionDelegateOptions {
    runtime?: ImgTextSelectionRuntime;
}

export function useImgTextSelectionDelegate(options: UseImgTextSelectionDelegateOptions = {}) {
    const provided = useContext(RuntimeContext);
    const source = options.runtime ?? provided;
    const selector = options.selector ?? 'img';
    const latest = useLatest(options);
    const [container, ref] = useState<HTMLElement | null>(null);
    const [delegation, setDelegation] = useState<ImgTextSelectionDelegation | null>(null);

    useEffect(() => {
        if (!container) {
            setDelegation(null);
            return;
        }
        const lease = acquireRuntime(source);
        const current = lease.runtime.delegate(container, {
            selector,
            onStateChange: (state, image) => latest.current.onStateChange?.(state, image),
            onError: (error, image) => latest.current.onError?.(error, image),
        });
        setDelegation(current);
        return () => {
            current.dispose();
            lease.release();
        };
    }, [container, source, selector, latest]);

    return {
        ref: ref as RefCallback<HTMLElement>,
        state: useSelectionState(delegation),
        activeImage: delegation?.activeImage ?? null,
        activeBinding: delegation?.activeBinding ?? null,
        deactivate: useCallback(() => delegation?.deactivate(), [delegation]),
    };
}

export type { ImgTextSelectionState };