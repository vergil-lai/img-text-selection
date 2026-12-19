# img-text-selection 常见问题

[返回 README](../README_zh.md) · [English](./faq.md) · [OCR 方案对比](./comparison_zh.md)

## 如何用 JavaScript 让图片里的文字可以选中？

按[快速开始](../README_zh.md#快速开始)导入样式并创建实例，等 `<img id="document">` 出现在页面后调用 `runtime.attach('#document')`。点击图片启动 OCR，即可在原图上的 SVG 文字层拖选并复制。

## 只想提取文字，可以不显示文字层吗？

可以。调用 `await runtime.getText(image)` 获取纯文本，`getTables(image)` 获取表格，`getContent(image)` 按从上到下的顺序返回文字和表格。图片需可读取，无需绑定。

## 哪些请求会发到浏览器外？

库会从原地址读取图片并加载 OCR 资源。推理在 Worker 内完成，不向 OCR 接口发送图片内容。体验页从 jsDelivr 加载模型和 ONNX Runtime 文件，CDN 会收到资源请求。

## 自行托管资源就能离线识别吗？

还需要让页面、图片、Worker、模型文件、字典、WASM 及配套模块在断网时都能读取，再实际断网测试。运行时的内存缓存只保存识别结果，销毁实例后会清空。

## 没有 WebGPU 时需要哪些浏览器能力？

WebGPU 不可用或初始化失败时会尝试 WebAssembly SIMD。请确认支持模块 Worker，且 Worker 内可使用 `createImageBitmap` 和 `OffscreenCanvas` 的 2D 上下文。当 `state.status === 'active'` 时，查看 `state.backend` 可确认实际后端。

## Tiny 和 Small 有何区别？能识别中英文吗？

默认安装 PP-OCRv6 Tiny，Small 是权重文件较大的可选模型。两份字典都包含汉字和拉丁字母。建议用实际截图对比两者，尤其关注小字号和中英文混排行。

## 能使用自己的模型吗？

可通过包或目录地址[分别配置检测和识别](../README_zh.md#模型选择)。替换模型需匹配现有预处理、输出形状和解码逻辑，`rec.onnx` 要与 `dictionary.json` 配套使用。不能直接接入任意 ONNX 模型。

## 为什么 CDN 图片能显示却无法识别？

默认读取时，检查 `fetch` 请求 `img.currentSrc || img.src` 的响应和重定向。跨域资源服务器需通过 CORS 允许页面来源。设置了 `crossorigin="use-credentials"` 时，还需允许携带凭据。无法配置图片服务器时，可用 [`readImage`](../README_zh.md#readimage) 从同源接口获取原图。

## 如何把截图中的单元格粘贴到 Excel？

框选矩形区域后按 Ctrl+C 或 ⌘C，剪贴板包含 HTML 和 TSV，不生成工作簿。检测面向至少两行两列、方向端正且边框清晰的表格。合并单元格、缺失边框或倾斜扫描件需要人工核对。

## Vue 或 React 如何保留点击预览？

在原生图片上使用 `useImgTextSelection({ trigger: 'manual' })`，通过按钮调用 `activate()`，并从委托范围排除该图片。遮罩、传送到容器外的图片及动态图片见[组件接入示例](./integrations_zh.md)。

## 分发前要核对哪些许可？

[主库](../LICENSE)和 [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) 使用 MIT。[Tiny](../runtime-assets/tiny/README.md) 和 [Small](../runtime-assets/small/README.md) 模型包声明 Apache-2.0。请按实际分发的资源和依赖核对许可证和声明要求，包括自行替换的模型。