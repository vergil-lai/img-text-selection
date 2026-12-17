import { describe, expect, expectTypeOf, test } from 'vitest';
import { createOcrSelect, OcrSelectRuntime, type OcrSelectTarget } from '../src/index';

describe('createOcrSelect', () => {
    test('creates a runtime without external asset configuration', async () => {
        const runtime = createOcrSelect();

        expect(runtime).toBeInstanceOf(OcrSelectRuntime);
        expectTypeOf(runtime.attach).parameters.toEqualTypeOf<[OcrSelectTarget]>();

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

    test('rejects incomplete or unknown model selections', () => {
        // @ts-expect-error Mixed configurations must specify both models.
        expect(() => createOcrSelect({ model: { detection: 'tiny' } })).toThrow(TypeError);
        // @ts-expect-error Only Tiny and Small are supported.
        expect(() => createOcrSelect({ model: 'large' })).toThrow(TypeError);
    });
});