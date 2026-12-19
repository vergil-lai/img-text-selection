# <img src="./playground/src/mark.svg" width="40" height="40" align="middle" alt="" /> img-text-selection

[![npm version](https://img.shields.io/npm/v/img-text-selection)](https://www.npmjs.com/package/img-text-selection)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Live demo](https://img.shields.io/badge/Live-Demo-6246ec)](https://img-text-selection.vergil.page/)

**English** · [简体中文](./README_zh.md)

> Select and copy text directly from images on the web.

`img-text-selection` is a JavaScript and TypeScript library that adds a selectable text layer to an existing `<img>`. Drag to select and copy text as you would on an HTML page. OCR runs in the browser without an OCR backend or image uploads to a recognition service. Use it with vanilla JavaScript, Vue 3 or React.

[Live demo](https://img-text-selection.vergil.page/) · [Quick start](#quick-start) · [API](#api) · [UI examples](./guides/integrations.md) · [FAQ](./guides/faq.md) · [OCR comparison](./guides/comparison.md)

## Installation

### npm

```bash
npm install img-text-selection
```

The main package depends on `@img-text-selection/model-ppocrv6-tiny`. Your bundler emits the model assets from `node_modules`. Installation leaves your project’s `public` directory untouched.

### AI Coding Agent Skill (Optional)

Install the `img-text-selection` skill in your app to help your agent choose an integration, preserve image previews and troubleshoot OCR.

<details>
<summary>Show the skill installation command</summary>

```bash
npx skills add vergil-lai/img-text-selection --skill img-text-selection
```

The skill provides instructions for your agent. Install the npm package separately as shown above.

</details>

## Quick start

### Vanilla JavaScript or TypeScript

Add `<img id="document" src="/document.png" alt="Document" />` to your page, then bind it in your app entry point. Click the image to run OCR and drag to select text to copy.

```js
import { createImgTextSelection } from 'img-text-selection';
import 'img-text-selection/style.css';

const runtime = createImgTextSelection();
const binding = runtime.attach('#document');
```

For automatic recognition, call `await binding.activate()` once the image has loaded. Optionally, track state changes in TypeScript.

```ts
import type { ImgTextSelectionState } from 'img-text-selection';

// The listener receives the current state immediately, then each subsequent change.
const unsubscribe = binding.subscribe((state: ImgTextSelectionState) => {
    switch (state.status) {
        case 'idle':
            console.log('Waiting for an image click');
            break;
        case 'recognizing':
            console.log('Recognizing text…');
            break;
        case 'active':
            console.log(`Text layer ready · ${state.backend.toUpperCase()}`); // webgpu | wasm
            break;
        case 'error':
            console.error('Text recognition failed', state.error);
            break;
        case 'disposed':
            console.log('Binding disposed');
            break;
    }
});
```

Call `unsubscribe()` on unmount and `await runtime.dispose()` when you are done with the runtime.

## Features

- **Text and table selection.** Native selections follow each line, including tilted text. Drag across cells in a bordered grid to copy an HTML table and tab-separated text (TSV).
- **In-browser OCR.** ONNX Runtime Web runs in a Web Worker with WebGPU acceleration and a WebAssembly SIMD fallback.
- **Models and caching.** Use the default PP-OCRv6 Tiny package, opt into Small, or configure detection and recognition assets separately. Cache results by image URL and intrinsic dimensions with configurable capacity and lifetime.
- **Frontend integration.** Use TypeScript declarations, Vue directives and composables, or React hooks. Event delegation covers dynamically inserted images.

## Use cases

Copy an error message from a screenshot in a knowledge base or chat, quote a paragraph from a scanned page in a document viewer, or select rows from a sales slip in an ERP system and paste them into a spreadsheet for review.

## How it works

1. When you click a bound image, the runtime reads the image using `fetch` or your `readImage` callback and transfers the bytes to a module worker.
2. The worker loads models and a dictionary on demand, detects text regions, recognizes each line and looks for visible grid lines to identify cells.
3. The main thread positions an SVG text layer over the image using the recognized text and coordinates. Drag to select text or cells and press Ctrl+C or ⌘C to copy.

## Manual activation and event delegation

`attach()` binds one native image. A selector uses only the first match, which must be an `img`. The binding's `trigger` overrides the runtime setting, which defaults to `'click'`. Manual mode keeps load and source-change handling and leaves clicks available for previews.

```ts
const binding = runtime.attach('#document', { trigger: 'manual' });
document.querySelector('#extract')?.addEventListener('click', () => void binding.activate());
document.querySelector('#close')?.addEventListener('click', () => binding.deactivate());
```

Use `delegate()` for static, dynamically inserted or lazy-loaded images in a container. It always activates on click, independently of the runtime's `trigger`. The selector defaults to `img`. Only direct image hits count. Events keep their default behavior and bubble normally.

```ts
const gallery = runtime.delegate('#article', {
    selector: 'img:not([data-ocr-ignore])',
    onError: (error, image) => console.error(image.src, error),
});
const off = gallery.subscribe((state, image) => console.log(state.status, image?.src));
```

While idle, `state.status` is `idle` and both `activeImage` and `activeBinding` are `null`. Subscribers receive the current state immediately. Call `off()` to unsubscribe, `gallery.deactivate()` to close the layer and `gallery.dispose()` to remove the listener and release owned bindings. Delegated bindings are also released when images leave the container. A delegation borrows existing explicit bindings in the same runtime. Exclude manual images from the selector for button-only activation.

## Framework integration

### Vue 3 directive

Import the Vue adapter from `img-text-selection/vue`. Vue 3.5+ is an optional peer dependency. Only Vue projects need to install it.

Register the plugin in your app entry point. All directives in the app share one runtime, which the plugin disposes of when the app unmounts.

```ts
import { createApp } from 'vue';
import { createImgTextSelectionPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

createApp(App).use(createImgTextSelectionPlugin()).mount('#app');
```

Apply the directive to a native `<img>` in your component.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ImgTextSelectionState } from 'img-text-selection/vue';

const state = ref<ImgTextSelectionState>({ status: 'idle' });
const label = computed(() => {
    if (state.value.status === 'recognizing') return 'Recognizing text…';
    if (state.value.status === 'active') return 'Ready to select text';
    if (state.value.status === 'error') return 'Text recognition failed';
    return 'Click the image to recognize text';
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

The plain directive targets a native `img` and accepts `onStateChange` and `onError`. For third-party components or dynamic lists, put `.delegate` on an HTML wrapper. Both callbacks receive the image as their second argument.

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
    <button :disabled="state.status === 'recognizing'" @click="activate">Extract text</button>
    <button @click="deactivate">Close</button>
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
                Extract text
            </button>
            <button onClick={deactivate}>Close</button>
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

Call `useImgTextSelection()` without options for click activation. Both frameworks expose `binding` for a single image and `state`, `activeImage`, `activeBinding` and `deactivate` for a delegation. Vue exposes state and instances as shallow refs. Both adapters clean up when nodes change or unmount.

### Sharing runtimes and SSR

- Install only the framework you use. Composables and hooks prefer an explicit `{ runtime }`, then the Vue plugin or nearest React provider. Both wrappers are optional. The browser creates a shared fallback on first binding and releases it 30 seconds after the last user unmounts.
- The plugin and provider dispose of runtimes they create. **Ownership change.** Callers now retain responsibility for disposing of an external runtime passed to `createImgTextSelectionPlugin({ runtime })`, just as with `<ImgTextSelectionProvider runtime={runtime}>`. The provider reads initial `options` only. Change its `key` or pass a new runtime to reconfigure it.
- Nuxt and Next.js can import the modules during SSR. State starts at `idle` and DOM binding happens after mount. Call hooks in a client component with Next.js App Router. Create any custom runtime on the client after mount.
- A third-party preview mask can intercept clicks, and a wrapper's preview handler can run alongside OCR. Disable previews as in the Ant Design Vue example above, or use manual activation on a native image. Images rendered outside the container through Teleport or a portal are outside its scope.

## Image component integrations

[See the Vue, React and optimized image guide](./guides/integrations.md) for Next.js `next/image`, Nuxt `<NuxtImg>`, Material UI `CardMedia`, Vuetify, Element Plus, Naive UI, Ant Design Vue, Arco Design Vue, Reka UI, Ant Design and both shadcn variants. Learn when to bind an image directly, when to delegate to a wrapper and how to keep click-to-preview.

## Model selection

Both models come from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR). Omit `model` to use local PP-OCRv6 Tiny. `model` accepts a model package’s default export or a model directory URL.

| Model          | npm package                                                                                                      | Model size |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | ---------- |
| PP-OCRv6 Tiny  | [@img-text-selection/model-ppocrv6-tiny](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-tiny)   | ~6 MB      |
| PP-OCRv6 Small | [@img-text-selection/model-ppocrv6-small](https://www.npmjs.com/package/@img-text-selection/model-ppocrv6-small) | ~31 MB     |

### Load a model from a CDN

The main package exports `JSDELIVR_MODELS.ppocrv6Small` and `JSDELIVR_MODELS.ppocrv6Tiny`. This example loads Small from jsDelivr on first use without installing the Small package. Your app still serves ONNX Runtime.

```ts
import { createImgTextSelection, JSDELIVR_MODELS } from 'img-text-selection';

const runtime = createImgTextSelection({ model: JSDELIVR_MODELS.ppocrv6Small });
```

You can also pass a directory such as `model: 'https://cdn.example.com/models/ppocrv6-small/'` or `model: '/models/small/'`. Serve `det.onnx`, `rec.onnx` and `dictionary.json` in that directory. The trailing slash is optional.

### Use a local model package

To serve PP-OCRv6 Small locally, install and import the model package. The default export is available from version `1.1.0`.

```bash
npm install @img-text-selection/model-ppocrv6-small
```

```typescript
import { createImgTextSelection } from 'img-text-selection';
import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createImgTextSelection({ model: small });
```

### Combine model packages and URLs

OCR runs in two stages. On a receipt, the first stage finds each line and the second reads what it says.

- **Text detection (`detection`)** uses `det.onnx` to locate text and produce bounding boxes for the lines.
- **Text recognition (`recognition`)** reads the cropped lines with `rec.onnx` and decodes the predictions into characters using `dictionary.json` from the same source.

Each field accepts a model package’s default export or a directory URL. This example detects text with local Tiny and reads it with remote Small. Declare Tiny as a direct dependency if you import it in your app.

```ts
import { createImgTextSelection, JSDELIVR_MODELS } from 'img-text-selection';
import tiny from '@img-text-selection/model-ppocrv6-tiny';

const runtime = createImgTextSelection({
    model: { detection: tiny, recognition: JSDELIVR_MODELS.ppocrv6Small },
});
```

The browser requests only the selected model files. Loading Small by URL keeps its weights out of the build, though the build may still include Tiny and WASM. Images stay in the browser.

## API

### `createImgTextSelection(options?: ImgTextSelectionOptions): ImgTextSelectionRuntime`

All options are optional. Each runtime owns its worker and result cache. The worker starts on the first recognition request.

| Option              | Type                                                                           | Default             | Description                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `trigger`           | `'click' \| 'manual'`                                                          | `'click'`           | Default activation for one image. Override it with `attach(target, { trigger })`. Delegation always responds to clicks.               |
| `model`             | `OcrModelSource \| { detection: OcrModelSource, recognition: OcrModelSource }` | Local Tiny          | One source supplies both stages. To mix sources, provide both fields below.                                                           |
| `model.detection`   | `OcrModelSource`                                                               | Required when split | Model that locates text regions.                                                                                                      |
| `model.recognition` | `OcrModelSource`                                                               | Required when split | Model and dictionary that convert regions into text.                                                                                  |
| `readImage`         | `(image: HTMLImageElement) => Promise<ArrayBuffer>`                            | `fetch`             | Supply image bytes through a proxy or an authenticated request.                                                                       |
| `cache`             | `{ maxEntries?: number, ttl?: number }`                                        | See below           | Set either field independently. Setting either to `0` disables result caching.                                                        |
| `cache.maxEntries`  | `number`                                                                       | `100`               | Nonnegative safe integer. At capacity the runtime discards expired entries first, then the least recently used entry.                 |
| `cache.ttl`         | `number`                                                                       | `3_600_000`         | Nonnegative finite lifetime in milliseconds from insertion. Hits do not extend it. The next read after expiry runs recognition again. |

`OcrModelSource` is a model package’s default export or a model directory. Use an HTTP(S) URL or a path starting with `/`, `./` or `../`. Relative paths resolve against the page’s base URL. Cross-origin model hosts must allow reads via CORS. ONNX Runtime ships with the main package and keeps the same location when you switch models.

The following configuration is equivalent to calling `createImgTextSelection()`.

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

By default, the runtime fetches `image.currentSrc || image.src`. If a CDN allows display but blocks cross-origin reads, keep the original image URL and load the same file for OCR through a same-origin endpoint. This example assumes your server checks access and returns the original image file by ID.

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

Cache hits skip `readImage`. Return a fresh `ArrayBuffer` on each call because ownership transfers to the worker. Throw an error if the read fails. The library propagates the error without retrying the original URL.

In Vue, pass the runtime to `createImgTextSelectionPlugin({ runtime })`. In React, pass it to the `runtime` prop of `ImgTextSelectionProvider` or set `readImage` in the provider’s `options`.

### `ImgTextSelectionRuntime`

| Member                                                      | Description                                                                              |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `attach(target, options?): ImgTextSelectionBinding`         | Bind one native image. Only one image per runtime can be active.                         |
| `delegate(container, options?): ImgTextSelectionDelegation` | Pass an HTML container or selector. Options include selector, onStateChange and onError. |
| `dispose(): Promise<void>`                                  | Release all delegations and bindings, clear the cache and terminate the worker.          |

#### Read the whole image, plain text or tables

```ts
const content = await runtime.getContent('#document', true); // Read and copy text and tables together
const text = await runtime.getText('#document'); // string
const tables = await runtime.getTables('#document'); // string[][][]
const firstTable = tables[0]; // A two-dimensional array for the first table
```

All three methods accept an image element or a CSS selector. They share in-flight recognition and cached results with activation, without requiring a binding or showing an overlay. Recognition errors reject the promise.

The optional second argument `copyToClipboard` defaults to `false`. Pass `true` to copy the result while keeping the same return type. Browsers without rich clipboard support receive tab-separated plain text. If the clipboard is unavailable or a write fails, the promise rejects.

- `getContent()` returns `(string | string[][])[]` in top-to-bottom order. Each item is a line of text outside the tables or a complete table. Copying preserves rows, columns and empty cells without repeating cell text. Side-by-side tables appear in sequence.
- `getText()` joins all OCR text boxes with newlines in recognition order, including text inside tables.
- `getTables()` returns only tables as `tables[tableIndex][row][column]`. Empty cells contain `''`. Text boxes in the same cell are joined with spaces. Copied tables are separated by a blank row. If text is found but no table is detected, the result is `[]` and the clipboard stays unchanged.

Once activated, click a cell or drag across a rectangle of cells. Press Ctrl+C or ⌘C to copy an HTML table and tab-separated plain text. Paste into a spreadsheet to keep rows, columns and empty cells. Outside tables, drag to select individual characters as usual.

Detection targets upright grids with visible borders, at least two rows and two columns. Borderless, skewed or merged cells may cause missed tables or incorrect columns.

### `ImgTextSelectionBinding`

When you remove an image or its parent from the document, the runtime calls `binding.dispose()` in a `MutationObserver` callback. Other bindings can still use cached results. Moving an image within the same DOM update preserves its binding. If you reinsert an image after disposal, call `runtime.attach()` again.

Call `binding.dispose()` explicitly to unbind immediately or to release an image that was never inserted into the document.

| Member                            | Description                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `state: ImgTextSelectionState`    | Current state (read-only).                                                                         |
| `activate(): Promise<void>`       | Show the text layer. A cache hit skips recognition.                                                |
| `deactivate(): void`              | Hide the text layer and return to `idle`.                                                          |
| `subscribe(listener): () => void` | Receive the current state immediately and all subsequent changes. Returns an unsubscribe function. |
| `dispose(): void`                 | Unbind the image and release resources owned by the binding.                                       |

### `ImgTextSelectionState`

| State         | Additional fields             | Description                                            |
| ------------- | ----------------------------- | ------------------------------------------------------ |
| `idle`        | —                             | Waiting for a click or a call to `activate()`.         |
| `recognizing` | —                             | The worker is running OCR.                             |
| `active`      | `backend: 'webgpu' \| 'wasm'` | The text layer is ready for selection and copying.     |
| `error`       | `error: unknown`              | Recognition failed. The overlay offers a retry button. |
| `disposed`    | —                             | The binding has released its resources.                |

### Interaction

- Click a bound image to recognize text and display the text layer. Press `Esc` or activate another image to dismiss it.
- The cache key combines the image URL and intrinsic dimensions. Changing `src` invalidates the current result. The next activation looks up the new image and runs OCR on a cache miss.
- If recognition fails, retry from the overlay without reloading the page.

## Run the demo

[Open the live demo](https://img-text-selection.vergil.page/) to try the [PrintBridge](https://github.com/vergil-lai/print-bridge) screenshots, drop in an image, or paste a screenshot. The source is in [playground](./playground).

```bash
pnpm install
pnpm build
cd playground   # For a minimal example, use demo/typescript or demo/vue instead.
pnpm install
pnpm dev
```

Open the local URL printed in the terminal. The playground automatically recognizes a PrintBridge screenshot. Select **Sales slip** to try a table with fictional data. Drag to select text or cells and copy with your usual keyboard shortcut. **Get text** and **Get tables** copy the results and log them to the browser console. Open **Preview & copy** to inspect the whole image, tables or plain text and test pasting. Use the expand button to enlarge the image, the plus and minus buttons to zoom, and `Esc` to return. Both minimal examples start OCR on click.

Use **EN** or **中文** in the header to switch between English (`/`) and Simplified Chinese (`/zh/`). The playground loads model and ONNX Runtime assets from jsDelivr.

## Integration notes

- **Bundlers.** The runtime references assets with `new URL(..., import.meta.url)`. Vite and Webpack 5+ copy these files during the build. Check that your deployment includes all of them.
- **Cross-origin images.** The default reader requires CORS permission. You can also use [`readImage`](#readimage) to load bytes from a same-origin endpoint.
- **First load.** The first activation loads the selected models (about 6 MB for PP-OCRv6 Tiny or 31 MB for PP-OCRv6 Small) and ONNX Runtime WASM. HTTP caching determines whether later visits reuse them.

## FAQ

### Do I need an OCR server or image uploads?

No. The browser reads the image and runs inference locally. It still needs to load models and runtime files on first use.

### Can it work offline?

Yes, if the page, image, worker, models, dictionary and runtime files remain available offline. Your app needs to arrange offline caching.

### What if WebGPU is unavailable?

The library tries WebAssembly SIMD. The browser also needs `createImageBitmap` and `OffscreenCanvas` in a worker.

### Can I copy a table from a screenshot into Excel?

Yes. Select cells in a clearly bordered grid and paste into Excel. Copying provides HTML and TSV without creating an XLSX file.

### Why does a cross-origin image display but fail OCR?

Displaying an image and reading its bytes with `fetch` require different permissions. Check the CORS response headers for the actual image URL. If you cannot configure the image server, see the [`readImage` example](#readimage).

[More questions about languages, models, licensing and previews](./guides/faq.md)

## License

[MIT](./LICENSE)