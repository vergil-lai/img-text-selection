# img-text-selection FAQ

[Back to README](../README.md) · [简体中文](./faq_zh.md) · [OCR comparison](./comparison.md)

## How do I make text inside an image selectable in JavaScript?

Import the [stylesheet and runtime](../README.md#quick-start), then call `runtime.attach('#document')` after the `<img id="document">` exists. Click the image to start OCR. The resulting SVG layer lets you drag across the original image and copy the selection.

## Can I extract text without showing a layer?

Yes. Use `await runtime.getText(image)` for plain text, `getTables(image)` for tables or `getContent(image)` for both in reading order. These methods require a readable image but no binding.

## What leaves the browser?

The library fetches the image from its source and loads OCR assets. Inference runs in a worker without sending image bytes to an OCR API. The playground uses jsDelivr for models and ONNX Runtime files, so the CDN receives asset requests.

## Does self-hosting guarantee offline OCR?

No. Make the app, image, worker, model files, dictionary, WASM and its companion module available offline, then test with the network disabled. The runtime’s in-memory cache stores recognition results and disappears on disposal.

## Which browsers can run it without WebGPU?

The worker tries WebAssembly SIMD when WebGPU is unavailable or fails to initialize. Check for module workers, `createImageBitmap` and a 2D `OffscreenCanvas` context in the worker. Inspect `state.backend` when `state.status === 'active'` to see which backend ran.

## How do Tiny and Small differ? Can they read Chinese and English?

PP-OCRv6 Tiny is installed by default. Small uses larger, optional weights. Both dictionaries include Chinese characters and Latin letters. Compare them on your own screenshots, especially small type and mixed-language lines.

## Can I supply my own model?

You can [configure each stage](../README.md#model-selection) with a package or directory URL. Replacement models must match the existing input preprocessing, output shapes and decoding logic. Keep `rec.onnx` and `dictionary.json` together. Arbitrary ONNX models are not plug-compatible.

## Why does OCR fail on a visible CDN image?

With the default reader, check the response to `fetch` for `img.currentSrc || img.src`, including redirects. A cross-origin host must allow your origin through CORS. An image using `crossorigin="use-credentials"` also needs permission for credentialed requests. If you cannot configure the image server, use [`readImage`](../README.md#readimage) to load the same file from a same-origin endpoint.

## Can I paste screenshot cells into Excel?

Drag across a rectangle of cells and press Ctrl+C or ⌘C. The clipboard carries HTML and TSV, not a workbook. Detection targets upright, visibly bordered grids of at least two rows and two columns. Check merged cells, missing borders and skewed scans manually.

## How can Vue or React keep click-to-preview?

Use `useImgTextSelection({ trigger: 'manual' })` on a native image and call `activate()` from a button. Exclude that image from delegation. See the [UI examples](./integrations.md) for masks, portals and dynamically mounted images.

## Which licenses should I review before distribution?

The [library](../LICENSE) and [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) use MIT. The [Tiny](../runtime-assets/tiny/README.md) and [Small](../runtime-assets/small/README.md) packages declare Apache-2.0. Review the notices and licenses of the exact assets and dependencies you ship, including any replacement models.