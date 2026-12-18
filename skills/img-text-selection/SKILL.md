---
name: img-text-selection
description: Integrate or troubleshoot the img-text-selection npm package in browser apps. Use for selectable text on images, local OCR, copying table cells, Vue or React bindings, and preview or lazy-loading conflicts. 适用于图片文字选择、提取文字和复制表格的接入与排障。
---

# img-text-selection

## Check the consuming app

- Inspect the installed package version, exports and declarations before choosing an API. The skill and npm package ship independently. If a feature is missing, use a supported approach or explain the upgrade needed.
- Install `img-text-selection` with the app's package manager if needed. Import `img-text-selection/style.css` once for the interactive layer. Vue and React are optional peers.
- Inspect the rendered DOM and existing click behavior. Identify the actual `HTMLImageElement`, when it loads, and whether the user wants an overlay, a preview, or just data.

## Choose one interaction per image

| Goal                                                            | Approach                                                                                                                                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select text directly on a single image                          | `runtime.attach(image)`. A selector binds only its first match, which must be an image.                                                                                                     |
| Support a gallery, rich HTML, lazy images or component wrappers | `runtime.delegate(container, { selector: 'img[data-ocr]' })` on a stable HTML container. Mark intended images or omit the selector for all images. No scanning or extra observer is needed. |
| Keep click-to-preview and provide an OCR button                 | `runtime.attach(image, { trigger: 'manual' })`, then `await binding.activate()`. Close with `binding.deactivate()`. Exclude that image from any delegated click area.                       |
| Read the entire image without showing a layer                   | Call `runtime.getText(image)`, `getTables(image)` or `getContent(image)` directly. No binding is needed.                                                                                    |

Create a vanilla runtime on the client with `createImgTextSelection()` from `img-text-selection`. Share it across related images. A runtime has one active layer. The per-image trigger overrides the runtime default (`'click'`). Delegation always activates on click, even with a manual runtime.

Delegation matches the **actual click target**. A mask, icon or CSS background is not an image. A preview handler on the parent can still run when the image receives the click. Preserve previews with separate controls, or disable the component's preview when OCR should own the click. Avoid guessing the first descendant, overriding pointer events or suppressing business handlers. Teleported or portaled images outside the container need their own integration.

## Use the app's framework

- **Vue 3.5+** — Import `useImgTextSelection` or `useImgTextSelectionDelegate` from `img-text-selection/vue`. Bind `imageRef` to a native image or `containerRef` to a wrapper. For directives, register `app.use(createImgTextSelectionPlugin())` and use `v-img-text-selection` on an image or `v-img-text-selection.delegate` on a container. A Vue component ref may be a component instance.
- **React 18/19** — Import the same hook names from `img-text-selection/react`. Pass the returned `ref` to the image or delegated wrapper. A component that forwards its ref to a native image works directly, e.g. MUI `<CardMedia component="img" ref={ref} image={src} />`. `ImgTextSelectionProvider` is optional and reads its initial `options` only.
- **SSR** — Bind after mount. For Next.js App Router use a client component with `next/image` and its forwarded ref. For Nuxt, delegate on a stable wrapper around `<NuxtImg>`. Wait for the final image before manual OCR. For component-specific examples, see `guides/integrations.md` or `guides/integrations_zh.md` in the installed package when present.

Hooks and composables own their bindings and prefer an explicit `{ runtime }`, then the plugin or nearest provider, then a shared browser runtime. Avoid one runtime per component. For imperative integrations, unsubscribe and dispose owned bindings or delegations on teardown. Only the runtime owner calls `await runtime.dispose()`.

Single-image adapters expose `binding`, `state`, `activate()` and `deactivate()`. Delegated adapters expose `state`, `activeImage`, `activeBinding` and `deactivate()`. In Vue, read reactive values with `.value` in script. In React, read them directly. For a delegated loading indicator, associate it with `activeImage` and handle `null` when idle.

## Read results and configure models

- `getText` returns a string. `getTables` returns `string[][][]` indexed by table, row, column. `getContent` returns `(string | string[][])[]` in reading order. Use it for mixed text and tables. Pass `true` as the second argument only when clipboard output is requested. Handle rejected reads and clipboard writes.
- Start with bundled PP-OCRv6 Tiny. For a different model use a package's default export or a directory URL, e.g. `createImgTextSelection({ model: JSDELIVR_MODELS.ppocrv6Small })` with both imports from the root package. A split `model` requires both `detection` (locate lines) and `recognition` (read lines and supply the dictionary). Keep local assets when offline operation is required.
- Cache identity uses the selected image URL and intrinsic dimensions. Version mutable URLs if the bytes can change at the same size. `cache.maxEntries` or `cache.ttl` set to zero disables result caching.

## Verify the behavior

1. Check the consumer's types and build. In a browser, exercise the requested interaction with a loaded image containing known text. Inspect `state.status` and `state.error` on failure. A cache hit may go directly to `active`.
2. For the overlay, drag-select and copy text. For table output, check row and column order and empty cells. Detection works best on upright, visibly bordered grids.
3. For dynamic UIs, replace an image or switch during recognition. Check that old results do not reappear and the intended preview behavior survives.
4. If clicks do nothing, inspect `event.target` and the selector. If recognition fails, check the network response for `image.currentSrc || image.src` (including optimized URLs), CORS, the module worker, ONNX Runtime `.mjs` and `.wasm`, and model files. Confirm which checks actually ran.