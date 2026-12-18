import { afterEach, expect, test, vi } from 'vitest';
import { ImgTextSelectionRuntime } from '../src/runtime';
import type { OcrLine, OcrResult } from '../src/runtime';
import { detectTables } from '../src/table';

function line(text: string, x: number, y: number, width = 8, height = 6): OcrLine {
    return {
        text,
        confidence: 1,
        box: [
            [x, y],
            [x + width, y],
            [x + width, y + height],
            [x, y + height],
        ],
    };
}

const lines = [line('标题', 10, 2), line('A', 18, 16), line('B', 96, 16), line('<&', 53, 36)];
const cells = [
    ['A', '', 'B'],
    ['', '<&', ''],
];
const table = { x: [10, 50, 90, 130], y: [12, 32, 52], cells };

function fixture() {
    const width = 320;
    const height = 120;
    const data = new Uint8ClampedArray(width * height * 4).fill(230);
    for (let p = 3; p < data.length; p += 4) data[p] = 255;
    function grid(left: number, top: number) {
        for (let y = 0; y <= 40; y++) {
            for (let x = 0; x <= 120; x++) {
                if (y % 20 && x % 40) continue;
                const offset = ((top + y) * width + left + x) * 4;
                data.fill(x === 40 ? 227 : 50, offset, offset + 3);
            }
        }
    }
    return { image: { width, height, data } as ImageData, grid };
}

test('locates separate grids without a crop and keeps faint borders and empty cells', () => {
    const { image, grid } = fixture();
    grid(10, 12);
    grid(170, 12);
    grid(10, 70);
    const tables = detectTables(image, [...lines, line('D', 180, 18), line('E', 20, 76)]);
    expect(tables).toHaveLength(3);
    expect(tables[0]).toEqual(table);
    expect(tables[1]?.cells[0]?.[0]).toBe('D');
    expect(tables[2]?.cells[0]?.[0]).toBe('E');
});

test('ignores plain text and grids outside the text', () => {
    const { image, grid } = fixture();
    expect(detectTables(image, lines)).toEqual([]);
    grid(160, 20);
    expect(detectTables(image, lines)).toEqual([]);
});

test('does not turn the shadow beside a border into a narrow empty column', () => {
    const { image, grid } = fixture();
    grid(10, 12);
    for (let y = 13; y < 52; y++) {
        if (y === 32 || y % 7 === 0) continue;
        const offset = (y * image.width + 16) * 4;
        image.data.fill(224, offset, offset + 3);
    }
    expect(detectTables(image, lines)).toEqual([table]);
});

test('keeps the header when part of a vertical divider is missing', () => {
    const { image, grid } = fixture();
    grid(10, 12);
    for (let y = 13; y <= 20; y++) {
        const offset = (y * image.width + 50) * 4;
        image.data.fill(230, offset, offset + 3);
    }
    expect(detectTables(image, lines)).toEqual([table]);
});

function setup(tables = [table], ocrLines = lines) {
    const image = document.createElement('img');
    image.src = 'data:image/png;base64,test';
    document.body.append(image);
    const result: OcrResult = { width: 320, height: 120, lines: ocrLines, tables, backend: 'wasm' };
    const recognize = vi.fn(async () => result);
    const runtime = new ImgTextSelectionRuntime({ engine: { recognize, dispose: vi.fn() } });
    return { runtime, image, recognize };
}

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    getSelection()?.removeAllRanges();
});

test('leaves the clipboard untouched by default, with false, or without a detected table', async () => {
    const { runtime, image } = setup();
    const write = vi.spyOn(navigator.clipboard, 'write');
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await runtime.getText(image);
    await runtime.getText(image, false);
    await runtime.getTables(image);
    await runtime.getTables(image, false);
    await runtime.getContent(image);
    const plain = setup([]);
    expect(await plain.runtime.getTables(plain.image, true)).toEqual([]);
    await plain.runtime.dispose();
    expect(write).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    await runtime.dispose();
});

test('copies the returned text on request, including on cache hits', async () => {
    const { runtime, image, recognize } = setup();
    const text = await runtime.getText(image);
    expect(await runtime.getText('img', true)).toBe(text);
    expect(await navigator.clipboard.readText()).toBe(text);
    expect(recognize).toHaveBeenCalledTimes(1);
    await runtime.dispose();
});

test('copies the whole image in reading order without repeating text inside tables', async () => {
    const { runtime, image, recognize } = setup(
        [table],
        [...lines, line('右侧', 170, 20), line('说明', 70, 64), line('备注', 20, 65)],
    );
    const expected = ['标题', cells, '右侧', '备注 说明'];
    const blocks = await runtime.getContent('img', true);
    expect(blocks).toEqual(expected);
    expect(await navigator.clipboard.readText()).toBe(
        '标题\r\nA\t\tB\r\n\t<&\t\r\n右侧\r\n备注 说明',
    );
    const [item] = await navigator.clipboard.read();
    const html = await (await item!.getType('text/html')).text();
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(
        [...parsed.querySelectorAll('tr')].map((row) => [...row.cells].map((td) => td.textContent)),
    ).toEqual([['标题'], ...cells, ['右侧'], ['备注 说明']]);
    const grid = blocks[1];
    if (Array.isArray(grid)) grid[0]![0] = 'edited';
    expect(await runtime.getContent(image)).toEqual(expected);
    expect(await runtime.getTables(image)).toEqual([cells]);
    expect(recognize).toHaveBeenCalledTimes(1);
    await runtime.dispose();
});

test('keeps all tables, the text between them and the footer', async () => {
    const second = { ...table, y: [68, 88, 108] };
    const { runtime, image } = setup(
        [second, table],
        [...lines, line('第二张表', 10, 55), line('A', 18, 70), line('完', 10, 110)],
    );
    expect(await runtime.getContent(image)).toEqual(['标题', cells, '第二张表', cells, '完']);
    await runtime.dispose();
});

