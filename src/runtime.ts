import { formatTable, writeClipboard } from './clipboard';
import { createDelegation } from './delegation';
import type {
    ImgTextSelectionContainer,
    ImgTextSelectionDelegateOptions,
    ImgTextSelectionDelegation,
} from './delegation';
import { calculateImageContentRect } from './image-geometry';
import { SelectionGesture } from './selection-gesture';
import { contentBlocks } from './table';
import type { OcrTable } from './table';
import { TableSelection } from './table-selection';
import { SelectableTextLayer } from './text-layer';
import type { OcrTextLine } from './text-layer';

export type OcrBackend = 'webgpu' | 'wasm';

export interface OcrLine {
    text: string;
    confidence: number;
    box: readonly [
        readonly [number, number],
        readonly [number, number],
        readonly [number, number],
        readonly [number, number],
    ];
}

export interface OcrResult {
    width: number;
    height: number;
    backend: OcrBackend;
    lines: OcrLine[];
    tables?: OcrTable[];
}

export interface OcrEngine {
    recognize(image: HTMLImageElement): Promise<OcrResult>;
    dispose(): void | Promise<void>;
}

export type ImgTextSelectionState =
    | { status: 'idle' }
    | { status: 'recognizing' }
    | { status: 'active'; backend: OcrBackend }
    | { status: 'error'; error: unknown }
    | { status: 'disposed' };

export type OcrModel = typeof import('@img-text-selection/model-ppocrv6-tiny').default;
/** 模型包的默认导出或包含模型和字典的目录 URL。 */
export type OcrModelSource = OcrModel | string;

export type ImgTextSelectionTrigger = 'click' | 'manual';

export interface ImgTextSelectionAttachOptions {
    /** 默认点击激活。manual 仅通过 activate() 激活单图绑定。 */
    trigger?: ImgTextSelectionTrigger;
}

export interface ImgTextSelectionOptions extends ImgTextSelectionAttachOptions {
    /** 默认使用 PP-OCRv6 Tiny。分开指定时，字典跟随识别模型。 */
    model?: OcrModelSource | { detection: OcrModelSource; recognition: OcrModelSource };
    /** 替代默认 fetch。每次返回新的图片文件字节，缓冲区所有权将转移给 Worker。 */
    readImage?: (image: HTMLImageElement) => Promise<ArrayBuffer>;
    cache?: {
        /** 最多缓存的识别结果数，默认 100，设为 0 关闭缓存。 */
        maxEntries?: number;
        /** 从写入开始计算的有效期（毫秒），默认 1 小时，设为 0 关闭缓存。 */
        ttl?: number;
    };
}

interface RuntimeOptions extends Pick<ImgTextSelectionOptions, 'cache' | 'trigger'> {
    engine: OcrEngine;
}

/** Attach 支持的绑定目标：图片元素或任意 CSS 选择器。 */
export type ImgTextSelectionTarget = HTMLImageElement | string;

/** 将绑定目标解析为图片元素；字符串按 CSS 选择器匹配首个结果。 */
function resolveImage(target: ImgTextSelectionTarget): HTMLImageElement {
    if (typeof target !== 'string') return target;
    const element = document.querySelector(target);
    if (!element) throw new Error(`No element matches the selector "${target}"`);
    if (!(element instanceof HTMLImageElement)) {
        throw new Error(
            `Selector "${target}" matched a <${element.tagName.toLowerCase()}> element, expected an <img>`,
        );
    }
    return element;
}

/** 生成可用于 OCR 结果缓存的图片内容标识。 */
function identityOf(image: HTMLImageElement): string {
    return `${image.currentSrc || image.src}\u0000${image.naturalWidth}x${image.naturalHeight}`;
}

function createHost(image: HTMLImageElement): HTMLDivElement {
    const host = document.createElement('div');
    host.className = 'img-text-selection-host';
    host.style.position = 'fixed';
    host.style.zIndex = '2147483646';
    host.style.pointerEvents = 'none';
    host.style.overflow = 'hidden';
    document.body.append(host);
    positionHost(host, image);
    return host;
}

