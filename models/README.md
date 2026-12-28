# Models

For recognising where a phone is (`server/app/look_ai.py`). They run on this computer; no picture is sent anywhere. Without them the
server still works, but recognises fewer places. Fetched on 28 December 2026.

| File | Size | SHA-1 | Licence |
|---|---|---|---|
| `aliked-n16rot-top1k-640.onnx` | 6.1 MB | `41faa7bf5d7eb68a2851471ba03aa20c9db30e4c` | ALIKED, BSD-3-Clause (https://github.com/Shiaoming/ALIKED) |
| `aliked_lightglue.onnx` | 43.7 MB | `02723aa521990e57fe33d90b67977590c460e351` | LightGlue code and weights, Apache-2.0 (https://github.com/cvg/LightGlue) |

Both come from https://github.com/YangGuanyuhan/lightglue_opencv_project (folder `model`), a contributor's repository that OpenCV's own test data
points to. The checksums are the ones OpenCV lists (`opencv_extra/testdata/dnn/download_models.py`). That repository doesn't state who converted
the files or repeat the licences.
