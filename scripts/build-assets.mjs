#!/usr/bin/env node
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { downloadModel } from './models.mjs';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({ options: { output: { type: 'string' } } });
const output = resolve(root, values.output ?? 'runtime-assets');
const require = createRequire(import.meta.url);
const ortDist = dirname(require.resolve('onnxruntime-web'));
const ortFiles = ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm'];

await mkdir(resolve(output, 'ort'), { recursive: true });
await Promise.all([
    downloadModel('tiny', output),
    downloadModel('small', output),
    ...ortFiles.map((file) => copyFile(resolve(ortDist, file), resolve(output, 'ort', file))),
]);