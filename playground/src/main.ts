import { createOcrSelect } from 'img-text-selection';
import 'img-text-selection/style.css';
import settings from './print-bridge.png';
import jobs from './print-jobs.png';
import receipt from '../../demo/typescript/src/sample.png';
import { setupZoom } from './zoom';
import './style.css';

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
        status.textContent = '正在识别… 首次需加载约 29 MiB 资源';
    } else if (state.status === 'active') {
        const seconds = (performance.now() - started) / 1000;
        const time = started ? `${seconds.toFixed(2)} s` : '已缓存';
        const lines = document.querySelectorAll('.ocr-select-text-layer text').length;
        status.textContent = lines
            ? `可拖选复制 · ${lines} 行 · ${time} · ${state.backend.toUpperCase()}`
            : '未发现文字，试试更清晰的图片';
    } else if (state.status === 'error') {
        status.textContent = '识别失败，请在图片中重试';
    } else if (state.status === 'idle') {
        // 运行时会在点击图片外部时收起文字层。体验页需要在操作工具栏后保持可选。
        if (!image.naturalWidth) status.textContent = '正在加载图片…';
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
    status.textContent = '正在加载图片…';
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
    打印记录: jobs,
    票据: receipt,
})) {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => showImage(url, label));
    samples.append(button);
}
reset.addEventListener('click', () => showImage(settings, 'PrintBridge'));
image.addEventListener('error', () => {
    status.textContent = '无法读取图片，请尝试其他图片。';
});
showImage(settings, 'PrintBridge');

function openFile(file?: File) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        error.textContent = '请选择 PNG、JPEG 或 WebP 图片。';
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

// 在 App.vue 的 <template> 内使用
// <img v-img-text-selection src="/photo.png" alt="示例" />`,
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
            button.textContent = '已复制';
        } catch {
            button.textContent = '请手动复制';
        }
        setTimeout(() => {
            button.textContent = label;
        }, 1600);
    });
}