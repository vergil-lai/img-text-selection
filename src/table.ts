import type { OcrLine } from './runtime';

export interface OcrTable {
    /** 原图坐标中的列、行边界，包含两侧外框。 */
    x: number[];
    y: number[];
    cells: string[][];
}

interface Rule {
    left: number;
    right: number;
    y: number;
}

// 与两侧背景比较，保留灰底上的浅色细线；交点附近允许少量断点。
function isStroke(gray: Uint8Array, i: number, pos: number, size: number, step: number): boolean {
    const threshold = gray[i]! + 3;
    return (
        (pos < 3 || gray[i - 3 * step]! >= threshold) &&
        (pos + 3 >= size || gray[i + 3 * step]! >= threshold)
    );
}

function horizontalRules(gray: Uint8Array, width: number, height: number): Rule[] {
    const rules: Rule[] = [];
    for (let y = 0; y < height; y++) {
        let left = 0;
        let right = -1;
        let hits = 0;
        for (let x = 0; x <= width; x++) {
            if (x < width && isStroke(gray, y * width + x, y, height, width)) {
                if (!hits) left = x;
                right = x;
                hits++;
            } else if (hits && (x - right > 5 || x === width)) {
                if (right - left >= 24 && hits >= (right - left) * 0.65) {
                    rules.push({ left, right, y });
                }
                hits = 0;
            }
        }
    }
    return rules;
}

function columns(gray: Uint8Array, width: number, top: Rule, bottom: Rule): number[] {
    const edges: number[] = [];
    let best = 0;
    for (let x = Math.max(0, top.left - 3); x <= Math.min(width - 1, top.right + 3); x++) {
        let hits = 0;
        for (let y = top.y + 1; y < bottom.y; y++) {
            if (isStroke(gray, y * width + x, x, width, 1)) hits++;
        }
        if (hits < (bottom.y - top.y - 1) * 0.65) continue;
        // 两侧各采样 3 像素，同一边框及其阴影只保留覆盖最完整的竖线。
        if (!edges.length || x - edges.at(-1)! > 6) {
            edges.push(x);
            best = hits;
        } else if (hits > best) {
            edges[edges.length - 1] = x;
            best = hits;
        }
    }
    return edges;
}

// 按横线的左右端点配对，纵向不连通时开始一张新表。
function rowGroups(gray: Uint8Array, width: number, height: number): Rule[][] {
    const groups: Rule[][] = [];
    const active: Rule[][] = [];
    for (const rule of horizontalRules(gray, width, height)) {
        const index = active.findIndex((group) => {
            const first = group[0]!;
            return Math.abs(first.left - rule.left) <= 5 && Math.abs(first.right - rule.right) <= 5;
        });
        if (index === -1) {
            active.push([rule]);
            continue;
        }
        const group = active[index]!;
        const top = group.at(-1)!;
        if (rule.y - top.y < 8) continue;
        if (columns(gray, width, top, rule).length < 2) {
            active[index] = [rule];
            continue;
        }
        if (group.length === 1) groups.push(group);
        group.push(rule);
    }
    return groups.filter((group) => group.length >= 3);
}

export function cellIndex(edges: number[], position: number): number {
    const end = edges.findIndex((edge) => edge > position);
    return end === -1 ? edges.length - 2 : Math.max(0, end - 1);
}

function cellForLine({ x, y }: Pick<OcrTable, 'x' | 'y'>, { box }: OcrLine) {
    const cx = (box[0][0] + box[2][0]) / 2;
    const cy = (box[0][1] + box[2][1]) / 2;
    if (cx < x[0]! || cx >= x.at(-1)! || cy < y[0]! || cy >= y.at(-1)!) return;
    return { row: cellIndex(y, cy), column: cellIndex(x, cx) };
}

/** 表格作为整体参与排序，表内文字只从单元格输出一次。 */
export function contentBlocks(lines: OcrLine[], tables: OcrTable[]): (string | string[][])[] {
    const blocks: { top: number; left: number; value: string | string[][] }[] = tables.map(
        (table) => ({
            top: table.y[0]!,
            left: table.x[0]!,
            value: table.cells.map((row) => row.slice()),
        }),
    );
    const outside = lines.filter((line) => !tables.some((table) => cellForLine(table, line)));
    // 票据左上方的大字抬头可能低于右侧地址首行，先独立排出，避免拼进地址续行。
    const first = outside[0]?.box;
    if (first) {
        const heading = outside.findIndex(({ box }, index) => {
            const height = box[2][1] - box[0][1];
            return (
                index > 0 &&
                height >= 1.4 * (first[2][1] - first[0][1]) &&
                box[0][1] - first[0][1] <= height &&
                tables.every((table) => box[2][1] <= table.y[0]!) &&
                outside.slice(0, index).every((line) => line.box[0][0] > box[2][0])
            );
        });
        if (heading > 0) {
            const title = outside.splice(heading, 1)[0]!;
            blocks.push({ top: first[0][1], left: title.box[0][0], value: title.text });
        }
    }
    // OCR 已按上边缘排序。同一行的多个文字框按横向位置拼接。
    for (let i = 0; i < outside.length;) {
        const start = i;
        const { box } = outside[start]!;
        const middle = (box[0][1] + box[2][1]) / 2;
        i++;
        while (i < outside.length && outside[i]!.box[0][1] < middle) i++;
        const row = outside.slice(start, i);
        row.sort((a, b) => a.box[0][0] - b.box[0][0]);
        blocks.push({
            top: box[0][1],
            left: row[0]!.box[0][0],
            value: row.map((line) => line.text).join(' '),
        });
    }
    blocks.sort((a, b) => a.top - b.top || a.left - b.left);
    return blocks.map((block) => block.value);
}

/** 在原始分辨率下定位规则网格，再按文字框中心归入单元格。 */
export function detectTables(image: ImageData, lines: OcrLine[]): OcrTable[] {
    const { width, height, data } = image;
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) {
        const p = i * 4;
        const value = (data[p]! * 299 + data[p + 1]! * 587 + data[p + 2]! * 114) / 1000;
        gray[i] = Math.round(255 - ((255 - value) * data[p + 3]!) / 255);
    }
    const tables: OcrTable[] = [];
    for (const group of rowGroups(gray, width, height)) {
        // 整表投影，避免单行的短断线或字形笔画改变列数。
        const x = columns(gray, width, group[0]!, group.at(-1)!);
        if (x.length < 3) continue;
        const y = group.map((rule) => rule.y);
        const cells = Array.from({ length: y.length - 1 }, () =>
            Array<string>(x.length - 1).fill(''),
        );
        let populated = false;
        const table = { x, y, cells };
        for (const line of lines) {
            const cell = cellForLine(table, line);
            if (!cell) continue;
            const row = cells[cell.row]!;
            const { column } = cell;
            row[column] = row[column] ? row[column] + ' ' + line.text : line.text;
            populated = true;
        }
        if (populated) tables.push(table);
    }
    return tables;
}