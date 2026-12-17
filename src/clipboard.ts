/** 拖选和整表复制使用相同的单元格转义和行列分隔符。 */
export function formatTable(rows: string[][]): { text: string; html: string } {
    const table = document.createElement('table');
    const lines = rows.map((row) => {
        const tr = table.insertRow();
        return row
            .map((value) => {
                const text = value.replace(/[\r\n\t]+/g, ' ');
                const td = tr.insertCell();
                td.setAttribute('style', 'mso-number-format:"\\@"');
                td.textContent = text;
                return text;
            })
            .join('\t');
    });
    return { text: lines.join('\r\n'), html: table.outerHTML };
}

export async function writeClipboard({
    text,
    html,
}: {
    text: string;
    html?: string;
}): Promise<void> {
    const clipboard = navigator.clipboard;
    if (!clipboard) throw new Error('Clipboard access is unavailable');
    if (!html || !clipboard.write || typeof ClipboardItem === 'undefined') {
        return clipboard.writeText(text);
    }
    await clipboard.write([
        new ClipboardItem({
            'text/plain': new Blob([text], { type: 'text/plain' }),
            'text/html': new Blob([html], { type: 'text/html' }),
        }),
    ]);
}