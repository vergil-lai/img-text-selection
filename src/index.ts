import './style-types';
import './style.css';

import { ImgTextSelectionRuntime } from './runtime';
import type { ImgTextSelectionOptions } from './runtime';
import { WorkerOcrEngine } from './worker-engine';

export { JSDELIVR_MODELS } from './worker-engine';

/** 创建使用内置 Worker OCR 引擎的运行时实例。 */
export function createImgTextSelection(
    options: ImgTextSelectionOptions = {},
): ImgTextSelectionRuntime {
    const { assetBaseUrl, model, ...runtimeOptions } = options;
    const engine = new WorkerOcrEngine({ assetBaseUrl, model });
    return new ImgTextSelectionRuntime({ ...runtimeOptions, engine });
}

export { ImgTextSelectionBinding, ImgTextSelectionRuntime } from './runtime';
export type { OcrTable } from './table';
export type {
    OcrBackend,
    OcrLine,
    OcrModel,
    OcrModelSource,
    OcrResult,
    ImgTextSelectionOptions,
    ImgTextSelectionState,
    ImgTextSelectionTarget,
} from './runtime';