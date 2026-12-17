#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { copyTiny, defaultOutput, downloadModel } from './models.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { output: { type: 'string', default: defaultOutput } },
});
const [command, size = 'tiny'] = positionals;
if (command !== 'download' || positionals.length > 2 || !['tiny', 'small'].includes(size)) {
    console.error(
        'Usage: npx img-text-selection download [tiny|small] [--output public/img-text-selection]',
    );
    process.exitCode = 1;
} else if (size === 'tiny') {
    await copyTiny(values.output);
} else {
    await downloadModel(size, values.output);
}