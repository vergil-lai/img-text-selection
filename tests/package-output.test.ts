// @vitest-environment node

import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const distAssets = resolve(import.meta.dirname, '../dist/assets');
const distRoot = resolve(import.meta.dirname, '../dist');

describe('npm package output', () => {
    test('exports the main API and Vue plugin under the package name', async () => {
        const api = await import(resolve(distRoot, 'index.js'));
        const vue = await import(resolve(distRoot, 'vue/directive.js'));
        expect(api.createImgTextSelection).toBeTypeOf('function');
        expect(api.ImgTextSelectionRuntime).toBeTypeOf('function');
        expect(api.ImgTextSelectionBinding).toBeTypeOf('function');
        expect(vue.createImgTextSelectionPlugin).toBeTypeOf('function');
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

    test('exposes the Vue directive as a separate subpath without bundling Vue', async () => {
        const source = await readFile(
            resolve(import.meta.dirname, '../dist/vue/directive.js'),
            'utf8',
        );
        const declarations = await readFile(
            resolve(import.meta.dirname, '../dist/vue/directive.d.ts'),
            'utf8',
        );

        expect(source).not.toContain("from 'vue'");
        expect(declarations).toContain("from 'vue'");
    });

    test('ships only ONNX Runtime beside the worker', async () => {
        const requiredAssets = [
            'ort/ort-wasm-simd-threaded.asyncify.mjs',
            'ort/ort-wasm-simd-threaded.asyncify.wasm',
        ];

        await expect(
            Promise.all(requiredAssets.map((file) => stat(resolve(distAssets, file)))),
        ).resolves.toHaveLength(2);
        for (const size of ['tiny', 'small']) {
            await expect(stat(resolve(distAssets, size))).rejects.toMatchObject({
                code: 'ENOENT',
            });
        }
    });

    test('keeps binary assets out of JavaScript and exposes traceable URLs to consumers', async () => {
        const files = await import('node:fs/promises').then(({ readdir }) => readdir(distAssets));
        const worker = files.find((file) => /^ocr\.worker-.+\.js$/.test(file));

        expect(worker).toBeDefined();

        const source = await readFile(resolve(distAssets, worker!), 'utf8');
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
        expect(
            chunks.some((chunk) =>
                chunk.includes(
                    'new URL("./assets/ort/ort-wasm-simd-threaded.asyncify.wasm", import.meta.url).href',
                ),
            ),
        ).toBe(true);
    });
});