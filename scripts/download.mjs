#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { downloadModel } from './models.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { output: { type: 'string', default: 'public/ocr-select' } },
});
if (positionals.length !== 2 || positionals[0] !== 'download' || positionals[1] !== 'small') {
    console.error('Usage: npx img-text-selection download small [--output public/ocr-select]');
    process.exitCode = 1;
} else {
    await downloadModel('small', values.output);
}