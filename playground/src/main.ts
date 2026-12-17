import { createOcrSelect } from 'img-text-selection';
import 'img-text-selection/style.css';
import settings from './print-bridge.png';
import jobs from './print-jobs.png';
import receipt from '../../demo/typescript/src/sample.png';
import { setupZoom } from './zoom';
import './style.css';

const zh = /^zh(?:-|$)/i.test(navigator.language);
if (zh) {
    document.documentElement.lang = 'zh-CN';
    for (const element of document.querySelectorAll<HTMLElement>('[data-zh]')) {
        const text = element.dataset.zh!;
        if (element instanceof HTMLMetaElement) element.content = text;
        else element.textContent = text;
    }
    for (const element of document.querySelectorAll<HTMLElement>('[data-zh-label]')) {
        const label = element.dataset.zhLabel!;
        if (element.hasAttribute('aria-label')) element.setAttribute('aria-label', label);
        if (element.title) element.title = label;
    }
    document.querySelector<HTMLAnchorElement>('#api')!.href =
        'https://github.com/vergil-lai/img-text-selection/blob/main/README_zh.md#api';
}

const loading = zh ? '正在加载图片…' : 'Loading image…';
const image = document.querySelector<HTMLImageElement>('#document')!;
const input = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector('#status')!;
const error = document.querySelector('#error')!;
const layer = document.querySelector<HTMLButtonElement>('#layer')!;
const reset = document.querySelector<HTMLButtonElement>('#reset')!;
const source = document.querySelector<HTMLAnchorElement>('#source')!;
const samples = document.querySelector('#samples')!;
const runtime = createOcrSelect({ cache: { maxEntries: 6 } });
const binding = runtime.attach(image);
const closeZoom = setupZoom(image);
let started = 0;

binding.subscribe((state) => {
    status.setAttribute('data-state', state.status);
    if (state.status === 'recognizing') {
        started = performance.now();
        status.textContent = zh
            ? '正在识别… 首次需加载约 29 MiB 资源'
            : 'Recognizing text… About 29 MiB on first use';
        // 核心库自带的浮层使用中文，英文体验页只替换显示文案。
        const overlay = document.querySelector('.ocr-select-status');
        if (!zh && overlay) overlay.textContent = 'Recognizing text…';
    } else if (state.status === 'active') {
        const seconds = (performance.now() - started) / 1000;
        const time = started ? `${seconds.toFixed(2)} s` : zh ? '已缓存' : 'Cached';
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
        if (!zh && retry) {
            retry.textContent = 'Retry';
            retry.parentElement?.replaceChildren('Recognition failed', retry);
        }
    } else if (state.status === 'idle') {
        // 运行时会在点击图片外部时收起文字层。体验页需要在操作工具栏后保持可选。
        if (!image.naturalWidth) status.textContent = loading;
        requestAnimationFrame(activate);
    }
    if (state.status !== 'recognizing') started = 0;
});

function activate() {
    if (image.complete && image.naturalWidth && binding.state.status === 'idle')
        void binding.activate();
}

image.addEventListener('load', activate);
layer.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('highlight');
    layer.setAttribute('aria-pressed', String(enabled));
});

function showImage(url: string, label: string) {
    closeZoom();
    binding.deactivate();
    status.textContent = loading;
    if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
    error.textContent = '';
    image.alt = label;
    image.src = url;
    source.hidden = url !== settings && url !== jobs;
    reset.hidden = !url.startsWith('blob:');
    for (const button of samples.children) {
        button.setAttribute('aria-pressed', String(button.textContent === label && reset.hidden));
    }
}

for (const [label, url] of Object.entries({
    PrintBridge: settings,
    [zh ? '打印记录' : 'Print jobs']: jobs,
    [zh ? '票据' : 'Receipt']: receipt,
})) {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => showImage(url, label));
    samples.append(button);
}
reset.addEventListener('click', () => showImage(settings, 'PrintBridge'));
image.addEventListener('error', () => {
    status.textContent = zh
        ? '无法读取图片，请尝试其他图片。'
        : 'Could not open this image. Try another one.';
});
showImage(settings, 'PrintBridge');

function openFile(file?: File) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        error.textContent = zh
            ? '请选择 PNG、JPEG 或 WebP 图片。'
            : 'Choose a PNG, JPEG, or WebP image.';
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

const snippets = [
    `import { createOcrSelect } from 'img-text-selection';
import 'img-text-selection/style.css';

const runtime = createOcrSelect();
const photo = document.querySelector<HTMLImageElement>('#photo')!;
await photo.decode();
const binding = runtime.attach(photo);
await binding.activate();`,
    `// main.ts
import { createApp } from 'vue';
import { createOcrSelectPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

createApp(App).use(createOcrSelectPlugin()).mount('#app');

// ${zh ? '在 App.vue 的 <template> 内使用' : 'Inside <template> in App.vue'}
// <img v-img-text-selection src="/photo.png" alt="${zh ? '示例' : 'Example'}" />`,
];
const code = document.querySelector('pre code')!;
const languages = document.querySelectorAll<HTMLButtonElement>('#languages button');
languages.forEach((button, index) => {
    button.addEventListener('click', () => {
        languages.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        code.textContent = snippets[index]!;
    });
});
languages[0]!.click();
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    const label = button.textContent;
    button.addEventListener('click', async () => {
        const content = document.querySelector(`.${button.dataset.copy} code`)!;
        try {
            await navigator.clipboard.writeText(content.textContent!);
            button.textContent = zh ? '已复制' : 'Copied';
        } catch {
            button.textContent = zh ? '请手动复制' : 'Copy manually';
        }
        setTimeout(() => {
            button.textContent = label;
        }, 1600);
    });
}