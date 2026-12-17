// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(import.meta.dirname, '..');

test('postinstall fills missing Tiny assets and the CLI can refresh them', async () => {
    const cwd = await mkdtemp(resolve(tmpdir(), 'ocr-install-'));
    const tiny = resolve(cwd, 'public/img-text-selection/tiny');
    const install = () =>
        execFileSync(process.execPath, ['scripts/install-tiny.mjs'], {
            cwd: root,
            env: { INIT_CWD: cwd, npm_command: 'install' },
        });
    try {
        install();
        expect(await readdir(resolve(tiny, '..'))).toEqual(['tiny']);
        expect(new Set(await readdir(tiny))).toEqual(
            new Set(['det.onnx', 'dictionary.json', 'rec.onnx']),
        );
        const dictionary = resolve(tiny, 'dictionary.json');
        await writeFile(dictionary, '[]');
        install();
        expect(await readFile(dictionary, 'utf8')).toBe('[]');
        execFileSync(
            process.execPath,
            [resolve(root, 'scripts/download.mjs'), 'download', 'tiny'],
            { cwd },
        );
        expect(await readFile(dictionary, 'utf8')).toBe(
            await readFile(resolve(root, 'runtime-assets/tiny/dictionary.json'), 'utf8'),
        );
    } finally {
        await rm(cwd, { recursive: true, force: true });
    }
});