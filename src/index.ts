import './style-types';
import './style.css';

import { OcrSelectRuntime } from './runtime';
import type { OcrSelectOptions } from './runtime';
import { WorkerOcrEngine } from './worker-engine';

export { JSDELIVR_ASSET_BASE_URL } from './worker-engine';

/** 创建使用内置 Worker OCR 引擎的运行时实例。 */
export function createOcrSelect(options: OcrSelectOptions = {}): OcrSelectRuntime {
    const { assetBaseUrl, model, ...runtimeOptions } = options;
    const engine = new WorkerOcrEngine({ assetBaseUrl, model });
    return new OcrSelectRuntime({ ...runtimeOptions, engine });
}

export { OcrSelectBinding, OcrSelectRuntime } from './runtime';
export type { OcrTable } from './table';
export type {
    OcrBackend,
    OcrLine,
    OcrModel,
    OcrResult,
    OcrSelectOptions,
    OcrSelectState,
    OcrSelectTarget,
} from './runtime';