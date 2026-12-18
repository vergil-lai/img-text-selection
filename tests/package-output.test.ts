// @vitest-environment node

import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const distAssets = resolve(import.meta.dirname, '../dist/assets');
const distRoot = resolve(import.meta.dirname, '../dist');

describe('npm package output', () => {
    test('exports the core and framework APIs', async () => {
        const api = await import(resolve(distRoot, 'index.js'));
        const vue = await import(resolve(distRoot, 'vue/index.js'));
        const react = await import(resolve(distRoot, 'react/index.js'));
        expect(api.createImgTextSelection).toBeTypeOf('function');
        expect(api.ImgTextSelectionRuntime).toBeTypeOf('function');
        expect(api.ImgTextSelectionBinding).toBeTypeOf('function');
        expect(vue.createImgTextSelectionPlugin).toBeTypeOf('function');
        expect(react.ImgTextSelectionProvider).toBeTypeOf('function');
        for (const adapter of [vue, react]) {
            expect(adapter.useImgTextSelection).toBeTypeOf('function');
            expect(adapter.useImgTextSelectionDelegate).toBeTypeOf('function');
        }
    });

    test('depends only on the matching Tiny model package', async () => {
        const main = JSON.parse(await readFile(resolve(distRoot, '../package.json'), 'utf8'));
        const tiny = JSON.parse(
            await readFile(resolve(distRoot, '../runtime-assets/tiny/package.json'), 'utf8'),
        );
        expect(main.scripts.postinstall).toBeUndefined();
        expect(main.bin).toBeUndefined();
        expect(tiny.name).toBe('@img-text-selection/model-ppocrv6-tiny');
        expect(main.dependencies[tiny.name]).toBe(tiny.version);
        expect(main.dependencies).not.toHaveProperty('@img-text-selection/model-ppocrv6-small');
    });

    test('pins jsDelivr model URLs to the respective model package versions', async () => {
        const { JSDELIVR_MODELS } = await import(resolve(distRoot, 'index.js'));
        for (const [key, size] of [
            ['ppocrv6Tiny', 'tiny'],
            ['ppocrv6Small', 'small'],
        ] as const) {
            const pkg = JSON.parse(
                await readFile(
                    resolve(distRoot, '../runtime-assets', size, 'package.json'),
                    'utf8',
                ),
            );
            expect(JSDELIVR_MODELS[key]).toBe(
                `https://cdn.jsdelivr.net/npm/${pkg.name}@${pkg.version}/`,
            );
        }
    });

    test('resolves every package export and keeps frameworks external', async () => {
        const pkg = JSON.parse(await readFile(resolve(distRoot, '../package.json'), 'utf8'));
        for (const entry of Object.values(pkg.exports) as Record<string, string>[]) {
            expect(entry.types).toBeDefined();
            expect(entry.import ?? entry.default).toBeDefined();
            for (const file of Object.values(entry)) {
                expect((await stat(resolve(distRoot, '..', file))).isFile()).toBe(true);
            }
        }
        for (const framework of ['vue', 'react']) {
            const source = await readFile(resolve(distRoot, framework, 'index.js'), 'utf8');
            expect(source).toMatch(new RegExp(`from ['"]${framework}['"]`));
            expect(pkg.peerDependenciesMeta[framework].optional).toBe(true);
            if (framework === 'react') expect(source).toMatch(/^['"]use client['"]/);
        }
    });

    test('ships the installed ONNX Runtime assets beside the worker without models', async () => {
        const ortDist = dirname(createRequire(import.meta.url).resolve('onnxruntime-web'));
        for (const extension of ['mjs', 'wasm']) {
            const file = `ort-wasm-simd-threaded.asyncify.${extension}`;
            const bundled = await readFile(resolve(distAssets, 'ort', file));
            const installed = await readFile(resolve(ortDist, file));
            expect(bundled.equals(installed), file).toBe(true);
        }
        for (const size of ['tiny', 'small']) {
            await expect(stat(resolve(distAssets, size))).rejects.toMatchObject({
                code: 'ENOENT',
            });
        }
    });

    test('keeps binary assets out of JavaScript and exposes traceable URLs to consumers', async () => {
        const files = await import('node:fs/promises').then(({ readdir }) => readdir(distAssets));
        const workers = files.filter((file) => /^ocr\.worker-.+\.js$/.test(file));

        expect(workers).toHaveLength(1);

        const source = await readFile(resolve(distAssets, workers[0]!), 'utf8');
        expect(source.includes('data:application/octet-stream;base64')).toBe(false);
        expect(source.includes('new URL("./tiny/det.onnx"')).toBe(false);

        const chunks = await Promise.all(
            (await import('node:fs/promises').then(({ readdir }) => readdir(distRoot)))
                .filter((file) => file.endsWith('.js'))
                .map((file) => readFile(resolve(distRoot, file), 'utf8')),
        );
        expect(
            chunks.every((chunk) => !chunk.includes('data:application/octet-stream;base64')),
        ).toBe(true);
        // Next.js 会将外层 URL 的 import.meta.url 转成 file:，Worker 应直接使用打包后的资源地址。
        const factory = chunks.find((chunk) => chunk.includes('new Worker('));
        expect(factory).toContain(workers[0]);
        const call = factory?.match(/new Worker\([^;]+;/)?.[0];
        expect(call).toBeDefined();
        expect(call).not.toContain('import.meta.url');
        expect(
            chunks.some((chunk) =>
                chunk.includes(
                    'new URL("./assets/ort/ort-wasm-simd-threaded.asyncify.wasm", import.meta.url).href',
                ),
            ),
        ).toBe(true);
    });
});