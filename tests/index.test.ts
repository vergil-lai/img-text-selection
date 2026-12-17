import { describe, expect, test } from 'vitest';
import { createOcrSelect, OcrSelectRuntime } from '../src/index';

function invalidConfigurationCalls(): void {
    // @ts-expect-error The built-in Tiny runtime does not accept a different model.
    createOcrSelect({ model: 'tiny' });

    const runtime = createOcrSelect();
    const image = document.createElement('img');
    // @ts-expect-error A binding cannot select a different model.
    runtime.attach(image, { model: 'tiny' });
}

describe('createOcrSelect', () => {
    test('creates a runtime without external asset configuration', async () => {
        const runtime = createOcrSelect();

        expect(runtime).toBeInstanceOf(OcrSelectRuntime);

        await runtime.dispose();
    });

    test('applies cache options to the built-in runtime', async () => {
        const runtime = createOcrSelect({ cache: { maxEntries: 1, ttl: 3_600_000 } });
        const result = { width: 1, height: 1, backend: 'wasm' as const, lines: [] };
        runtime.cache('first', result);
        runtime.cache('second', result);

        expect(runtime.cached('first')).toBeUndefined();
        expect(runtime.cached('second')).toBe(result);
        await runtime.dispose();
        expect(runtime.cached('second')).toBeUndefined();
    });

    test('does not accept model options', () => {
        expect(invalidConfigurationCalls).toBeTypeOf('function');
    });
});