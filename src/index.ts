import './style-types';
import './style.css';

import { name, version } from '../package.json';
import { OcrSelectRuntime } from './runtime';
import type { OcrSelectOptions } from './runtime';
import { WorkerOcrEngine } from './worker-engine';

/** 与当前 npm 包版本一致的 jsDelivr 资源目录，供 assetBaseUrl 使用。 */
export const JSDELIVR_ASSET_BASE_URL = `https://cdn.jsdelivr.net/npm/${name}@${version}/dist/assets/ocr-select/`;

/** 创建使用内置 Worker OCR 引擎的运行时实例。 */
export function createOcrSelect(options: OcrSelectOptions = {}): OcrSelectRuntime {
    const { assetBaseUrl, model, ...runtimeOptions } = options;
    const engine = new WorkerOcrEngine({ assetBaseUrl, model });
    return new OcrSelectRuntime({ ...runtimeOptions, engine });
}

export { OcrSelectBinding, OcrSelectRuntime } from './runtime';
export type {
    OcrBackend,
    OcrLine,
    OcrResult,
    OcrModel,
    OcrSelectOptions,
    OcrSelectState,
    OcrSelectTarget,
} from './runtime';