import { formatTable } from './clipboard';
import { cellIndex } from './table';
import type { OcrTable } from './table';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function rectangle(left: number, top: number, right: number, bottom: number): SVGRectElement {
    const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
    rect.setAttribute('x', String(left));
    rect.setAttribute('y', String(top));
    rect.setAttribute('width', String(right - left));
    rect.setAttribute('height', String(bottom - top));
    return rect;
}

interface Range {
    table: OcrTable;
    startRow: number;
    startColumn: number;
    row: number;
    column: number;
}

/** 以原图坐标维护同一张表中的矩形选区。 */
export class TableSelection {
    #range: Range | undefined;
    #pointer: number | undefined;
    #highlight: SVGRectElement | undefined;

    constructor(
        private readonly layer: SVGSVGElement,
        private readonly size: { width: number; height: number },
        private readonly tables: OcrTable[],
    ) {
        for (const { x, y } of tables) {
            const area = rectangle(x[0]!, y[0]!, x.at(-1)!, y.at(-1)!);
            area.classList.add('img-text-selection-table');
            layer.append(area);
        }
        layer.setAttribute('tabindex', '-1');
        layer.addEventListener('blur', () => this.clear());
        layer.addEventListener('pointermove', (event) => this.#move(event));
        layer.addEventListener('pointercancel', (event) => {
            if (event.pointerId === this.#pointer) this.clear();
        });
        layer.addEventListener('lostpointercapture', (event) => {
            if (event.pointerId === this.#pointer) this.clear();
        });
    }

    #point(event: PointerEvent) {
        const rect = this.layer.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) * this.size.width) / rect.width,
            y: ((event.clientY - rect.top) * this.size.height) / rect.height,
        };
    }

    start(event: PointerEvent): boolean {
        if (event.button !== 0 || this.#pointer !== undefined) return false;
        this.clear();
        const { x, y } = this.#point(event);
        const table = this.tables.find(
            (t) => x >= t.x[0]! && x <= t.x.at(-1)! && y >= t.y[0]! && y <= t.y.at(-1)!,
        );
        if (!table) return false;
        event.preventDefault();
        getSelection()?.removeAllRanges();
        this.layer.focus({ preventScroll: true });
        this.layer.setPointerCapture?.(event.pointerId);
        this.#pointer = event.pointerId;
        const row = cellIndex(table.y, y);
        const column = cellIndex(table.x, x);
        this.#range = { table, row, column, startRow: row, startColumn: column };
        this.#render();
        return true;
    }

    #move(event: PointerEvent): void {
        const range = this.#range;
        if (!range || event.pointerId !== this.#pointer) return;
        const { x, y } = this.#point(event);
        const row = cellIndex(range.table.y, y);
        const column = cellIndex(range.table.x, x);
        if (row === range.row && column === range.column) return;
        range.row = row;
        range.column = column;
        this.#render();
    }

    finish(event: PointerEvent): void {
        if (event.pointerId !== this.#pointer) return;
        this.#move(event);
        this.#pointer = undefined;
    }

    clear(): void {
        this.#highlight?.remove();
        this.#range = undefined;
        this.#pointer = undefined;
    }

    get selected(): boolean {
        return !!this.#range;
    }

    #bounds() {
        const { row, column, startRow, startColumn } = this.#range!;
        return {
            left: Math.min(column, startColumn),
            right: Math.max(column, startColumn) + 1,
            top: Math.min(row, startRow),
            bottom: Math.max(row, startRow) + 1,
        };
    }

    #render(): void {
        const { x, y } = this.#range!.table;
        const { left, top, right, bottom } = this.#bounds();
        this.#highlight?.remove();
        this.#highlight = rectangle(x[left]!, y[top]!, x[right]!, y[bottom]!);
        this.#highlight.classList.add('img-text-selection-cells');
        this.layer.append(this.#highlight);
    }

    copy(data: DataTransfer): void {
        const { left, top, right, bottom } = this.#bounds();
        const rows = this.#range!.table.cells
            .slice(top, bottom)
            .map((row) => row.slice(left, right));
        const { text, html } = formatTable(rows);
        data.setData('text/plain', text);
        data.setData('text/html', html);
    }
}