// @vitest-environment node

import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import tiny from '@img-text-selection/model-ppocrv6-tiny';
import small from '../runtime-assets/small';

test.each([tiny, small])('$name exports its own asset URLs', async (model) => {
    const root = new URL(`../runtime-assets/${model.directory}/`, import.meta.url);
    const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
    expect(model).toEqual({
        name: pkg.name,
        version: pkg.version,
        directory: model.directory,
        det: new URL('det.onnx', root).href,
        rec: new URL('rec.onnx', root).href,
        dictionary: new URL('dictionary.json', root).href,
    });
    expect(pkg.files).toEqual(expect.arrayContaining(['index.js', 'index.d.ts']));
});