function positionHost(host: HTMLDivElement, image: HTMLImageElement): void {
    const rect = image.getBoundingClientRect();
    host.style.left = `${rect.left}px`;
    host.style.top = `${rect.top}px`;
    host.style.width = `${rect.width}px`;
    host.style.height = `${rect.height}px`;
}

function addStatus(host: HTMLElement): void {
    const status = document.createElement('div');
    status.className = 'img-text-selection-status';
    status.setAttribute('role', 'status');
    status.textContent = '正在识别文字…';
    host.append(status);
}

function addError(host: HTMLElement, retry: () => void): void {
    const panel = document.createElement('div');
    panel.className = 'img-text-selection-error';
    panel.setAttribute('role', 'alert');
    panel.append('文字识别失败');
    const button = document.createElement('button');
    button.className = 'img-text-selection-retry';
    button.type = 'button';
    button.textContent = '重试';
    button.addEventListener('click', (event) => {
        event.stopPropagation();
        retry();
    });
    panel.append(button);
    host.style.pointerEvents = 'auto';
    host.append(panel);
}

function addTextLayer(
    host: HTMLElement,
    image: HTMLImageElement,
    result: OcrResult,
): SelectableTextLayer {
    const lines: OcrTextLine[] = result.lines.map((line, index) => ({
        ...line,
        id: `line-${index}`,
    }));
    const selectableLayer = new SelectableTextLayer(
        { width: result.width, height: result.height },
        lines,
    );
    const layer = selectableLayer.element;
    positionTextLayer(layer, image, result);
    layer.style.position = 'absolute';
    layer.style.pointerEvents = 'auto';
    host.style.pointerEvents = 'auto';
    host.append(layer);
    return selectableLayer;
}

/** 按图片的 `object-fit` 布局同步 SVG 文本层的位置与尺寸。 */
function positionTextLayer(layer: SVGSVGElement, image: HTMLImageElement, result: OcrResult): void {
    const style = getComputedStyle(image);
    const objectFit =
        style.objectFit === 'contain' ||
        style.objectFit === 'cover' ||
        style.objectFit === 'none' ||
        style.objectFit === 'scale-down'
            ? style.objectFit
            : 'fill';
    const content = calculateImageContentRect({
        elementWidth: image.getBoundingClientRect().width,
        elementHeight: image.getBoundingClientRect().height,
        naturalWidth: image.naturalWidth || result.width,
        naturalHeight: image.naturalHeight || result.height,
        objectFit,
        objectPosition: style.objectPosition || '50% 50%',
    });
    layer.style.left = `${content.x}px`;
    layer.style.top = `${content.y}px`;
    layer.style.width = `${content.width}px`;
    layer.style.height = `${content.height}px`;
}

/** 管理一张图片的 OCR 生命周期、文字图层和复制交互。 */
export class ImgTextSelectionBinding {
    #state: ImgTextSelectionState = { status: 'idle' };
    #subscribers = new Set<(state: ImgTextSelectionState) => void>();
    #host: HTMLDivElement | undefined;
    #textLayer: SelectableTextLayer | undefined;
    #tableSelection: TableSelection | undefined;
    #result: OcrResult | undefined;
    #resizeObserver: ResizeObserver | undefined;
    readonly #gesture = new SelectionGesture(4);
    #generation = 0;
    #identity: string;
    #disposed = false;

