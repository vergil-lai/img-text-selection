# <img src="./playground/src/mark.svg" width="40" height="40" align="middle" alt="" /> img-text-selection

[![npm version](https://img.shields.io/npm/v/img-text-selection)](https://www.npmjs.com/package/img-text-selection)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![在线体验](https://img.shields.io/badge/Live-Demo-6246ec)](https://img-text-selection.pages.dev/)

[English](./README.md) · **简体中文**

> 识别之后，直接选择 —— 让网页图片里的文字可拖选、可复制。

img-text-selection 为页面中的 `<img>` 带来与普通文字一致的阅读体验：点击图片后，OCR 在浏览器本地完成，并生成与原图逐行对齐的文字层，之后就可以像选中普通网页文字一样拖选、双击选词、复制图片里的内容。识别全程在浏览器内运行，图片不会上传到任何服务器，无需自建或调用远程 OCR API。

## 特性

- **完全本地，隐私友好** — 识别在浏览器内的 Web Worker 中执行，图片与识别数据不出本地
- **本地模型** — 主包内置 ONNX Runtime，默认安装独立的 PP-OCRv6 Tiny 模型包，PP-OCRv6 Small 按需获取
- **WebGPU 优先，WASM 自动回退** — 支持时启用 WebGPU 加速，否则回退到 WASM SIMD，主流现代浏览器均可运行
- **原生选择体验** — 文字层逐行对齐原图（含倾斜文本行自动旋转），拖选、复制的行为与普通网页文字一致
- **不阻塞主线程** — 推理流水线在模块 Worker 中运行，页面交互保持流畅
- **结果缓存** — 按图片地址与原始尺寸复用识别结果，可设置缓存条数和有效期
- **TypeScript 原生 / Vue 3 指令** — 提供完整类型定义；Vue 项目通过 `v-img-text-selection` 一行接入

## 工作原理

- **`OcrSelectRuntime`** — 调度中心：管理 OCR Worker、模型会话与识别结果缓存，通过 `attach()` 将任意 `<img>` 纳入管理
- **`OcrSelectBinding`** — 单张图片的生命周期：监听点击、驱动识别、渲染覆盖层并托管选择交互
- **Worker 引擎** — 图片字节经 `postMessage` 零拷贝转入模块 Worker，检测 → 识别流水线在后台执行，主线程只负责渲染文字层

## 安装

```bash
npm install img-text-selection
```

主包依赖 `@img-text-selection/model-ppocrv6-tiny`。模型文件保存在 `node_modules` 中，由构建工具生成静态资源。安装时不会写入项目的 `public` 目录。

## 快速开始

### 原生 TypeScript / JavaScript

```ts
import { createOcrSelect, type OcrSelectState } from 'img-text-selection';
import 'img-text-selection/style.css';

const runtime = createOcrSelect();
const binding = runtime.attach('#document'); // 传 CSS 选择器或 HTMLImageElement 均可

// 订阅状态变化（立即收到当前状态）
const unsubscribe = binding.subscribe((state: OcrSelectState) => {
    switch (state.status) {
        case 'idle':
            console.log('等待用户点击图片');
            break;
        case 'recognizing':
            console.log('正在识别…');
            break;
        case 'active':
            console.log(`文字层就绪 · ${state.backend.toUpperCase()}`); // webgpu | wasm
            break;
        case 'error':
            console.error('识别失败', state.error);
            break;
        case 'disposed':
            console.log('绑定已释放');
            break;
    }
});

// 主动激活文字层；也可以什么都不做，等用户点击图片自动触发
await binding.activate();

// 页面卸载时释放整个 runtime 及其所有绑定
unsubscribe();
await runtime.dispose();
```

### Vue 3 指令

Vue 适配层由同一个包的 `./vue` 子路径提供；Vue 3.5+ 是 optional peer dependency，非 Vue 项目不需要安装它。

在应用入口注册插件（同一个 app 内的所有实例共享一个 runtime，app 卸载时自动释放）：

```ts
import { createApp } from 'vue';
import { createOcrSelectPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

createApp(App).use(createOcrSelectPlugin()).mount('#app');
```

在组件中把指令放在原生 `<img>` 上：

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { OcrSelectState } from 'img-text-selection/vue';

const state = ref<OcrSelectState>({ status: 'idle' });
const label = computed(() => {
    if (state.value.status === 'recognizing') return '正在识别…';
    if (state.value.status === 'active') return '可选择文字';
    if (state.value.status === 'error') return '识别失败';
    return '点击图片开始识别';
});

function onStateChange(next: OcrSelectState): void {
    state.value = next;
}
</script>

<template>
    <p aria-live="polite">{{ label }}</p>
    <img v-img-text-selection="{ onStateChange }" src="/document.png" alt="Document" />
</template>
```

指令值可传入 `onStateChange` 与 `onError` 回调；指令只能用于最终挂载为原生 `<img>` 的元素。如需自定义 runtime，可使用 `createOcrSelectPlugin({ runtime })` 传入已有实例。

## 模型选择

两款模型均来自 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)。省略 `model` 时默认使用 PP-OCRv6 Tiny。要切换模型，请传入模型包的默认导出（从 `1.1.0` 开始提供）。

| 模型           | npm 包                                                                                                           | 模型大小 |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| PP-OCRv6 Tiny  | [@img-text-selection/model-ppocrv6-tiny](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-tiny)   | 约 6 MB  |
| PP-OCRv6 Small | [@img-text-selection/model-ppocrv6-small](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-small) | 约 31 MB |

要使用 PP-OCRv6 Small，在项目中安装可选的模型包。

```bash
npm install @img-text-selection/model-ppocrv6-small
```

```typescript
import { createOcrSelect } from 'img-text-selection';
import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createOcrSelect({ model: small });
```

也可以分别指定检测和识别模型。字典跟随识别模型。如果应用直接导入 Tiny，建议也将它声明为项目的直接依赖。

```typescript
import { createOcrSelect } from 'img-text-selection';
import tiny from '@img-text-selection/model-ppocrv6-tiny';
import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createOcrSelect({
    model: { detection: tiny, recognition: small },
});
```

构建产物会包含默认的 Tiny 和应用导入的其他模型。首次识别时，浏览器只请求所选模型的文件及 ONNX Runtime。默认不会访问 CDN。

## API

### `createOcrSelect(options?: OcrSelectOptions): OcrSelectRuntime`

创建使用内置 Worker OCR 引擎的运行时实例。每个 runtime 独立缓存识别结果，无参调用使用以下默认值。

```typescript
const runtime = createOcrSelect({
    cache: {
        maxEntries: 100,
        ttl: 3_600_000,
    },
});
```

- `maxEntries` 为缓存条数上限，取非负安全整数。写满后优先清理过期结果，仍满时淘汰最久未使用的结果（LRU）。
- `ttl` 为有效期，单位为毫秒，从识别结果写入时算起，命中不会续期。读取过期结果时会将其删除并重新识别，空闲时不启动定时器。
- 两项均可单独设置，任一项设为 `0` 即关闭结果缓存。

#### 直接使用 jsDelivr

显式传入 `JSDELIVR_ASSET_BASE_URL` 后，浏览器通过 [jsDelivr](https://github.com/jsdelivr/jsdelivr#publishing-packages) 从两个独立模型包中按需加载文件，从主包加载 ONNX Runtime。支持 PP-OCRv6 Tiny、PP-OCRv6 Small 及混合配置，无需部署本地模型目录。

```ts
import { createOcrSelect, JSDELIVR_ASSET_BASE_URL } from 'img-text-selection';

const runtime = createOcrSelect({
    assetBaseUrl: JSDELIVR_ASSET_BASE_URL,
});
```

各资源地址分别锁定到对应包的版本。首次识别需要能访问 `cdn.jsdelivr.net`。只有模型、字典、WASM 和配套的 `.mjs` 从 CDN 加载，Worker 脚本仍随应用加载，图片不会发送到 CDN。

`assetBaseUrl` 和 `JSDELIVR_ASSET_BASE_URL` 从 `0.1.2` 开始提供。

#### 自定义 CDN 或静态资源目录

自定义 `assetBaseUrl` 会覆盖全部资源路径。将主包的 `dist/assets/ocr-select/ort/` 部署到资源根目录下的 `ort/`，将各模型包中的 `det.onnx`、`rec.onnx` 和 `dictionary.json` 部署到对应的 `tiny/` 或 `small/`。将 `assetBaseUrl` 指向它们的共同父目录。

```ts
const runtime = createOcrSelect({
    assetBaseUrl: 'https://cdn.example.com/ocr/v1/',
});
```

也可以传入站内路径（如 `/ocr/`）或相对于页面基准地址的路径。末尾的斜杠可省略。Vue 项目可用 `createOcrSelectPlugin({ runtime })` 传入配置好的实例。

- 请使用可信的资源地址。跨域部署时需允许应用来源访问这 5 个文件（CORS），并为 `.mjs` 和 `.wasm` 分别设置 `text/javascript` 和 `application/wasm`。
- 建议使用带版本号的目录并启用长期 HTTP 缓存。升级时同步更新资源与路径，确保 [ONNX Runtime 的脚本和 WASM 来自同一次构建](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html#envwasmwasmpaths)。

### `OcrSelectRuntime`

| 成员                                                           | 说明                                                                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `attach(target: HTMLImageElement \| string): OcrSelectBinding` | 绑定一张图片；目标可传元素或任意 CSS 选择器（匹配首个 `<img>`），可绑定多张，同一时刻仅一张处于激活态 |
| `dispose(): Promise<void>`                                     | 释放所有绑定、清空结果缓存并终止 Worker                                                               |

#### 读取整图、全文和表格

```ts
const content = await runtime.getContent('#document', true); // 读取整图并复制文字和表格
const text = await runtime.getText('#document'); // string
const tables = await runtime.getTables('#document'); // string[][][]
const firstTable = tables[0]; // 第一张表的二维数组
```

这三个方法都接受图片元素或 CSS 选择器，无需绑定或激活图片。读取与激活共享识别任务和缓存。识别失败时 Promise 会拒绝。

第二个参数 `copyToClipboard` 默认为 `false`。传入 `true` 时，复制成功后仍返回原格式的数据。如果浏览器不支持写入表格格式，则复制制表符分隔的纯文本。剪贴板不可用或写入失败时，Promise 会拒绝。

- `getContent()` 按从上到下的顺序返回 `(string | string[][])[]`。标题、说明等表外文字按行返回，每张表是一个二维数组。复制时表内文字只输出一次，行列和空单元格保留。并排的表格按位置依次排列。
- `getText()` 按 OCR 返回的顺序用换行符连接所有文字框，包含表格内的文字。
- `getTables()` 仅返回表格，按 `tables[表序号][行][列]` 访问。空单元格为 `''`，同一格的多个文字框以空格连接。复制时多张表之间留一空行。识别出文字但没有表格时返回 `[]`，不会覆盖剪贴板。

激活后，在表格内单击选中一格，拖动选择矩形区域。按 Ctrl+C 或 ⌘C 复制，粘贴到 Excel 等电子表格中即可保留行列和空格子。剪贴板同时提供 HTML 表格和制表符分隔的纯文本。表格外仍可按字符选择文字。

目前支持至少两行两列、带可见横竖边框的正向规则表格。无框、倾斜或含合并单元格的表格可能漏检或错列。

### `OcrSelectBinding`

从当前文档移除图片或其父容器时，runtime 会在 `MutationObserver` 回调中自动调用 `binding.dispose()`，其他绑定仍可复用缓存。同一轮 DOM 更新中移到其他位置的图片会保留绑定。已释放的图片再次插入时，需要重新调用 `runtime.attach()`。

如需立即解绑，或图片从未插入文档，仍可手动调用 `binding.dispose()`。

| 成员                              | 说明                                             |
| --------------------------------- | ------------------------------------------------ |
| `state: OcrSelectState`           | 当前状态（只读）                                 |
| `activate(): Promise<void>`       | 激活文字层；命中缓存时直接呈现，跳过识别         |
| `deactivate(): void`              | 收起文字层并回到 `idle`                          |
| `subscribe(listener): () => void` | 订阅状态变化并立即收到当前状态，返回取消订阅函数 |
| `dispose(): void`                 | 解绑图片并清理该绑定的全部资源                   |

### `OcrSelectState`

| 状态          | 附加字段                      | 说明                             |
| ------------- | ----------------------------- | -------------------------------- |
| `idle`        | —                             | 初始态，等待用户点击图片         |
| `recognizing` | —                             | Worker 正在执行 OCR              |
| `active`      | `backend: 'webgpu' \| 'wasm'` | 文字层就绪，可拖选、复制         |
| `error`       | `error: unknown`              | 识别失败，覆盖层提供「重试」按钮 |
| `disposed`    | —                             | 绑定已释放                       |

### 交互行为

- 点击已绑定的图片即自动识别并激活文字层；按 `Esc` 或激活其他图片会收起当前文字层
- 识别结果按图片地址与原始尺寸缓存；图片 `src` 变化后自动失效，下次激活重新识别
- 识别失败时在图片上展示错误面板与重试按钮，无需刷新页面

## 运行 Demo

[打开在线 Demo](https://img-text-selection.pages.dev/) 即可体验，也可以拖入本地图片或直接粘贴截图。体验页源码位于 [playground](./playground)，示例包括使用虚构数据的销售单和 [PrintBridge](https://github.com/vergil-lai/print-bridge) 截图。

```bash
pnpm install
pnpm build
cd playground   # 最小接入示例可改为 demo/typescript 或 demo/vue
pnpm install
pnpm dev
```

打开终端输出的本地地址，Playground 会自动识别销售单。拖选文字或单元格后可用系统快捷键复制。点击「获取文字」或「获取表格」会复制结果并用 `console.log` 输出到浏览器控制台。「预览与复制」可以查看整图、表格或纯文本，并测试粘贴。点击放大按钮进入大图，使用加减按钮缩放，按 Esc 返回。两个最小接入示例仍需点击图片启动 OCR。

浏览器首选语言为中文时，体验页默认显示简体中文，其他语言默认显示英文。点击顶栏的 **EN** 或 **中文** 可切换语言，当前浏览器会记住你的选择。

## 注意事项

- **构建工具** — 运行时资源通过 `new URL(..., import.meta.url)` 引用，Vite / Webpack 5+ 会在构建时自动拷贝，请确保产物完整保留包内静态资源
- **跨域图片** — 识别前会 `fetch` 图片原始字节，跨域图片需返回正确的 CORS 响应头（或使用同源图片）
- **首次加载** — 首次激活时按需加载模型（PP-OCRv6 Tiny 约 6 MB，PP-OCRv6 Small 约 31 MB）与 ONNX Runtime WASM（约 23 MB），后续能否复用取决于 HTTP 缓存策略。可用 `assetBaseUrl` 指定 CDN，文件大小不变

## License

[MIT](./LICENSE)