test('copies text-only images without HTML table markup', async () => {
    const { runtime, image } = setup([], [line('发票', 10, 8), line('001', 10, 30)]);
    expect(await runtime.getContent(image, true)).toEqual(['发票', '001']);
    expect(await navigator.clipboard.readText()).toBe('发票\n001');
    await runtime.dispose();
});

test('keeps a large left heading separate from the stacked contact lines on its right', async () => {
    const grid = { ...table, y: [168, 189, 210] };
    const { runtime, image } = setup(
        [grid],
        [
            line('地址第一行', 321, 28, 302, 21),
            line('地址第二行', 322, 47, 109, 19),
            line('商户名称', 51, 52, 161, 31),
            line('联系人', 501, 63, 55, 21),
            line('手机', 322, 64, 152, 20),
            line('A', 18, 172),
        ],
    );
    expect(await runtime.getContent(image, true)).toEqual([
        '商户名称',
        '地址第一行',
        '地址第二行',
        '手机 联系人',
        cells,
    ]);
    expect(await navigator.clipboard.readText()).toMatch(/^商户名称\r\n地址第一行\r\n地址第二行/);
    await runtime.dispose();
});

test('keeps a large note beside the grid below the header', async () => {
    const { runtime, image } = setup(
        [table],
        [line('表头', 210, 3), line('A', 18, 16), line('旁注', 156, 18, 32, 22)],
    );
    expect(await runtime.getContent(image)).toEqual(['表头', cells, '旁注']);
    await runtime.dispose();
});

test('copies every table as TSV and HTML with a blank row between tables', async () => {
    const { runtime, image } = setup([table, { ...table, cells: [['C', 'D']] }]);
    expect(await runtime.getTables(image, true)).toEqual([cells, [['C', 'D']]]);
    const [item] = await navigator.clipboard.read();
    expect(await (await item!.getType('text/plain')).text()).toBe('A\t\tB\r\n\t<&\t\r\n\r\nC\tD');
    const html = await (await item!.getType('text/html')).text();
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(
        [...parsed.querySelectorAll('tr')].map((row) => [...row.cells].map((td) => td.textContent)),
    ).toEqual([...cells, [''], ['C', 'D']]);
    await runtime.dispose();
});

test('falls back to TSV without ClipboardItem and reports denied writes', async () => {
    const { runtime, image } = setup();
    vi.stubGlobal('ClipboardItem', undefined);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    expect(await runtime.getTables(image, true)).toEqual([cells]);
    expect(write).toHaveBeenCalledWith('A\t\tB\r\n\t<&\t');
    write.mockRejectedValueOnce(new Error('denied'));
    await expect(runtime.getText(image, true)).rejects.toThrow('denied');
    await runtime.dispose();
});

test('reads without activation, shares recognition with activation and isolates returned rows', async () => {
    const { runtime, image, recognize } = setup();
    const [text, tables] = await Promise.all([runtime.getText('img'), runtime.getTables(image)]);
    expect(text).toBe('标题\nA\nB\n<&');
    expect(tables).toEqual([cells]);
    tables[0]![0]![0] = 'edited';
    expect(await runtime.getTables(image)).toEqual([
        [
            ['A', '', 'B'],
            ['', '<&', ''],
        ],
    ]);
    expect(document.querySelector('.img-text-selection-host')).toBeNull();
    await runtime.attach(image).activate();
    expect(recognize).toHaveBeenCalledTimes(1);
    await runtime.dispose();
    await expect(runtime.getText(image)).rejects.toThrow('disposed');
});

test('returns no tables for ordinary text and retries after a failed recognition', async () => {
    const { runtime, image, recognize } = setup([]);
    recognize.mockRejectedValueOnce(new Error('failed'));
    await expect(runtime.getTables(image)).rejects.toThrow('failed');
    expect(await runtime.getTables(image)).toEqual([]);
    await runtime.dispose();
});

test('reverse drag on a scaled layer copies TSV and escaped HTML, then clears outside the grid', async () => {
    const { runtime, image } = setup();
    await runtime.attach(image).activate();
    const layer = document.querySelector<SVGSVGElement>('.img-text-selection-text-layer')!;
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 30, 160, 60));
    function pointer(type: string, x: number, y: number) {
        layer.dispatchEvent(
            new PointerEvent(type, { bubbles: true, clientX: 40 + x / 2, clientY: 30 + y / 2 }),
        );
    }
    function copy() {
        const clipboard = new Map<string, string>();
        const event = new Event('copy', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { setData: clipboard.set.bind(clipboard) },
        });
        layer.dispatchEvent(event);
        return clipboard;
    }
    pointer('pointerdown', 110, 44);
    pointer('pointermove', 20, 20);
    pointer('pointerup', 20, 20);
    expect(layer.querySelector('.img-text-selection-cells')?.getAttribute('width')).toBe('120');
    const data = copy();
    expect(data.get('text/plain')).toBe('A\t\tB\r\n\t<&\t');
    const parsed = new DOMParser().parseFromString(data.get('text/html')!, 'text/html');
    expect([...parsed.querySelectorAll('td')].map((td) => td.textContent)).toEqual(cells.flat());
    pointer('pointerdown', 60, 40);
    pointer('pointerup', 60, 40);
    expect(copy().get('text/plain')).toBe('<&');
    pointer('pointerdown', 30, 5);
    expect(copy().size).toBe(0);
    pointer('pointerdown', 60, 40);
    pointer('pointercancel', 60, 40);
    expect(copy().size).toBe(0);
    await runtime.dispose();
});