import smallModel from '@img-text-selection/model-ppocrv6-small';
import { createOcrSelect } from 'img-text-selection';
import type { OcrSelectBinding, OcrSelectRuntime, OcrSelectState } from 'img-text-selection';
import 'img-text-selection/style.css';
import salesSlip from './sales-slip.png';
import settings from './print-bridge.png';
import jobs from './print-jobs.png';
import receipt from '../../demo/typescript/src/sample.png';
import { setupZoom } from './zoom';
import './style.css';

const languageKey = 'img-text-selection:language';
let zh = /^zh(?:-|$)/i.test(navigator.language);
try {
    const saved = localStorage.getItem(languageKey);
    if (saved === 'zh' || saved === 'en') zh = saved === 'zh';
} catch {
    // 浏览器禁用存储时仍可按浏览器语言启动。
}

function translateText(element: HTMLElement) {
    const meta = element instanceof HTMLMetaElement;
    element.dataset.en ??= meta ? element.content : element.textContent;
    const text = zh ? element.dataset.zh! : element.dataset.en;
    if (meta) element.content = text;
    else element.textContent = text;
}

function renderLanguage() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    document.querySelectorAll<HTMLElement>('[data-zh]').forEach(translateText);
    for (const element of document.querySelectorAll<HTMLElement>('[data-zh-label]')) {
        element.dataset.enLabel ??= element.title || element.getAttribute('aria-label')!;
        const label = zh ? element.dataset.zhLabel! : element.dataset.enLabel;
        if (element.hasAttribute('aria-label')) element.setAttribute('aria-label', label);
        if (element.title) element.title = label;
    }
    document.querySelector<HTMLAnchorElement>('#api')!.href = zh
        ? 'https://github.com/vergil-lai/img-text-selection/blob/main/README_zh.md#api'
        : 'https://github.com/vergil-lai/img-text-selection#api';
    const selected = samples.querySelector('[aria-pressed="true"]');
    if (selected) image.alt = selected.textContent!;
    if (error.textContent) showFileError();
    renderStatus();
    void renderResult();
    renderSnippet();
}

const image = document.querySelector<HTMLImageElement>('#document')!;
const input = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector('#status')!;
const error = document.querySelector('#error')!;
const layer = document.querySelector<HTMLButtonElement>('#layer')!;
const reset = document.querySelector<HTMLButtonElement>('#reset')!;
const source = document.querySelector<HTMLAnchorElement>('#source')!;
const samples = document.querySelector('#samples')!;
const tableHint = document.querySelector<HTMLElement>('#table-hint')!;
const getText = document.querySelector<HTMLButtonElement>('#get-text')!;
const getTables = document.querySelector<HTMLButtonElement>('#get-tables')!;
const feedback = document.querySelector('#feedback')!;
let feedbackTimer: number;
const preview = document.querySelector<HTMLButtonElement>('#preview')!;
const panel = document.querySelector<HTMLElement>('#results')!;
const result = document.querySelector('#result')!;
const notice = document.querySelector('#notice')!;
const copyResult = document.querySelector<HTMLButtonElement>('#copy-result')!;
const formats = document.querySelectorAll<HTMLButtonElement>('#formats button');
type Mode = 'getContent' | 'getTables' | 'getText';
let mode: Mode = 'getContent';
let ready = false;
const models = document.querySelector('#models')!;
const small = models.querySelector<HTMLInputElement>('[value="ppocrv6-small"]')!;
let runtime: OcrSelectRuntime;
let binding: OcrSelectBinding;
const closeZoom = setupZoom(image);
let started = 0;

let duration = '';
function onStateChange(state: OcrSelectState) {
    if (state.status === 'recognizing') started = performance.now();
    if (state.status === 'active') {
        duration = started ? `${((performance.now() - started) / 1000).toFixed(2)} s` : '';
        if (!ready) {
            ready = true;
            getText.disabled = getTables.disabled = false;
            void renderResult();
        }
    }
    if (state.status !== 'recognizing') started = 0;
    // 运行时会在点击图片外部时收起文字层。体验页需要在操作工具栏后保持可选。
    if (state.status === 'idle') requestAnimationFrame(activate);
    renderStatus();
}

function bindModel() {
    runtime = createOcrSelect({
        ...(small.checked && { model: smallModel }),
        cache: { maxEntries: 6 },
    });
    binding = runtime.attach(image);
    binding.subscribe(onStateChange);
}

models.addEventListener('change', () => {
    void runtime.dispose();
    resetResults();
    bindModel();
    renderSnippet();
    activate();
});

