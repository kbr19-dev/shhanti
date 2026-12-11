# Third-party files

| Path | What | Version | Licence |
|---|---|---|---|
| `vendor/mediapipe/` | MediaPipe Tasks Audio (JavaScript bundle and WebAssembly runtime, SIMD build) from the npm package `@mediapipe/tasks-audio` | 0.10.21 | Apache 2.0 (`vendor/mediapipe/LICENSE`) |
| `models/yamnet.tflite` | YAMNet audio event classifier (521 AudioSet sound classes), from Google's MediaPipe model catalogue | float32 v1 | Apache 2.0 |

Both run entirely inside the extension. Manifest V3 does not allow code to be loaded from the internet, so nothing is fetched at runtime.
