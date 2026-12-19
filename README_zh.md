# <img src="./playground/src/mark.svg" width="40" height="40" align="middle" alt="" /> img-text-selection

[![npm version](https://img.shields.io/npm/v/img-text-selection)](https://www.npmjs.com/package/img-text-selection)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![在线体验](https://img.shields.io/badge/Live-Demo-6246ec)](https://img-text-selection.vergil.page/zh/)

[English](./README.md) · **简体中文**

> 像选中普通网页文字一样，直接在图片上拖选和复制文字。

`img-text-selection` 是一个 JavaScript / TypeScript 库，可为现有的 `<img>` 添加可选择的文字层。OCR 在浏览器内运行，无需 OCR 后端，也不会把图片上传给识别服务。可以直接使用原生 JavaScript，也可以接入 Vue 3 或 React。

[在线体验](https://img-text-selection.vergil.page/zh/) · [快速开始](#快速开始) · [API](#api) · [组件接入](./guides/integrations_zh.md) · [常见问题](./guides/faq_zh.md) · [OCR 方案对比](./guides/comparison_zh.md)

## 安装

### npm

```bash
npm install img-text-selection
```

主包依赖 `@img-text-selection/model-ppocrv6-tiny`。模型文件保存在 `node_modules` 中，由构建工具生成静态资源。安装时不会写入项目的 `public` 目录。

### AI 编程助手 Skill（可选）

在应用项目中安装 `img-text-selection` Skill，帮助编程助手选择接入方式、保留图片预览并排查 OCR 问题。

<details>
<summary>查看 Skill 安装命令</summary>

```bash
npx skills add vergil-lai/img-text-selection --skill img-text-selection
```

Skill 只为编程助手提供接入指导。应用仍需按上方命令安装 npm 包。

</details>

## 快速开始

### 原生 JavaScript / TypeScript

在页面中放入 `<img id="document" src="/document.png" alt="文档" />`，再在应用入口绑定图片。点击图片开始识别，拖选文字后即可复制。

```js
import { createImgTextSelection } from 'img-text-selection';
import 'img-text-selection/style.css';

const runtime = createImgTextSelection();
const binding = runtime.attach('#document');
```

需要自动识别时，等图片加载完成后调用 `await binding.activate()`。以下 TypeScript 示例可选，用于观察状态变化。

```ts
import type { ImgTextSelectionState } from 'img-text-selection';

// 订阅状态变化（立即收到当前状态）
const unsubscribe = binding.subscribe((state: ImgTextSelectionState) => {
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
```

组件卸载时调用 `unsubscribe()` 取消订阅。用完实例后调用 `await runtime.dispose()`。

## 特性

- **选中文字和表格。** 原生选区沿文字行对齐，支持倾斜文字。拖选有边框表格中的单元格，复制为 HTML 表格和制表符分隔的文本（TSV）。
- **浏览器本地 OCR。** 在 Web Worker 中运行 ONNX Runtime Web，优先使用 WebGPU，无法使用时回退到 WebAssembly SIMD。
- **模型与缓存。** 默认安装 PP-OCRv6 Tiny，可选 Small，也可以分别指定检测和识别资源。按图片地址和原始尺寸缓存结果，条数和有效期可配置。
- **前端接入。** 提供 TypeScript 类型、Vue 指令与组合式函数、React Hooks。容器事件委托也适用于动态插入的图片。

## 使用场景

在知识库或聊天记录里，用户可以直接从截图复制报错信息。在扫描件查看器中，可以选中一段原文。在 ERP 中，可以从销售单截图框选几行数据，粘贴到电子表格中核对。

## 工作原理

1. 点击绑定的图片时，运行时读取浏览器选中的图片资源，将字节传给模块 Worker。
2. Worker 按需加载模型和字典，检测文字位置，逐行识别，并根据可见网格线划分表格。
3. 主线程根据文字和坐标在原图上叠加 SVG 文字层。用鼠标拖选文字或单元格，按 Ctrl+C 或 ⌘C 复制。

## 手动激活和事件委托

`attach()` 绑定一张原生图片。选择器只取第一个匹配元素，该元素必须是 `img`。`trigger` 优先使用单次绑定的配置，其次使用 runtime 的配置，默认值为 `'click'`。手动模式保留加载和换图处理，点击可留给业务预览。

```ts
const binding = runtime.attach('#document', { trigger: 'manual' });
document.querySelector('#extract')?.addEventListener('click', () => void binding.activate());
document.querySelector('#close')?.addEventListener('click', () => binding.deactivate());
```

`delegate()` 用一个容器监听静态、动态插入或懒加载的图片。它始终通过点击激活，独立于 runtime 的 `trigger`。默认选择器为 `img`，只处理实际点击到的图片，不阻止默认行为或冒泡。

```ts
const gallery = runtime.delegate('#article', {
    selector: 'img:not([data-ocr-ignore])',
    onError: (error, image) => console.error(image.src, error),
});
const off = gallery.subscribe((state, image) => console.log(state.status, image?.src));
```

空闲时 `state.status` 为 `idle`，`activeImage` 和 `activeBinding` 均为 `null`。订阅会立即返回当前状态，调用 `off()` 取消。`gallery.deactivate()` 关闭当前图层，`gallery.dispose()` 解除监听并释放自己创建的绑定。图片移出容器时也会释放委托创建的绑定。若同一 runtime 已有显式绑定，委托会借用它。要让手动图片只响应按钮，请用选择器排除它。

## 框架接入

### Vue 3 指令

Vue 适配层由同一个包的 `./vue` 子路径提供；Vue 3.5+ 是 optional peer dependency，非 Vue 项目不需要安装它。

在应用入口注册插件（同一个 app 内的所有实例共享一个 runtime，app 卸载时自动释放）：

```ts
import { createApp } from 'vue';
import { createImgTextSelectionPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

createApp(App).use(createImgTextSelectionPlugin()).mount('#app');
```

在组件中把指令放在原生 `<img>` 上：

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ImgTextSelectionState } from 'img-text-selection/vue';

const state = ref<ImgTextSelectionState>({ status: 'idle' });
const label = computed(() => {
    if (state.value.status === 'recognizing') return '正在识别…';
    if (state.value.status === 'active') return '可选择文字';
    if (state.value.status === 'error') return '识别失败';
    return '点击图片开始识别';
});

function onStateChange(next: ImgTextSelectionState): void {
    state.value = next;
}
</script>

<template>
    <p aria-live="polite">{{ label }}</p>
    <img v-img-text-selection="{ onStateChange }" src="/document.png" alt="Document" />
</template>
```

普通指令用于原生 `img`，支持 `onStateChange` 和 `onError`。第三方组件或动态列表可在外层 HTML 容器使用 `.delegate`，两个回调的第二个参数都是命中的图片。

```vue
<template>
    <div v-img-text-selection.delegate="{ selector: 'img' }">
        <a-image src="/one.png" :preview="false" />
        <el-image src="/two.png" />
    </div>
</template>
```

### Vue 3 Composables

```vue
<script setup lang="ts">
import { useImgTextSelection, useImgTextSelectionDelegate } from 'img-text-selection/vue';
import 'img-text-selection/style.css';

const { imageRef, state, activate, deactivate } = useImgTextSelection({ trigger: 'manual' });
const { containerRef, activeImage } = useImgTextSelectionDelegate();
</script>

<template>
    <img ref="imageRef" src="/document.png" />
    <button :disabled="state.status === 'recognizing'" @click="activate">提取文字</button>
    <button @click="deactivate">关闭</button>
    <article ref="containerRef"><img src="/one.png" /><img src="/two.png" /></article>
    <p>{{ activeImage?.alt }}</p>
</template>
```

### React 18 / 19

```tsx
'use client';

import {
    ImgTextSelectionProvider,
    useImgTextSelection,
    useImgTextSelectionDelegate,
} from 'img-text-selection/react';
import 'img-text-selection/style.css';

function Gallery() {
    const { ref, state, activate, deactivate } = useImgTextSelection({ trigger: 'manual' });
    const gallery = useImgTextSelectionDelegate({ selector: 'img' });
    return (
        <>
            <img ref={ref} src='/document.png' />
            <button disabled={state.status === 'recognizing'} onClick={activate}>
                提取文字
            </button>
            <button onClick={deactivate}>关闭</button>
            <div ref={gallery.ref}>
                <img src='/one.png' />
                <img src='/two.png' />
            </div>
        </>
    );
}

export default function App() {
    return (
        <ImgTextSelectionProvider options={{ cache: { maxEntries: 50 } }}>
            <Gallery />
        </ImgTextSelectionProvider>
    );
}
```

直接使用 `useImgTextSelection()` 即可恢复点击激活。两个框架的单图接口都返回 `binding`，委托接口都返回 `state`、`activeImage`、`activeBinding` 和 `deactivate`。Vue 中的状态和实例为浅层引用。节点替换或卸载时自动清理。

### 实例共享和 SSR

- 仅安装所用框架。Composable 和 Hook 优先使用传入的 `{ runtime }`，其次使用 Vue 插件或最近的 React Provider。两者都可省略，浏览器首次绑定时才创建默认共享实例，最后一个使用者卸载 30 秒后释放。
- 插件和 Provider 释放自己创建的实例。**所有权变更**：通过 `createImgTextSelectionPlugin({ runtime })` 注入的外部实例现在和 `<ImgTextSelectionProvider runtime={runtime}>` 一样，由调用方负责销毁。Provider 只读取初始 `options`，需要更换配置时更换 `key` 或传入新的实例。
- Nuxt 和 Next.js 可以在服务端导入模块，渲染时状态为 `idle`，挂载后才绑定 DOM。Next.js App Router 中请在客户端组件调用 Hook。自行创建实例时也请等到客户端挂载。
- 第三方组件的预览遮罩可能截获点击，外层预览事件也可能与 OCR 同时触发。可关闭预览（如上面的 Ant Design Vue 示例），或对原生图片使用手动模式。Teleport / Portal 渲染到容器外的图片不在委托范围内。

## 图片组件接入

[查看 Vue、React 和图片优化组件接入指南](./guides/integrations_zh.md)。指南涵盖 Next.js `next/image`、Nuxt `<NuxtImg>`、Material UI `CardMedia`、Vuetify、Element Plus、Naive UI、Ant Design Vue、Arco Design Vue、Reka UI、Ant Design 和两个生态的 shadcn 组件。示例说明何时直接绑定图片，何时使用容器委托，以及怎样保留点击预览。

## 模型选择

两款模型均来自 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)。省略 `model` 时默认使用本地 `PP-OCRv6 Tiny`。`model` 接受模型包的默认导出或模型目录 URL。

| 模型           | npm 包                                                                                                           | 模型大小 |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| PP-OCRv6 Tiny  | [@img-text-selection/model-ppocrv6-tiny](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-tiny)   | 约 6 MB  |
| PP-OCRv6 Small | [@img-text-selection/model-ppocrv6-small](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-small) | 约 31 MB |

### 从 CDN 加载模型

只安装主包即可使用 `JSDELIVR_MODELS.ppocrv6Small` 或 `JSDELIVR_MODELS.ppocrv6Tiny`。下面的示例无需安装 Small 模型包，浏览器首次识别时从 [jsDelivr](https://www.jsdelivr.com/) 加载 PP-OCRv6 Small，ONNX Runtime 仍由应用提供。

```ts
import { createImgTextSelection, JSDELIVR_MODELS } from 'img-text-selection';

const runtime = createImgTextSelection({ model: JSDELIVR_MODELS.ppocrv6Small });
```

也可以使用自定义目录，如 `model: 'https://cdn.example.com/models/ppocrv6-small/'` 或 `model: '/models/small/'`。目录中应包含 `det.onnx`、`rec.onnx` 和 `dictionary.json`。末尾的斜杠可省略。

### 使用本地模型包

要从本地加载 PP-OCRv6 Small，请安装并导入模型包（`1.1.0` 起提供默认导出）。

```bash
npm install @img-text-selection/model-ppocrv6-small
```

```typescript
import { createImgTextSelection } from 'img-text-selection';
import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createImgTextSelection({ model: small });
```

### 混合使用模型包和 URL

OCR 分两步完成。以一张收据为例，先找出每行文字的位置，再读出每行的内容。

- **文字检测 `detection`** 使用 `det.onnx` 定位文字区域，输出每行的边界框。
- **文字识别 `recognition`** 使用 `rec.onnx` 读取裁剪后的文字行，再用同一来源的 `dictionary.json` 将预测结果转换为字符。

两个字段都接受模型包的默认导出或目录 URL。下面用本地 Tiny 检测文字，再用远程 Small 识别。直接导入 Tiny 时，建议将其声明为项目的直接依赖。

```ts
import { createImgTextSelection, JSDELIVR_MODELS } from 'img-text-selection';
import tiny from '@img-text-selection/model-ppocrv6-tiny';

const runtime = createImgTextSelection({
    model: { detection: tiny, recognition: JSDELIVR_MODELS.ppocrv6Small },
});
```

浏览器只请求所选模型的文件。通过 URL 加载 Small 时，构建工具无需打包 Small 的权重，但产物仍可能包含默认的 Tiny 和 WASM。图片始终在浏览器内处理。

## API

### `createImgTextSelection(options?: ImgTextSelectionOptions): ImgTextSelectionRuntime`

所有选项均可省略。每个实例独立管理 Worker 和结果缓存，首次识别时才启动 Worker。

| 参数                | 类型                                                                           | 默认值         | 说明                                                                            |
| ------------------- | ------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------- |
| `trigger`           | `'click' \| 'manual'`                                                          | `'click'`      | 单图的默认激活方式。可用 `attach(target, { trigger })` 覆盖。委托始终响应点击。 |
| `model`             | `OcrModelSource \| { detection: OcrModelSource, recognition: OcrModelSource }` | 本地 Tiny      | 单个来源同时提供两个阶段。分开指定时必须同时提供以下两个字段。                  |
| `model.detection`   | `OcrModelSource`                                                               | 分开配置时必填 | 定位文字区域的检测模型。                                                        |
| `model.recognition` | `OcrModelSource`                                                               | 分开配置时必填 | 将文字区域转换为文本的识别模型及字典。                                          |
| `readImage`         | `(image: HTMLImageElement) => Promise<ArrayBuffer>`                            | `fetch`        | 自定义图片读取方式，适用于跨域代理或鉴权。                                      |
| `cache`             | `{ maxEntries?: number, ttl?: number }`                                        | 见下两项       | 可单独设置任一字段。任一项为 `0` 时关闭结果缓存。                               |
| `cache.maxEntries`  | `number`                                                                       | `100`          | 条数上限，须为非负安全整数。写满后优先清理过期结果，再淘汰最久未使用的结果。    |
| `cache.ttl`         | `number`                                                                       | `3_600_000`    | 从写入开始计算的毫秒数，须为非负有限数。命中不续期，过期后下次读取时重新识别。  |

`OcrModelSource` 为模型包的默认导出或模型目录地址。可用 HTTP(S) URL 或以 `/`、`./`、`../` 开头的路径。相对路径按页面基准地址解析。跨域模型服务器需允许应用通过 CORS 读取文件。ONNX Runtime 随主包提供，切换模型不会改变其加载位置。

下例显式配置默认行为。也可以直接调用 `createImgTextSelection()`。

```ts
import { createImgTextSelection } from 'img-text-selection';
import tiny from '@img-text-selection/model-ppocrv6-tiny';

const runtime = createImgTextSelection({
    trigger: 'click',
    model: tiny,
    cache: { maxEntries: 100, ttl: 3_600_000 },
});
```

### `readImage`

默认通过 `fetch` 读取 `image.currentSrc || image.src`。如果 CDN 允许显示图片，但不允许页面跨域读取，可以保留原图地址，让 OCR 从自己的同源接口获取同一张图片。下例假设后端会校验访问权限，按图片 ID 返回原图文件。

```html
<img id="receipt" src="https://cdn.example.com/42.png" data-image-id="42" alt="" />
```

```ts
import { createImgTextSelection } from 'img-text-selection';

const runtime = createImgTextSelection({
    async readImage(image) {
        const id = image.dataset.imageId;
        if (!id) throw new Error('Missing image ID');
        const response = await fetch(`/api/images/${encodeURIComponent(id)}`);
        if (!response.ok) throw new Error(`Image request failed: ${response.status}`);
        return response.arrayBuffer();
    },
});

runtime.attach('#receipt');
```

缓存命中时不会调用 `readImage`。每次调用请返回新的 `ArrayBuffer`，因为 Worker 会接收缓冲区的所有权。读取失败时直接抛出错误，库不会再请求原图地址。

Vue 可通过 `createImgTextSelectionPlugin({ runtime })` 复用上述实例。React 可将实例传给 `ImgTextSelectionProvider` 的 `runtime`，也可以在 Provider 的 `options` 中配置 `readImage`。

### `ImgTextSelectionRuntime`

| 成员                                                        | 说明                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| `attach(target, options?): ImgTextSelectionBinding`         | 绑定单张原生图片，同一 runtime 同时只激活一张图片               |
| `delegate(container, options?): ImgTextSelectionDelegation` | 传入 HTML 容器或选择器，支持 selector、onStateChange 和 onError |
| `dispose(): Promise<void>`                                  | 释放所有委托和绑定，清空缓存并终止 Worker                       |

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

### `ImgTextSelectionBinding`

从当前文档移除图片或其父容器时，runtime 会在 `MutationObserver` 回调中自动调用 `binding.dispose()`，其他绑定仍可复用缓存。同一轮 DOM 更新中移到其他位置的图片会保留绑定。已释放的图片再次插入时，需要重新调用 `runtime.attach()`。

如需立即解绑，或图片从未插入文档，仍可手动调用 `binding.dispose()`。

| 成员                              | 说明                                             |
| --------------------------------- | ------------------------------------------------ |
| `state: ImgTextSelectionState`    | 当前状态（只读）                                 |
| `activate(): Promise<void>`       | 激活文字层；命中缓存时直接呈现，跳过识别         |
| `deactivate(): void`              | 收起文字层并回到 `idle`                          |
| `subscribe(listener): () => void` | 订阅状态变化并立即收到当前状态，返回取消订阅函数 |
| `dispose(): void`                 | 解绑图片并清理该绑定的全部资源                   |

### `ImgTextSelectionState`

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

[打开在线 Demo](https://img-text-selection.vergil.page/zh/) 即可体验，也可以拖入本地图片或直接粘贴截图。体验页源码位于 [playground](./playground)，示例包括使用虚构数据的销售单和 [PrintBridge](https://github.com/vergil-lai/print-bridge) 截图。

```bash
pnpm install
pnpm build
cd playground   # 最小接入示例可改为 demo/typescript 或 demo/vue
pnpm install
pnpm dev
```

打开终端输出的本地地址，Playground 会自动识别 PrintBridge 截图，切换到「销售单」可体验表格选择。拖选文字或单元格后可用系统快捷键复制。点击「获取文字」或「获取表格」会复制结果并用 `console.log` 输出到浏览器控制台。「预览与复制」可以查看整图、表格或纯文本，并测试粘贴。点击放大按钮进入大图，使用加减按钮缩放，按 Esc 返回。两个最小接入示例仍需点击图片启动 OCR。

英文版位于 `/`，简体中文版位于 `/zh/`。点击顶栏的 **EN** 或 **中文** 切换语言。体验页从 jsDelivr 加载模型和 ONNX Runtime 资源。

## 注意事项

- **构建工具** — 运行时资源通过 `new URL(..., import.meta.url)` 引用，Vite / Webpack 5+ 会在构建时自动拷贝，请确保产物完整保留包内静态资源
- **跨域图片** — 默认读取需要图片服务器允许 CORS，也可用 [`readImage`](#readimage) 从同源接口读取。
- **首次加载** — 首次激活时按需加载模型（PP-OCRv6 Tiny 约 6 MB，PP-OCRv6 Small 约 31 MB）与 ONNX Runtime WASM，后续能否复用取决于 HTTP 缓存策略。

## 常见问题

### 需要搭建 OCR 服务或上传图片吗？

不需要。浏览器读取图片并在本地推理，首次使用仍需加载模型和运行时文件。

### 可以离线使用吗？

可以，前提是离线时仍能访问页面、图片、Worker、模型、字典和运行时文件。应用需要自行准备离线缓存。

### 没有 WebGPU 怎么办？

库会尝试 WebAssembly SIMD。浏览器还需在 Worker 中支持 `createImageBitmap` 和 `OffscreenCanvas`。

### 能把截图中的表格复制到 Excel 吗？

可以框选有清晰边框的单元格并粘贴到 Excel。复制内容包含 HTML 和 TSV，不生成 XLSX 文件。

### 为什么能显示跨域图片，却无法识别？

显示图片和用 `fetch` 读取图片的权限不同。请检查实际图片地址的 CORS 响应头。若无法配置图片服务器，可参考 [`readImage` 示例](#readimage)。

[更多问题，包括语言、模型、许可和组件预览](./guides/faq_zh.md)

## License

[MIT](./LICENSE)