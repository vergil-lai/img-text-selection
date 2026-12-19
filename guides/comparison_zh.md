# img-text-selection vs Tesseract.js vs PaddleOCR

[返回 README](../README_zh.md) · [English](./comparison.md)

选型先看需要的结果。从截图上选中一个订单号和批量处理一批扫描表单，对工具的要求不同。三个项目在 OCR 环节有交集。img-text-selection 使用来自 PaddleOCR 的 PP-OCRv6 模型，并提供浏览器选字交互。

| 选型依据     | img-text-selection                                  | Tesseract.js                                      | PaddleOCR                                                                        |
| ------------ | --------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| 主要任务     | 在现有图片上选中和复制文字                          | 用 JavaScript 提取文字                            | 构建 OCR 和文档解析流程                                                          |
| 识别方式     | 通过 ONNX Runtime Web 执行 PP-OCRv6 检测和识别      | 将 Tesseract 编译为 WebAssembly，执行分割和识别   | 可配置检测与识别模块，包括 PP-OCR                                                |
| 部署         | 浏览器 Worker，WebGPU 或 WASM SIMD，无需 OCR 服务器 | 浏览器 Worker 或 Node.js，浏览器端无需 OCR 服务器 | 可使用 Python 或命令行本地推理，也可部署服务。浏览器部署需核对具体模型和运行环境 |
| 选字与剪贴板 | 对齐原图的 SVG 文字层、原生选区和复制处理           | 可根据 Worker 返回的文字和词语位置构建查看器      | 可将流水线结果接入查看器和复制界面                                               |
| 表格         | 在可见网格中选择单元格，复制 HTML 和 TSV            | 可利用位置信息自行实现网格逻辑                    | 表格识别 V2 可输出结构化 HTML，单元格选择由查看器实现                            |
| 接入和定制   | DOM 绑定、Vue 和 React 适配器、模型来源和缓存配置   | 在应用中配置语言、Worker 选项和输出格式           | 选择模型，组合处理阶段                                                           |

## 如何选择

- 网页图库中只需复制几个词或部分单元格时，可以先试用[在线体验页](https://img-text-selection.vergil.page/zh/)。
- 只需纯文本时，用代表性图片对照 `runtime.getText(image)` 和 Tesseract.js 的 `worker.recognize(image)`。需要控制分割方式或自建查看器时，可直接接入 OCR 引擎。
- 解析 PDF、处理复杂表格或批量作业时，可评估文档处理流水线。客户端性能受限且数据政策允许传输和保存文档时，可考虑服务端集中处理。本库接收图片，不直接解析 PDF，也无法还原任意合并单元格。

## 参考资料

[Tesseract.js](https://github.com/naptha/tesseract.js) · [Worker API](https://github.com/naptha/tesseract.js/blob/master/docs/api.md) · [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) · [Table Recognition V2](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/pipeline_usage/table_recognition_v2.en.md) · [PP-OCRv6 Tiny](../runtime-assets/tiny/README.md) · [PP-OCRv6 Small](../runtime-assets/small/README.md)