function renderStatus() {
    const state = binding.state;
    status.setAttribute('data-state', state.status);
    if (state.status === 'recognizing') {
        const size = small.checked ? 53 : 29;
        status.textContent = zh
            ? `正在识别… 首次需加载约 ${size} MiB 资源`
            : `Recognizing text… About ${size} MiB on first use`;
        const overlay = document.querySelector('.ocr-select-status');
        if (overlay) overlay.textContent = zh ? '正在识别文字…' : 'Recognizing text…';
    } else if (state.status === 'active') {
        const time = duration || (zh ? '已缓存' : 'Cached');
        const lines = document.querySelectorAll('.ocr-select-text-layer text').length;
        const summary = zh
            ? `可拖选复制 · ${lines} 行`
            : `Ready · ${lines} ${lines === 1 ? 'line' : 'lines'}`;
        status.textContent = lines
            ? `${summary} · ${time} · ${state.backend.toUpperCase()}`
            : zh
              ? '未发现文字，试试更清晰的图片'
              : 'No text found. Try a clearer image.';
    } else if (state.status === 'error') {
        status.textContent = zh
            ? '识别失败，请在图片中重试'
            : 'Recognition failed. Click Retry on the image.';
        const retry = document.querySelector('.ocr-select-retry');
        if (retry) {
            retry.textContent = zh ? '重试' : 'Retry';
            retry.parentElement?.replaceChildren(zh ? '文字识别失败' : 'Recognition failed', retry);
        }
    } else if (state.status === 'idle') {
        if (image.src && image.complete && !image.naturalWidth) {
            status.textContent = zh
                ? '无法读取图片，请尝试其他图片。'
                : 'Could not open this image. Try another one.';
        } else {
            status.textContent = zh ? '正在加载图片…' : 'Loading image…';
        }
    }
}

async function renderResult() {
    if (panel.hidden) return;
    const labels = zh
        ? { getContent: '复制全部', getTables: '复制表格', getText: '复制全文' }
        : { getContent: 'Copy all', getTables: 'Copy tables', getText: 'Copy text' };
    copyResult.textContent = labels[mode];
    document.querySelector('#method')!.textContent = mode + '()';
    notice.textContent = '';
    result.replaceChildren();
    copyResult.disabled = true;
    if (!ready) return;
    const selected = mode;
    const src = image.src;
    const current = runtime;
    const data = await current[mode](image);
    if (current !== runtime || selected !== mode || src !== image.src) return;
    if (typeof data === 'string') {
        result.textContent = data;
    } else if (!data.length) {
        result.textContent = zh ? '未检测到表格，请切换到整图。' : 'No tables detected. Try All.';
        return;
    } else {
        const sizes: string[] = [];
        for (const block of data) {
            if (typeof block === 'string') {
                const line = document.createElement('div');
                line.textContent = block;
                result.append(line);
                continue;
            }
            const table = document.createElement('table');
            for (const row of block) {
                const tr = table.insertRow();
                for (const value of row) tr.insertCell().textContent = value;
            }
            result.append(table);
            sizes.push(
                zh
                    ? `${block.length} 行 × ${block[0]!.length} 列`
                    : `${block.length} rows × ${block[0]!.length} columns`,
            );
        }
        notice.textContent = sizes.join(' · ');
    }
    copyResult.disabled = false;
}

preview.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    preview.setAttribute('aria-expanded', String(!panel.hidden));
    void renderResult();
});
for (const button of formats) {
    button.addEventListener('click', () => {
        mode = button.dataset.mode as Mode;
        formats.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        void renderResult();
    });
}
function logResult(method: Mode, data: string | (string | string[][])[]) {
    const count = typeof data === 'string' ? data.split('\n').length : data.length;
    const unit = {
        getText: zh ? '行文字' : 'lines',
        getTables: zh ? '张表格' : 'tables',
        getContent: zh ? '个内容块' : 'blocks',
    }[method];
    console.group(
        '%c %s() %c  %s  ·  %d %s',
        'background:#6246ec;color:white;border-radius:4px;padding:2px 4px;font-weight:bold',
        method,
        'font-weight:600',
        image.alt,
        count,
        unit,
    );
    if (typeof data === 'string') {
        console.log(data);
    } else {
        let index = 0;
        for (const block of data) {
            if (typeof block === 'string') {
                console.log(block);
                continue;
            }
            console.group(
                `${zh ? '表格' : 'Table'} ${++index}  ·  ${block.length} × ${block[0]!.length}`,
            );
            console.table(block);
            console.groupEnd();
        }
        console.log(zh ? '原始数据' : 'Raw data', data);
    }
    console.groupEnd();
}

async function copyData(method: Mode) {
    const src = image.src;
    const current = runtime;
    let message: string;
    try {
        const data = await current[method](image, true);
        logResult(method, data);
        message = data.length
            ? zh
                ? '已复制并输出到控制台'
                : 'Copied and logged to console'
            : zh
              ? '未检测到表格，剪贴板保持不变'
              : 'No tables found. Clipboard unchanged.';
    } catch {
        message = zh ? '复制失败，请检查剪贴板权限' : 'Check clipboard permissions';
    }
    if (current !== runtime || src !== image.src) return;
    feedback.textContent = message;
    window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => (feedback.textContent = ''), 2800);
}
getText.addEventListener('click', () => copyData('getText'));
getTables.addEventListener('click', () => copyData('getTables'));
copyResult.addEventListener('click', () => copyData(mode));

