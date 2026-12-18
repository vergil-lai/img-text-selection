# @img-text-selection/model-ppocrv6-small

PP-OCRv6 Small assets from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) for [img-text-selection](https://github.com/vergil-lai/img-text-selection).

Version 1.1.0 adds a default export with typed model URLs for `img-text-selection`.

```ts
import { createImgTextSelection } from 'img-text-selection';
import small from '@img-text-selection/model-ppocrv6-small';

const runtime = createImgTextSelection({ model: small });
```

- [PaddlePaddle detection model](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx) → `det.onnx`
- [PaddlePaddle recognition model](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx) → `rec.onnx`
- `dictionary.json` contains the recognition character list converted from `inference.yml`.

The ONNX weights are unchanged. The models are distributed under Apache-2.0.