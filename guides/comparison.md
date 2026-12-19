# img-text-selection vs Tesseract.js vs PaddleOCR

[Back to README](../README.md) · [简体中文](./comparison_zh.md)

Start with the output you need. A user selecting one order number on a screenshot needs different tools from a job processing a folder of scanned forms. These projects overlap at the OCR stage. img-text-selection uses PP-OCRv6 models from PaddleOCR and adds browser interaction.

| Decision                      | img-text-selection                                                         | Tesseract.js                                                         | PaddleOCR                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Primary task                  | Select and copy text on an existing image                                  | Extract text in JavaScript                                           | Build OCR and document parsing pipelines                                                                  |
| Recognition                   | PP-OCRv6 detection and recognition via ONNX Runtime Web                    | Tesseract compiled to WebAssembly, with segmentation and recognition | Configurable detection and recognition modules, including PP-OCR                                          |
| Deployment                    | Browser worker, WebGPU or WASM SIMD, no OCR server required                | Browser worker or Node.js, no OCR server required in the browser     | Local Python or CLI inference and service deployments. Check the target model and runtime for browser use |
| Selection and clipboard       | Aligned SVG layer, native text selection and clipboard handling            | Use worker outputs such as text and word positions to build a viewer | Connect pipeline results to a viewer and clipboard UI                                                     |
| Tables                        | Select cells in a visible grid and copy HTML and TSV                       | Use positional data to implement your own grid logic                 | Table Recognition V2 can produce structured HTML. Cell selection belongs in the viewer                    |
| Integration and customization | DOM bindings, Vue and React adapters, configurable model sources and cache | Configure languages, worker options and output formats in your app   | Choose models and compose processing stages                                                               |

## Choosing an approach

- For a web gallery where users copy a few words or cells, try [the interactive demo](https://img-text-selection.vergil.page/).
- For plain text alone, compare `runtime.getText(image)` with Tesseract.js `worker.recognize(image)` on representative inputs. Choose an engine directly if you need control over segmentation or a custom viewer.
- For PDF parsing, complex tables or batch processing, evaluate a document pipeline. A server can centralize processing when client devices are constrained, provided your application can transfer and retain documents under its data policy. This library expects images and does not parse PDF files or reconstruct arbitrary merged cells.

## Sources

[Tesseract.js](https://github.com/naptha/tesseract.js) · [Worker API](https://github.com/naptha/tesseract.js/blob/master/docs/api.md) · [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) · [Table Recognition V2](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/pipeline_usage/table_recognition_v2.en.md) · [PP-OCRv6 Tiny](../runtime-assets/tiny/README.md) · [PP-OCRv6 Small](../runtime-assets/small/README.md)