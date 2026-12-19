import tiny from '@img-text-selection/model-ppocrv6-tiny';
import { describe, expect, expectTypeOf, test } from 'vitest';
import {
    createImgTextSelection,
    ImgTextSelectionRuntime,
    type ImgTextSelectionTarget,
    type ImgTextSelectionOptions,
    type ImgTextSelectionAttachOptions,
} from '../src/index';

describe('createImgTextSelection', () => {
    test('exposes trigger, model, readImage and cache options', () => {
        expectTypeOf<keyof ImgTextSelectionOptions>().toEqualTypeOf<
            'trigger' | 'model' | 'readImage' | 'cache'
        >();
        expectTypeOf<ImgTextSelectionOptions['readImage']>().toEqualTypeOf<
            ((image: HTMLImageElement) => Promise<ArrayBuffer>) | undefined
        >();
    });

    test('creates a runtime without external asset configuration', async () => {
        const runtime = createImgTextSelection();

        expect(runtime).toBeInstanceOf(ImgTextSelectionRuntime);
        expectTypeOf(runtime.attach).toBeCallableWith('img' as ImgTextSelectionTarget);
        expectTypeOf(runtime.attach).toBeCallableWith('img', {
            trigger: 'manual',
        } satisfies ImgTextSelectionAttachOptions);

        await runtime.dispose();
    });

    test('applies cache options to the built-in runtime', async () => {
        const runtime = createImgTextSelection({ cache: { maxEntries: 1, ttl: 3_600_000 } });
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
        expect(() => createImgTextSelection({ model: { detection: tiny } })).toThrow(TypeError);
        expect(() => createImgTextSelection({ model: 'ppocrv6-tiny' })).toThrow(TypeError);
        expect(() => createImgTextSelection({ model: '' })).toThrow(TypeError);
        expect(() => createImgTextSelection({ model: 'javascript:alert(1)' })).toThrow(TypeError);
    });
});