    constructor(
        private readonly runtime: ImgTextSelectionRuntime,
        readonly image: HTMLImageElement,
        private readonly trigger: ImgTextSelectionTrigger = 'click',
    ) {
        this.#identity = identityOf(image);
        if (trigger === 'click') image.addEventListener('click', this.#handleClick);
        image.addEventListener('load', this.#handleLoad);
    }

    /** 获取当前识别与交互状态。 */
    get state(): ImgTextSelectionState {
        return this.#state;
    }

    /** 订阅状态变化，并立即接收当前状态。 */
    subscribe(subscriber: (state: ImgTextSelectionState) => void): () => void {
        this.#subscribers.add(subscriber);
        subscriber(this.#state);
        return () => this.#subscribers.delete(subscriber);
    }

    /** 激活图片文字选择层；优先复用相同图片的缓存结果。 */
    async activate(): Promise<void> {
        if (this.#disposed) throw new Error('OCR binding has been disposed');
        this.runtime.beginActivation(this);
        const identity = identityOf(this.image);
        this.#identity = identity;
        const cached = this.runtime.cached(identity);
        if (cached) {
            this.#showResult(cached);
            return;
        }

        const generation = ++this.#generation;
        this.#showStatus();
        this.#setState({ status: 'recognizing' });
        try {
            const result = await this.runtime.recognize(this.image);
            // 识别期间图片源或绑定状态变化时，丢弃过期的异步结果。
            if (
                this.#disposed ||
                generation !== this.#generation ||
                identity !== identityOf(this.image)
            ) {
                return;
            }
            this.#showResult(result);
        } catch (error) {
            if (this.#disposed || generation !== this.#generation) return;
            this.#showError();
            this.#setState({ status: 'error', error });
        }
    }

    /** 移除文字图层并取消当前激活态。 */
    deactivate(): void {
        if (this.#disposed) return;
        this.#generation += 1;
        this.#removeHost();
        this.#setState({ status: 'idle' });
        this.runtime.endActivation(this);
    }

    /** 解除图片事件、订阅和运行时关联。 */
    dispose(): void {
        if (this.#disposed) return;
        this.deactivate();
        this.#disposed = true;
        if (this.trigger === 'click') this.image.removeEventListener('click', this.#handleClick);
        this.image.removeEventListener('load', this.#handleLoad);
        this.#setState({ status: 'disposed' });
        this.#subscribers.clear();
        this.runtime.detach(this);
    }

    #showStatus(): void {
        this.#removeHost();
        this.#host = createHost(this.image);
        this.#attachPositionEvents();
        addStatus(this.#host);
    }

    #showResult(result: OcrResult): void {
        this.#removeHost();
        this.#host = createHost(this.image);
        this.#textLayer = addTextLayer(this.#host, this.image, result);
        if (result.tables?.length) {
            this.#tableSelection = new TableSelection(
                this.#textLayer.element,
                result,
                result.tables,
            );
        }
        this.#result = result;
        this.#attachPositionEvents();
        this.#attachSelectionEvents();
        this.#setState({ status: 'active', backend: result.backend });
    }

    #showError(): void {
        this.#removeHost();
        this.#host = createHost(this.image);
        this.#attachPositionEvents();
        addError(this.#host, () => void this.activate());
    }

    #removeHost(): void {
        this.#detachSelectionEvents();
        this.#detachPositionEvents();
        this.#host?.remove();
        this.#host = undefined;
        this.#textLayer = undefined;
        this.#tableSelection = undefined;
        this.#result = undefined;
    }

    #setState(state: ImgTextSelectionState): void {
        this.#state = state;
        for (const subscriber of this.#subscribers) subscriber(state);
    }

    readonly #handleClick = (): void => {
        if (this.#state.status === 'idle' || this.#state.status === 'error') void this.activate();
    };

    readonly #handleLoad = (): void => {
        const identity = identityOf(this.image);
        if (identity === this.#identity) return;
        this.#identity = identity;
        this.deactivate();
    };

    #attachSelectionEvents(): void {
        const layer = this.#textLayer?.element;
        if (!layer) return;
        layer.addEventListener('pointerdown', this.#handlePointerDown);
        layer.addEventListener('pointerup', this.#handlePointerUp);
        layer.addEventListener('click', this.#handleLayerClick);
        document.addEventListener('copy', this.#handleCopy);
        document.addEventListener('keydown', this.#handleKeyDown);
        document.addEventListener('pointerdown', this.#handleOutsidePointerDown, true);
    }

    #detachSelectionEvents(): void {
        const layer = this.#textLayer?.element;
        layer?.removeEventListener('pointerdown', this.#handlePointerDown);
        layer?.removeEventListener('pointerup', this.#handlePointerUp);
        layer?.removeEventListener('click', this.#handleLayerClick);
        document.removeEventListener('copy', this.#handleCopy);
        document.removeEventListener('keydown', this.#handleKeyDown);
        document.removeEventListener('pointerdown', this.#handleOutsidePointerDown, true);
    }

    readonly #handlePointerDown = (event: PointerEvent): void => {
        if (this.#tableSelection?.start(event)) return;
        this.#gesture.pointerDown({ x: event.clientX, y: event.clientY });
    };

    readonly #handlePointerUp = (event: PointerEvent): void => {
        if (this.#tableSelection?.selected) {
            this.#tableSelection.finish(event);
            return;
        }
        const selection = getSelection();
        const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : undefined;
        const hasLayerSelection =
            !!selection &&
            !selection.isCollapsed &&
            !!range &&
            this.#textLayer?.textForRange(range) !== undefined;
        this.#gesture.pointerUp({ x: event.clientX, y: event.clientY }, !hasLayerSelection);
    };

    readonly #handleLayerClick = (event: MouseEvent): void => {
        if (this.#tableSelection?.selected || this.#gesture.consumeClickSuppression())
            event.stopPropagation();
    };

    readonly #handleCopy = (event: ClipboardEvent): void => {
        if (this.#tableSelection?.selected && event.clipboardData) {
            event.preventDefault();
            this.#tableSelection.copy(event.clipboardData);
            return;
        }
        const selection = getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
        const text = this.#textLayer?.textForRange(selection.getRangeAt(0));
        if (text === undefined || !event.clipboardData) return;
        event.preventDefault();
        event.clipboardData.setData('text/plain', text);
    };

    readonly #handleKeyDown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') this.deactivate();
    };

    readonly #handleOutsidePointerDown = (event: PointerEvent): void => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (target === this.image || this.#host?.contains(target)) return;
        this.deactivate();
    };

    #attachPositionEvents(): void {
        window.addEventListener('scroll', this.#handlePositionChange, true);
        window.addEventListener('resize', this.#handlePositionChange);
        if (typeof ResizeObserver !== 'undefined') {
            this.#resizeObserver = new ResizeObserver(this.#handlePositionChange);
            this.#resizeObserver.observe(this.image);
        }
    }

    #detachPositionEvents(): void {
        window.removeEventListener('scroll', this.#handlePositionChange, true);
        window.removeEventListener('resize', this.#handlePositionChange);
        this.#resizeObserver?.disconnect();
        this.#resizeObserver = undefined;
    }

    readonly #handlePositionChange = (): void => {
        if (!this.#host) return;
        positionHost(this.#host, this.image);
        if (this.#textLayer && this.#result) {
            positionTextLayer(this.#textLayer.element, this.image, this.#result);
        }
    };
}

/** 协调多个图片绑定、OCR 缓存及共享引擎的运行时。 */
export class ImgTextSelectionRuntime {
    readonly #engine: OcrEngine;
    readonly #trigger: ImgTextSelectionTrigger;
    readonly #delegations = new Set<ReturnType<typeof createDelegation>>();
    readonly #owners = new Map<ImgTextSelectionBinding, ImgTextSelectionDelegation>();
    readonly #bindings = new Map<HTMLImageElement, Set<ImgTextSelectionBinding>>();
    #removalObserver: MutationObserver | undefined;
    readonly #cache = new Map<string, { result: OcrResult; expiresAt: number }>();
    readonly #pending = new Map<string, Promise<OcrResult>>();
    readonly #maxEntries: number;
    readonly #ttl: number;
    #active: ImgTextSelectionBinding | undefined;
    #disposed = false;

    constructor(options: RuntimeOptions) {
        this.#engine = options.engine;
        this.#trigger = options.trigger ?? 'click';
        this.#maxEntries = options.cache?.maxEntries ?? 100;
        this.#ttl = options.cache?.ttl ?? 3_600_000;
        if (!Number.isSafeInteger(this.#maxEntries) || this.#maxEntries < 0) {
            throw new RangeError('cache.maxEntries must be a non-negative safe integer');
        }
        if (!Number.isFinite(this.#ttl) || this.#ttl < 0) {
            throw new RangeError('cache.ttl must be a non-negative finite number');
        }
    }

    get disposed(): boolean {
        return this.#disposed;
    }

    /** 委托始终由容器点击触发，不继承单图的 trigger。 */
    delegate(
        target: ImgTextSelectionContainer,
        options: ImgTextSelectionDelegateOptions = {},
    ): ImgTextSelectionDelegation {
        if (this.#disposed) throw new Error('OCR runtime has been disposed');
        const delegation = createDelegation(
            target,
            options,
            (image) => this.#bindingFor(image, delegation),
            () => {
                this.#delegations.delete(delegation);
                for (const [binding, owner] of this.#owners) {
                    if (owner === delegation) binding.dispose();
                }
            },
        );
        this.#delegations.add(delegation);
        return delegation;
    }

    #bindingFor(
        image: HTMLImageElement,
        delegation: ImgTextSelectionDelegation,
    ): ImgTextSelectionBinding {
        // 显式 attach 的绑定由调用方管理，委托只借用，不接管其生命周期。
        if (this.#active?.image === image && !this.#owners.has(this.#active)) return this.#active;
        let owned: ImgTextSelectionBinding | undefined;
        for (const binding of this.#bindings.get(image) ?? []) {
            const owner = this.#owners.get(binding);
            if (!owner) return binding;
            if (owner === delegation) owned = binding;
            else binding.dispose();
        }
        if (owned) return owned;
        const binding = this.attach(image, { trigger: 'manual' });
        this.#owners.set(binding, delegation);
        return binding;
    }

    /** 为图片创建独立的 OCR 绑定；目标可传图片元素或 CSS 选择器。 */
    attach(
        target: ImgTextSelectionTarget,
        options: ImgTextSelectionAttachOptions = {},
    ): ImgTextSelectionBinding {
        if (this.#disposed) throw new Error('OCR runtime has been disposed');
        const image = resolveImage(target);
        if (this.#bindings.size === 0) {
            this.#removalObserver ??= new MutationObserver(this.#handleRemovals);
            this.#removalObserver.observe(document, { childList: true, subtree: true });
        }
        const binding = new ImgTextSelectionBinding(this, image, options.trigger ?? this.#trigger);
        const bindings = this.#bindings.get(image) ?? new Set<ImgTextSelectionBinding>();
        bindings.add(binding);
        this.#bindings.set(image, bindings);
        return binding;
    }

    readonly #handleRemovals = (records: MutationRecord[]): void => {
        if (!records.some((record) => record.removedNodes.length)) return;
        // 移到容器外的图片仍可能连接到 document，复用移除观察器清理已命中的图片。
        for (const [binding, owner] of this.#owners) {
            if (!owner.container.contains(binding.image)) binding.dispose();
        }
        for (const delegation of this.#delegations) delegation.releaseMovedImage();
        for (const record of records) {
            for (const node of record.removedNodes) {
                // 同一轮 DOM 更新中被移动或重新挂载的节点仍保留绑定。
                if (!(node instanceof Element) || node.isConnected) continue;
                if (node instanceof HTMLImageElement) {
                    this.#disposeImage(node);
                } else {
                    for (const image of node.querySelectorAll('img')) this.#disposeImage(image);
                }
            }
        }
    };

    #disposeImage(image: HTMLImageElement): void {
        this.#bindings.get(image)?.forEach((binding) => binding.dispose());
    }

    /** 激活一个绑定，并关闭此前处于激活态的绑定。 */
    beginActivation(binding: ImgTextSelectionBinding): void {
        if (this.#active && this.#active !== binding) this.#active.deactivate();
        this.#active = binding;
    }

    /** 仅在当前绑定仍处于激活态时清除激活引用。 */
    endActivation(binding: ImgTextSelectionBinding): void {
        if (this.#active === binding) this.#active = undefined;
    }

    /** 读取指定图片标识对应的已识别结果。 */
    cached(identity: string): OcrResult | undefined {
        const entry = this.#cache.get(identity);
        if (!entry) return undefined;
        this.#cache.delete(identity);
        if (entry.expiresAt <= Date.now()) return undefined;
        // 利用 Map 的插入顺序维护 LRU，命中时不延长有效期。
        this.#cache.set(identity, entry);
        return entry.result;
    }

    /** 缓存指定图片标识的识别结果。 */
    cache(identity: string, result: OcrResult): void {
        if (this.#disposed || this.#maxEntries === 0 || this.#ttl === 0) return;
        const now = Date.now();
        this.#cache.delete(identity);
        if (this.#cache.size >= this.#maxEntries) {
            for (const [key, entry] of this.#cache) {
                if (entry.expiresAt <= now) this.#cache.delete(key);
            }
            if (this.#cache.size >= this.#maxEntries) {
                this.#cache.delete(this.#cache.keys().next().value!);
            }
        }
        this.#cache.set(identity, { result, expiresAt: now + this.#ttl });
    }

    /** 获取所有 OCR 文本行，无需激活选择层。 */
    async getText(target: ImgTextSelectionTarget, copyToClipboard = false): Promise<string> {
        const { lines } = await this.recognize(resolveImage(target));
        const text = lines.map((line) => line.text).join('\n');
        if (copyToClipboard) await writeClipboard({ text });
        return text;
    }

    /** 按位置读取整图的文字行和表格，复制时保留表格行列。 */
    async getContent(
        target: ImgTextSelectionTarget,
        copyToClipboard = false,
    ): Promise<(string | string[][])[]> {
        const { lines, tables = [] } = await this.recognize(resolveImage(target));
        const blocks = contentBlocks(lines, tables);
        if (copyToClipboard && blocks.length) {
            if (tables.length) {
                const rows = blocks.flatMap((block) =>
                    typeof block === 'string' ? [[block]] : block,
                );
                await writeClipboard(formatTable(rows));
            } else {
                await writeClipboard({ text: blocks.join('\n') });
            }
        }
        return blocks;
    }

    /** 获取每张表格的行列数据，空单元格保留为空字符串。 */
    async getTables(
        target: ImgTextSelectionTarget,
        copyToClipboard = false,
    ): Promise<string[][][]> {
        const { tables } = await this.recognize(resolveImage(target));
        const result = tables?.map((table) => table.cells.map((row) => row.slice())) ?? [];
        if (copyToClipboard && result.length) {
            const rows = result.flatMap((table, index) => (index ? [[''], ...table] : table));
            await writeClipboard(formatTable(rows));
        }
        return result;
    }

    /** 相同图片的读取和激活共用一次识别。 */
    async recognize(image: HTMLImageElement): Promise<OcrResult> {
        if (this.#disposed) throw new Error('OCR runtime has been disposed');
        const identity = identityOf(image);
        const cached = this.cached(identity);
        if (cached) return cached;
        const pending = this.#pending.get(identity);
        if (pending) return pending;
        const request = this.#engine.recognize(image);
        this.#pending.set(identity, request);
        try {
            const result = await request;
            this.cache(identity, result);
            return result;
        } finally {
            this.#pending.delete(identity);
        }
    }

    /** 移除已销毁的图片绑定及其激活引用。 */
    detach(binding: ImgTextSelectionBinding): void {
        this.#owners.delete(binding);
        const bindings = this.#bindings.get(binding.image);
        bindings?.delete(binding);
        if (bindings?.size === 0) this.#bindings.delete(binding.image);
        if (this.#bindings.size === 0) this.#removalObserver?.disconnect();
        this.endActivation(binding);
    }

    /** 销毁所有绑定、缓存及底层 OCR 引擎。 */
    async dispose(): Promise<void> {
        if (this.#disposed) return;
        this.#disposed = true;
        for (const delegation of this.#delegations) delegation.dispose();
        for (const image of this.#bindings.keys()) this.#disposeImage(image);
        this.#cache.clear();
        this.#pending.clear();
        await this.#engine.dispose();
    }
}