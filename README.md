# <img src="./playground/src/mark.svg" width="40" height="40" align="middle" alt="" /> img-text-selection

[![npm version](https://img.shields.io/npm/v/img-text-selection)](https://www.npmjs.com/package/img-text-selection)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Live demo](https://img.shields.io/badge/Live-Demo-6246ec)](https://img-text-selection.pages.dev/)

**English** · [简体中文](./README_zh.md)

> Select and copy text directly from images on the web.

`img-text-selection` adds a selectable text layer to an `<img>` element. Click an image to run OCR in your browser, then drag to select text, double-click a word, or copy a passage as you would on a web page. The library processes images locally without uploading them or calling an external OCR service.

## Features

- **Local processing.** Images and recognition results stay in the browser.
- **Local OCR assets.** The main package includes ONNX Runtime and installs the separate PP-OCRv6 Tiny package by default. Small is optional.
- **Hardware acceleration.** The runtime uses WebGPU when available and falls back to WebAssembly (WASM) SIMD.
- **Native text selection.** Each line follows the position and angle of the text in the image, including tilted lines.
- **Background recognition.** A Web Worker runs inference so the page stays responsive.
- **Configurable caching.** Reuse results by image URL and intrinsic dimensions. Set the maximum number of entries and their lifetime.
- **TypeScript and Vue 3 support.** The package ships with type definitions and a `v-img-text-selection` directive.

## How it works

- **`OcrSelectRuntime`** manages the OCR worker, model sessions, and result cache. Call `attach()` to bind an image.
- **`OcrSelectBinding`** handles clicks, starts recognition, renders the text layer, and manages selection for one image.
- **The worker** receives the image bytes through a zero-copy `postMessage` transfer. It detects and recognizes text in the background while the main thread renders the text layer.

## Installation

```bash
npm install img-text-selection
```

The main package depends on `img-text-selection-model-tiny`. Its install script copies `det.onnx`, `rec.onnx` and `dictionary.json` to your project's `public/img-text-selection/tiny/`, preserving existing files. Serve `public/img-text-selection/` at `/img-text-selection/`.

If your package manager blocks install scripts, your build reuses cached dependencies, or you want to refresh existing files, run this command at the app root. It copies files from the installed Tiny package without contacting a model host.

```bash
npx img-text-selection download tiny
```

Omitting the model name also selects Tiny. If you use pnpm and prefer to skip the install script, set `allowBuilds.img-text-selection` to `false` in your project's `pnpm-workspace.yaml` and run the command manually.

## Quick start

### Vanilla TypeScript or JavaScript

```ts
import { createOcrSelect, type OcrSelectState } from 'img-text-selection';
import 'img-text-selection/style.css';

const runtime = createOcrSelect();
const binding = runtime.attach('#document'); // Accepts a CSS selector or an HTMLImageElement.

// The listener receives the current state immediately, then each subsequent change.
const unsubscribe = binding.subscribe((state: OcrSelectState) => {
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

// Optional. Omit this call to wait for the user to click the image.
await binding.activate();

// Run these cleanup calls when the page or component unmounts.
unsubscribe();
await runtime.dispose();
```

### Vue 3 directive

Import the Vue adapter from `img-text-selection/vue`. Vue 3.5+ is an optional peer dependency. Only Vue projects need to install it.

Register the plugin in your app entry point. All directives in the app share one runtime, which the plugin disposes of when the app unmounts.

```ts
import { createApp } from 'vue';
import { createOcrSelectPlugin } from 'img-text-selection/vue';
import 'img-text-selection/style.css';
import App from './App.vue';

createApp(App).use(createOcrSelectPlugin()).mount('#app');
```

Apply the directive to a native `<img>` in your component.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { OcrSelectState } from 'img-text-selection/vue';

const state = ref<OcrSelectState>({ status: 'idle' });
const label = computed(() => {
    if (state.value.status === 'recognizing') return 'Recognizing text…';
    if (state.value.status === 'active') return 'Ready to select text';
    if (state.value.status === 'error') return 'Text recognition failed';
    return 'Click the image to recognize text';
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

The directive accepts `onStateChange` and `onError` callbacks. Its target must render as a native `<img>`. To reuse an existing runtime, pass it to `createOcrSelectPlugin({ runtime })`.

## API

### `createOcrSelect(options?: OcrSelectOptions): OcrSelectRuntime`

Creates a runtime with the built-in OCR worker. Each runtime has its own result cache. The following example shows the defaults.

```typescript
const runtime = createOcrSelect({
    model: 'tiny',
    cache: {
        maxEntries: 100,
        ttl: 3_600_000,
    },
});
```

- `maxEntries` sets the maximum entry count and must be a nonnegative safe integer. When the cache fills up, the runtime removes expired entries first, then evicts the least recently used entry if necessary.
- `ttl` sets the lifetime in milliseconds from the time the result enters the cache. Cache hits do not extend it. Reading an expired entry removes it and triggers recognition again. No timer runs while the cache is idle.
- You can set either option independently. Set either to `0` to disable result caching.

#### Choose Tiny or Small

Omit `model` or set it to `'tiny'` to use PP-OCRv6 Tiny for both stages. To use Small, run this command from your app root before building or deploying.

```bash
npx img-text-selection download small
```

The command downloads pinned versions of the detection model, recognition model and dictionary from PaddlePaddle on Hugging Face into `public/img-text-selection/small/` (about 31 MB). It leaves `tiny/` untouched. If you already installed `img-text-selection-model-small`, you can also copy its three model files into this directory.

```typescript
const small = createOcrSelect({ model: 'small' });
const mixed = createOcrSelect({
    model: { detection: 'tiny', recognition: 'small' },
});
```

Each stage accepts `'tiny'` or `'small'`. The dictionary follows the recognition model. By default, the browser reads models from `/img-text-selection/` and uses the bundled ONNX Runtime. Missing files do not trigger a CDN fallback.

#### Load assets from jsDelivr

Pass `JSDELIVR_ASSET_BASE_URL` to load the selected files from the independent model packages and ONNX Runtime from the main package via [jsDelivr](https://github.com/jsdelivr/jsdelivr#publishing-packages). Tiny, Small and mixed configurations work without deploying local models.

```ts
import { createOcrSelect, JSDELIVR_ASSET_BASE_URL } from 'img-text-selection';

const runtime = createOcrSelect({
    assetBaseUrl: JSDELIVR_ASSET_BASE_URL,
});
```

Each URL pins the corresponding package version. The first recognition requires access to `cdn.jsdelivr.net`. The CDN serves only the models, dictionary, WASM binary, and matching `.mjs` module. Your app still serves the worker script, and the library never sends images to the CDN.

`assetBaseUrl` and `JSDELIVR_ASSET_BASE_URL` are available from version `0.1.2`.

#### Use a custom CDN or static directory

A custom `assetBaseUrl` overrides the root for all assets. Copy `node_modules/img-text-selection/dist/assets/ocr-select/ort/` into `public/img-text-selection/` alongside the required `tiny/` and `small/` directories. Set `assetBaseUrl` to their shared parent URL. Both download commands accept `--output public/ocr` to change the output root.

```ts
const runtime = createOcrSelect({
    assetBaseUrl: 'https://cdn.example.com/ocr/v1/',
});
```

You can also use a root-relative path such as `/ocr/` or a path relative to the page’s base URL. The trailing slash is optional. In Vue, pass the configured runtime to `createOcrSelectPlugin({ runtime })`.

- Use a trusted asset host. For cross-origin hosting, allow your app’s origin to fetch all five files via CORS. Serve `.mjs` as `text/javascript` and `.wasm` as `application/wasm`.
- Use a versioned directory with long-lived HTTP caching. When upgrading, update both the files and the URL so that the [ONNX Runtime script and WASM binary come from the same build](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html#envwasmwasmpaths).

### `OcrSelectRuntime`

| Member                                                         | Description                                                                                                                                  |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `attach(target: HTMLImageElement \| string): OcrSelectBinding` | Bind an image element or a CSS selector whose first match is an `<img>`. You can bind multiple images, but only one can be active at a time. |
| `dispose(): Promise<void>`                                     | Release all bindings, clear the cache, and terminate the worker.                                                                             |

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

### `OcrSelectBinding`

When you remove an image or its parent from the document, the runtime calls `binding.dispose()` in a `MutationObserver` callback. Other bindings can still use cached results. Moving an image within the same DOM update preserves its binding. If you reinsert an image after disposal, call `runtime.attach()` again.

Call `binding.dispose()` explicitly to unbind immediately or to release an image that was never inserted into the document.

| Member                            | Description                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `state: OcrSelectState`           | Current state (read-only).                                                                         |
| `activate(): Promise<void>`       | Show the text layer. A cache hit skips recognition.                                                |
| `deactivate(): void`              | Hide the text layer and return to `idle`.                                                          |
| `subscribe(listener): () => void` | Receive the current state immediately and all subsequent changes. Returns an unsubscribe function. |
| `dispose(): void`                 | Unbind the image and release resources owned by the binding.                                       |

### `OcrSelectState`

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

[Open the live demo](https://img-text-selection.pages.dev/) to try the [PrintBridge](https://github.com/vergil-lai/print-bridge) screenshots, drop in an image, or paste a screenshot. The source is in [playground](./playground).

```bash
pnpm install
pnpm build
cd playground   # For a minimal example, use demo/typescript or demo/vue instead.
pnpm install
pnpm dev
```

Open the local URL printed in the terminal. The playground automatically recognizes a sample sales slip with fictional data. Drag to select text or cells and copy with your usual keyboard shortcut. **Get text** and **Get tables** copy the results and log them to the browser console. Open **Preview & copy** to inspect the whole image, tables or plain text and test pasting. Use the expand button to enlarge the image, the plus and minus buttons to zoom, and `Esc` to return. Both minimal examples start OCR on click.

The playground starts in Simplified Chinese if your browser prefers Chinese, or in English otherwise. Use the **EN** or **中文** button in the header to switch languages. The playground remembers your choice in this browser.

## Integration notes

- **Bundlers.** The runtime references assets with `new URL(..., import.meta.url)`. Vite and Webpack 5+ copy these files during the build. Check that your deployment includes all of them.
- **Cross-origin images.** The worker engine uses `fetch` to read the original image bytes. Serve images from the same origin or configure the image server to return the appropriate CORS headers.
- **First load.** The first activation loads the models (about 6 MB for Tiny or 31 MB for Small) and ONNX Runtime WASM (about 23 MB) on demand. HTTP caching determines whether later visits reuse them. The files have the same size when served from a custom `assetBaseUrl`.

## License

[MIT](./LICENSE)