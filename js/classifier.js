// On-device sound recognition: MediaPipe Audio Classifier running the bundled YAMNet model.
let loading = null;

// The WebAssembly runtime prints harmless start-up notes through console.error, which Chrome would
// list as extension "Errors". Drop just those lines.
const RUNTIME_CHATTER = /^(INFO: |W\d{4} [\d:.]+ +\d+ inference_feedback_manager)/;
for (const level of ['error', 'warn']) {
  const original = console[level].bind(console);
  console[level] = (...args) => {
    if (typeof args[0] === 'string' && RUNTIME_CHATTER.test(args[0])) return;
    original(...args);
  };
}

const url = (p) => new URL(p, import.meta.url).href;

export function loadClassifier() {
  if (!loading) {
    loading = (async () => {
      const { AudioClassifier } = await import('../vendor/mediapipe/audio_bundle.mjs');
      return AudioClassifier.createFromOptions(
        {
          wasmLoaderPath: url('../vendor/mediapipe/wasm/audio_wasm_internal.js'),
          wasmBinaryPath: url('../vendor/mediapipe/wasm/audio_wasm_internal.wasm'),
        },
        {
          baseOptions: { modelAssetPath: url('../models/yamnet.tflite') },
          maxResults: 8,
          scoreThreshold: 0.08,
        },
      );
    })().catch((err) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}

// Classify one window of audio; returns [{name, score}] best first, merged across YAMNet frames.
export function classify(classifier, samples, sampleRate) {
  const results = classifier.classify(samples, sampleRate);
  const best = new Map();
  for (const r of results) {
    for (const c of r.classifications?.[0]?.categories ?? []) {
      const name = c.categoryName || c.displayName;
      if ((best.get(name) ?? 0) < c.score) best.set(name, c.score);
    }
  }
  return [...best].map(([name, score]) => ({ name, score })).sort((a, b) => b.score - a.score);
}
