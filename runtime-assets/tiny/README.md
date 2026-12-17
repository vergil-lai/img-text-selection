# img-text-selection-model-tiny

PP-OCRv6 tiny assets for [img-text-selection](https://github.com/vergil-lai/img-text-selection).

- [PaddlePaddle detection model](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det_onnx) → `det.onnx`
- [PaddlePaddle recognition model](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec_onnx) → `rec.onnx`
- `dictionary.json` contains the recognition character list converted from `inference.yml`.

The ONNX weights are unchanged. The models are distributed under Apache-2.0.