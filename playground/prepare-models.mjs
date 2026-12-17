import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultOutput, downloadModel } from '../scripts/models.mjs';

const assets = resolve(import.meta.dirname, '../runtime-assets');
const files = ['det.onnx', 'rec.onnx', 'dictionary.json'];

// Small 权重不进 Git。首次运行时补齐，之后复用本地资源。
if (!files.every((file) => existsSync(resolve(assets, 'small', file)))) {
    await downloadModel('small', assets);
}

for (const size of ['tiny', 'small']) {
    const target = resolve(import.meta.dirname, defaultOutput, size);
    await mkdir(target, { recursive: true });
    for (const file of files) {
        await copyFile(resolve(assets, size, file), resolve(target, file));
    }
}