function activate() {
    if (image.complete && image.naturalWidth && binding.state.status === 'idle')
        void binding.activate();
}

image.addEventListener('load', activate);
layer.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('highlight');
    layer.setAttribute('aria-pressed', String(enabled));
});

function resetResults() {
    ready = false;
    getText.disabled = getTables.disabled = true;
    feedback.textContent = '';
    void renderResult();
}

function showImage(url: string, label: string) {
    closeZoom();
    binding.deactivate();
    resetResults();
    if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
    error.textContent = '';
    image.alt = label;
    image.src = url;
    source.hidden = url !== settings && url !== jobs;
    tableHint.hidden = url !== salesSlip;
    reset.hidden = !url.startsWith('blob:');
    for (const button of samples.children) {
        button.setAttribute('aria-pressed', String(button.textContent === label && reset.hidden));
    }
}

for (const [url, label, chinese] of [
    [settings, 'PrintBridge', 'PrintBridge'],
    [jobs, 'Print jobs', '打印记录'],
    [receipt, 'Receipt', '票据'],
    [salesSlip, 'Sales slip', '销售单'],
] as const) {
    const button = document.createElement('button');
    button.textContent = label;
    button.dataset.zh = chinese;
    button.addEventListener('click', () => showImage(url, button.textContent));
    samples.append(button);
}
function showDefaultSample() {
    showImage(settings, samples.firstElementChild!.textContent);
}
reset.addEventListener('click', showDefaultSample);
image.addEventListener('error', renderStatus);

function showFileError() {
    error.textContent = zh
        ? '请选择 PNG、JPEG 或 WebP 图片。'
        : 'Choose a PNG, JPEG, or WebP image.';
}

function openFile(file?: File) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        showFileError();
        return;
    }
    showImage(URL.createObjectURL(file), file.name);
}

document.querySelector('#choose')!.addEventListener('click', () => input.click());
input.addEventListener('change', () => {
    openFile(input.files?.[0]);
    input.value = '';
});
window.addEventListener('paste', (event) => {
    const file = event.clipboardData?.files[0];
    if (file) openFile(file);
});
window.addEventListener('dragover', (event) => {
    event.preventDefault();
    document.body.classList.add('dragging');
});
window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) document.body.classList.remove('dragging');
});
window.addEventListener('drop', (event) => {
    event.preventDefault();
    document.body.classList.remove('dragging');
    openFile(event.dataTransfer?.files[0]);
});
if (navigator.platform.includes('Mac')) document.querySelector('#paste')!.textContent = '⌘ V';
document
    .querySelector('#theme')!
    .addEventListener('click', () => document.body.classList.toggle('dark'));

function modelSnippet() {
    return small.checked
        ? `import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createOcrSelect({ model: small });`
        : 'const runtime = createOcrSelect();';
}

const snippets = [
    () => `import { createOcrSelect } from 'img-text-selection';
import 'img-text-selection/style.css';

${modelSnippet()}
const photo = document.querySelector<HTMLImageElement>('#photo')!;
await photo.decode();
const binding = runtime.attach(photo);
await binding.activate();`,
    () => `// main.ts
import { createApp } from 'vue';
import { createOcrSelect } from 'img-text-selection';
import { createOcrSelectPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

${modelSnippet()}
createApp(App).use(createOcrSelectPlugin({ runtime })).mount('#app');

// ${zh ? '在 App.vue 的 <template> 内使用' : 'Inside <template> in App.vue'}
// <img v-img-text-selection src="/photo.png" alt="${zh ? '示例' : 'Example'}" />`,
];
const code = document.querySelector('pre code')!;
const languages = document.querySelectorAll<HTMLButtonElement>('#languages button');
let snippet = 0;
function renderSnippet() {
    document.querySelector('.install code')!.textContent = small.checked
        ? 'npm install img-text-selection @img-text-selection/model-ppocrv6-small'
        : 'npm install img-text-selection';
    code.textContent = snippets[snippet]!();
}
languages.forEach((button, index) => {
    button.addEventListener('click', () => {
        languages.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        snippet = index;
        renderSnippet();
    });
});
bindModel();
renderLanguage();
showDefaultSample();

document.querySelector('#language')!.addEventListener('click', () => {
    zh = !zh;
    renderLanguage();
    try {
        localStorage.setItem(languageKey, zh ? 'zh' : 'en');
    } catch {
        // 存储不可用时，仅在当前页面保留用户的选择。
    }
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    button.addEventListener('click', async () => {
        const content = document.querySelector(`.${button.dataset.copy} code`)!;
        try {
            await navigator.clipboard.writeText(content.textContent!);
            button.textContent = zh ? '已复制' : 'Copied';
        } catch {
            button.textContent = zh ? '请手动复制' : 'Copy manually';
        }
        setTimeout(() => translateText(button), 1600);
    });
}