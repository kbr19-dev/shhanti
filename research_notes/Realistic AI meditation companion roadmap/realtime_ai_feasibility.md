# Real-time audio/video streaming to LLMs for a live AI meditation guide (feasibility, late 2026)

All prices and doc facts below were read on **2026-12-15** from the linked pages unless noted. Google's pricing page carries no last-updated date. Points from my own background knowledge that I could not re-check this session are labelled **(unverified)** and kept in Inferences or Gaps.

## 1. Google Gemini Live API (and current Flash / Flash-Lite / native-audio models)

### Takeaway
Gemini Live is the only first-party option among the two required vendors (Gemini, Claude) that takes live mic and webcam input and speaks back. It costs roughly $0.005/min for audio in, $0.002/min for video in and $0.018/min for audio out. It also has ephemeral tokens for browser clients. Its session mechanics are the hard part for a meditation app. Without compression, audio+video sessions are capped at 2 minutes. Connections drop about every 10 minutes and must be resumed. After 120 s with no client message, the server closes the session. The fetched docs say nothing about native JSON-schema output inside Live sessions.

### Cited Findings
**Models (Dec 2026)**
- Live models on the pricing page: `gemini-4-live`, `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview` (legacy) and `gemini-2.5-flash-native-audio-preview-12-2025`. Code examples in the Live guide use `gemini-4-live`. — [Gemini pricing](https://aistudio.google.com/docs/pricing); [Live guide](https://aistudio.google.com/docs/live-guide)
- Latest non-live text models: `gemini-3.8-flash` costs $0.75 in / $3.75 out per 1M tokens **through Dec 31, 2026**, rising to **$1.50 / $7.50 from Jan 1, 2027**. Batch/flex is $0.375 / $1.875. `gemini-3.5-flash-lite` costs $0.30 in (text/image/video/audio) / $2.50 out. — [Gemini pricing](https://aistudio.google.com/docs/pricing)

**Live pricing (paid tier, seen 2026-12-15)**
- `gemini-4-live`, `gemini-3.8-live` (incl. extended-thinking) and `gemini-3.1-flash-live-preview` all have the same rates. Text in is $0.75/1M. Audio in is $3.00/1M, or **$0.005/min**. Image/video in is $1.00/1M, or **$0.002/min**. Text out is $4.50/1M. Audio out is $12.00/1M, or **$0.018/min**. — [Gemini pricing](https://aistudio.google.com/docs/pricing)
- `gemini-2.5-flash-native-audio-preview-12-2025`: text in $0.50, audio/video in $3.00, text out $2.00, audio out $12.00 (per 1M). — [Gemini pricing](https://aistudio.google.com/docs/pricing)
- There is a streaming transcription model, `gemini-transcribe-live-1`, at $0.0038/min audio in plus $0.0026/min text out. It could serve as the STT stage in a cascaded Claude pipeline. — [Gemini pricing](https://aistudio.google.com/docs/pricing)
- The free tier is "free of charge" for these models, but free-tier data **is** used to improve Google products. Paid-tier data is not. — [Gemini pricing](https://aistudio.google.com/docs/pricing)

**Protocol and media**
- Transport is a stateful WebSocket (WSS). WebRTC is mentioned only through third-party partner integrations, not as a native Live API transport. — [Live API overview](https://aistudio.google.com/docs/live)
- Audio in: raw 16-bit PCM, 16 kHz, little-endian. Audio out: raw 16-bit PCM, 24 kHz. Video goes in as individual JPEG frames, **max 1 FPS**. Text input is supported. Conversation works in 70 languages. — [Live API overview](https://aistudio.google.com/docs/live); [Live guide](https://aistudio.google.com/docs/live-guide)
- `mediaResolution` controls how many tokens each video frame uses. Audio is tokenized at a fixed rate per second. Real per-request counts come back in `usageMetadata`. — [Live guide](https://aistudio.google.com/docs/live-guide)
- Native-audio models support only the AUDIO response modality. To get text, turn on `output_audio_transcription`. `input_audio_transcription` is also available, and `custom_vocabulary` takes up to 1,000 terms (about 100 recommended). — [Live guide](https://aistudio.google.com/docs/live-guide)

**Session limits**
- Without compression, audio-only sessions are limited to **15 minutes** and audio+video sessions to **2 minutes**. — [Live session management](https://aistudio.google.com/docs/live-session)
- The WebSocket connection lives for about **10 minutes**. When it ends, the session ends unless session resumption is on. Resumption handles stay valid for **2 hours** after the session terminates. Before a planned disconnect the server sends a `GoAway` message with `timeLeft`. — [Live session management](https://aistudio.google.com/docs/live-session)
- `contextWindowCompression` (a sliding window) lets sessions run for an unlimited time. The page gives no context-window size or default trigger. — [Live session management](https://aistudio.google.com/docs/live-session)
- **Inactivity timeout:** the server closes the session (code 1008) after **120 s with no client messages**. WebSocket ping/pong frames do not reset this timer, and no GoAway is sent. — [Live session management](https://aistudio.google.com/docs/live-session)
- `gemini-4-live` lets you update `system_instruction` or swap `tools` mid-session without reconnecting. — [Live session management](https://aistudio.google.com/docs/live-session)

**VAD, barge-in, proactivity, thinking**
- Automatic VAD exposes `start_of_speech_sensitivity`, `end_of_speech_sensitivity`, `prefix_padding_ms` and `silence_duration_ms`. Recommended silence is 500–800 ms, and the server default is about 800 ms. VAD can be turned off in favour of manual `activityStart`/`activityEnd`. — [Live guide](https://aistudio.google.com/docs/live-guide)
- Barge-in: when VAD detects an interruption, the current generation is cancelled and the server sends `serverContent.interrupted`. The client must stop or clear playback. — [Live guide](https://aistudio.google.com/docs/live-guide)
- With proactive audio, the model can choose not to respond. It is always on for Gemini 4 Live and 3.8 Live. Proactive video exists only on Gemini 4 Live and is off by default. Affective dialog exists only on 2.5 Flash Live and was removed from the 4 and 3.8 Live models. — [Live guide](https://aistudio.google.com/docs/live-guide)
- On `gemini-4-live`, `thinkingLevel` MINIMAL (the default) is the fastest; LOW, MEDIUM and HIGH add background reasoning. — [Live guide](https://aistudio.google.com/docs/live-guide)

**Function calling and structured output in Live**
- Function calling and Google Search are supported on all Live models. Code execution, URL context and Maps are not. On `gemini-4-live` and `gemini-3.8-live`, functions are NON_BLOCKING by default, so the conversation continues during the call. `behavior: BLOCKING` pauses it. The tool response's `scheduling` field (INTERRUPT, WHEN_IDLE, SILENT) controls how the model reacts. Your client must send tool responses itself. On `gemini-4-live` at LOW/MEDIUM/HIGH thinking, only async NON_BLOCKING calls are allowed. — [Live tools](https://aistudio.google.com/docs/live-api/tools)
- The Live overview, guide, session and tools pages say nothing about `responseSchema` or structured JSON output in Live sessions. — [Live tools](https://aistudio.google.com/docs/live-api/tools); [Live guide](https://aistudio.google.com/docs/live-guide)

**Ephemeral tokens**
- Your backend mints a token with the API key, and the browser uses it like an API key on the Live WebSocket. By default the client has **1 minute to start** a session (`newSessionExpireTime`) and can send messages for **30 minutes** (`expireTime`). With `uses: 1` the token can start only one session, but it can be reused for resumption reconnects about every 10 minutes. Tokens can lock the model, modalities and config, which keeps system instructions on the server. They work **only with the Live API and only on `v1beta`**. — [Ephemeral tokens](https://aistudio.google.com/docs/ephemeral-tokens)

### Inferences
- For a 10–20 minute audio+video meditation, compression and resumption are mandatory. The 2-minute A/V cap and the 10-minute connection both force it. The client needs a reconnect loop that stores the latest resumption handle and reconnects on `GoAway`.
- The 120 s inactivity close matters a lot for meditation, where silences are long. If the app gates mic audio to save money (sends nothing during silence), it must still send a periodic message, such as a 1 FPS frame or a small client-content heartbeat, at least every two minutes. Ping/pong does not count.
- The default ~800 ms end-of-speech silence will cut in on slow, reflective speakers. A meditation guide probably wants a longer `silence_duration_ms` and lower end-of-speech sensitivity. That trades some latency for not interrupting the user. Proactive audio (always on in 4/3.8 Live) suits a guide that should mostly stay quiet.
- The per-minute rates imply about 1,667 audio-in tokens/min ($0.005 at $3/1M) and about 1,500 audio-out tokens/min ($0.018 at $12/1M), roughly 25–28 tokens/s. The two figures agree with each other.
- With no documented schema enforcement in Live, the realistic way to get structured, validatable output during a live session is **function calls**. Declare tools such as `set_phase`, `note_observation` or `adjust_pace` whose parameters form the JSON schema. Validate the args on the client, and send a tool response containing the validation error so the model retries.

### Gaps
- Whether Live billing re-charges the accumulated context on every turn could not be confirmed this session. If it does, real session costs rise above the simple per-minute arithmetic. Check `usageMetadata` in a pilot.
- Per-frame token cost at each `mediaResolution` was not on the pages read. Older docs said 258 tokens/frame **(unverified)**.
- No official latency figure (time to first audio) for Gemini Live was found in Google's docs.
- I could not read the docs on structured output for standard (non-live) Gemini (`responseMimeType: application/json` plus `responseSchema`/`responseJsonSchema`), because `ai.google.dev` was blocked. That these exist is background knowledge **(unverified this session)**.
- The paid-tier abuse-monitoring retention period for the Gemini API was not found.

## 2. OpenAI Realtime API (comparison point)

### Takeaway
OpenAI Realtime (`gpt-realtime-1.5`, plus a reported `gpt-realtime-2`) is a mature speech-to-speech alternative with image input and function calling. Per minute it costs roughly 4x as much as Gemini Live, and its context window is only 32k tokens, which limits long sessions and video. OpenAI is not one of the owner's two required vendors, so it is only a benchmark reference.

### Cited Findings
- `gpt-realtime-1.5` pricing per 1M tokens: text $4 in / $16 out ($0.40 cached); **audio $32 in / $64 out** ($0.40 cached); image input $5 ($0.50 cached). Inputs are text, audio and image; outputs are text and audio. Context window is 32,000 tokens, max output 4,096, knowledge cutoff Sep 30, 2024. It supports function calling and prompt caching on `v1/realtime`. — [OpenAI gpt-realtime-1.5 model page](https://developers.openai.com/api/docs/models/gpt-realtime-1.5)
- Audio tokenization: user audio is 1 token per 100 ms, assistant audio is 1 token per 50 ms. — [OpenAI realtime costs guide (via search snippet)](https://developers.openai.com/docs/guides/realtime-costs)
- The OpenAI pricing page reportedly lists GPT-Realtime-2 at $32/1M audio input. This comes from a search snippet and was not verified on the page. — [OpenAI pricing](https://openai.com/api/pricing/)
- `gpt-realtime-mini` is listed at $0.60 / $2.40 (likely text per 1M). — [gpt-realtime-mini](https://developers.openai.com/api/docs/models/gpt-realtime-mini)
- On May 7, 2026 OpenAI launched new realtime audio models in the API, including GPT-Realtime-Whisper, a streaming STT. — [OpenAI blog](https://openai.com/index/advancing-voice-intelligence-with-new-models-in-the-api/)

### Inferences
- Cost per minute: input is 600 tokens/min × $32/1M ≈ **$0.019/min**, and output is 1,200 tokens/min × $64/1M ≈ **$0.077/min** of guide speech.
- 32k context: a 20-minute session at about 600 input plus several hundred output tokens per minute nears the limit even before video frames, so truncation or summarization would be needed.

### Gaps
- WebRTC/WebSocket/SIP transport details, the session length limit, VAD (`server_vad`/`semantic_vad`) parameters and structured-output support inside Realtime were not confirmed this session. From background knowledge, OpenAI Realtime supports WebRTC with ephemeral client secrets and a 30-min max session **(unverified)**.

## 3. Anthropic Claude (Haiku 5.5, Sonnet 5.5, Opus 5.5): realtime? pipeline, vision, structured output, pricing

### Takeaway
I found no native realtime speech or video API for Claude as of Dec 2026. Claude's consumer "voice mode" is an app feature, reportedly turn-based and using third-party TTS. Using Claude means a cascade: streaming STT, then Claude streaming via the Messages API, then streaming TTS, with webcam frames sent as JPEG images on some turns. Claude Haiku 5.5 is very cheap ($0.10 / $0.50 per 1M tokens for prompts ≤100k) and supports structured outputs and vision.

### Cited Findings
**Pricing (seen 2026-12-15)**
- **Claude Haiku 5.5:** $0.10/1M in, $0.50/1M out for prompts ≤100k tokens. Above 100k it is $0.50 / $2.50. Cache hits cost $0.01/1M; 5-min cache writes cost $0.125/1M. Batch pricing is $0.05 / $0.25. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Claude Sonnet 5.5: $2 / $10. Claude Opus 5.5: $4 / $20. Claude Haiku 4.5 (older): $1 / $5. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- `inference_geo: "us"` adds a 1.1x multiplier. Claude 4.7 and later use a tokenizer that produces about 30% more tokens for the same text. There is no free tier; the minimum credit purchase is $5. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- With tools present, Haiku 5.5 adds 286 tool-use system-prompt tokens (406 with `any`/`tool` choice). — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)

**No realtime speech API**
- July 2026 coverage: Claude's voice mode now runs on Opus and Sonnet, not only Haiku. This is a consumer app feature. — [TechCrunch, 2026-07-23](https://techcrunch.com/2026/07/23/anthropic-updates-claude-voice-mode-with-more-capable-models/); [The Decoder](https://the-decoder.com/claudes-voice-mode-now-runs-on-anthropics-most-capable-models-across-all-platforms/)
- Reports describe Claude voice as turn-based (it waits for the user to finish), relying on an external TTS provider (ElevenLabs reportedly), with no speech-native model. These are secondary news reports, not Anthropic docs. — [Unite.AI](https://www.unite.ai/?p=439385); [eWeek](https://www.eweek.com/news/anthropic-claude-voice-mode/)
- The Claude pricing page lists no audio/voice/realtime SKU. Vision input formats are JPEG, PNG, GIF and WebP only, with no audio or video input types. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing); [Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision)

**Vision (for webcam frames)**
- Haiku 5.5 supports vision. Image cost is `ceil(w/28) × ceil(h/28)` visual tokens. Claude 4.7 and later models (Haiku 5.5 included) use the high-resolution tier: max long edge 2,576 px and 4,784 visual tokens. Examples: 200×200 = 64 tokens; 1000×1000 = 1,296 tokens. — [Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Limits: 100 images per request for models with 200k context and 600 for others. More than 20 images in one request triggers a stricter per-image dimension limit (keep ≤3,000 px). Each image can be at most 10 MB base64; the request limit is 128 MB. — [Claude vision](https://platform.claude.com/docs/en/build-with-claude/vision)

**Structured outputs**
- Enable with `output_config.format: {type: "json_schema", schema: …}`. It is supported on `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5` and others, and is stable (no beta header). The old `output_format` is deprecated. — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Structured outputs work with streaming ("stream structured outputs like normal responses"). The client must accumulate the full stream before parsing. — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

### Inferences
- A cascaded Claude pipeline for Shhanti could be: browser mic → streaming STT (for example `gemini-transcribe-live-1` at about $0.0064/min total, or another vendor) → Claude Haiku 5.5 streaming with `output_config.format` → streaming TTS. Webcam frames would be downscaled to about 640×480 (23×18 = **414 visual tokens**) and attached only when relevant, or every N turns.
- Claude's token cost per session is negligible. Assume 20 turns in 10 minutes, ~3k-token prompts (mostly cache hits at $0.01/1M), ~150 output tokens, plus a 414-token frame per turn. That comes to well under **$0.01 per 10 minutes**. Cost will be driven by STT and TTS, not Claude.
- The cascade is naturally turn-based, which suits a calm meditation guide better than a fast conversational agent. But it adds three network hops and endpointing delay (see Section 5).

### Gaps
- TTS vendor prices and latencies (ElevenLabs, Cartesia, Google Cloud TTS, OpenAI TTS) were not researched this session.
- I could not confirm whether Anthropic offers any short-lived or ephemeral browser credential. None was found, so assume a backend proxy is required.
- Haiku 5.5 time-to-first-token was not found in official docs.

## 4. Structured JSON output: schema enforcement, streaming, validation failures, retries

### Takeaway
Claude's structured outputs use constrained decoding (a compiled grammar), so parse errors and schema-type violations are rare. Validation still fails in a few documented cases: refusals, `max_tokens` truncation, enum casing, and constraints the grammar ignores (min/max, lengths). The owner's plan to validate every reply and retry once with the error remains the right safety net. Gemini Live has no documented schema mode, so function-call args are the structured channel there.

### Cited Findings
- Claude's claims: "Always valid: No JSON parsing errors"; "Type safe: Guaranteed field types and required fields"; "No retries needed for schema violations". — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Documented cases where output may still not match the schema:
  - Refusals: `stop_reason: "refusal"`, HTTP 200, still billed, and the output may not match the schema.
  - Truncation: `stop_reason: "max_tokens"`, output may be incomplete. Retry with a higher `max_tokens`.
  - Enum and const casing is not guaranteed (for example, "Topic 3" vs "topic 3"). Compare case-insensitively.
  - A schema property asking for step-by-step reasoning can trigger a `reasoning_extraction` refusal.
  — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Unsupported schema features (400 error if used): recursive schemas, `oneOf` (use `anyOf`), `not`, numeric constraints (`minimum`, `maximum`, `multipleOf`), string length constraints, array `minItems` other than 0 or 1, and `additionalProperties` other than `false`. A raw JSON-schema format does not validate the constraints the API drops. The SDK `parse()` helpers do. — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- Complexity limits:
  - At most 20 strict tools.
  - At most 24 optional parameters in total.
  - At most 16 union-type parameters.
  - Past these, the API returns "Schema is too complex", and grammar compilation times out after 180 s.
  — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- The first request with a new schema has extra grammar-compile latency. Compiled grammars are cached for 24 hours from last use. Changing `output_config.format` invalidates the prompt cache. Required properties come first in the output, then optional ones. Structured outputs are incompatible with citations and with prefilling. — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- In Gemini Live, function-call responses must be sent by the client (`send_tool_response`), and NON_BLOCKING calls let the conversation continue. — [Live tools](https://aistudio.google.com/docs/live-api/tools)

### Inferences
- Suggested validation and retry pattern for both vendors:
  1. Keep schemas flat, with all fields `required`, and avoid unions and optional fields.
  2. Accumulate the streamed text. Speak or display any free-text field progressively only if you parse partial JSON yourself.
  3. On stream end, check `stop_reason` first: retry on `max_tokens` with a higher limit; on `refusal`, fall back to a canned safe line.
  4. Validate with a small plain-JS validator (no build step), including the dropped constraints (ranges, lengths) and case-insensitive enums.
  5. On failure, send one retry with the validator error appended as a user message, then fall back to a scripted line.
- Warm the grammar cache before a session (one dummy call) so the first live turn does not pay the compile cost.
- For the benchmark (success rate, valid-JSON rate, latency, cost), compare **text-mode** endpoints: Gemini 3.8 Flash or 3.5 Flash-Lite `generateContent` with a schema vs Haiku 5.5 with `output_config.format`. Live speech sessions cannot be compared with the Messages API on valid-JSON rate. Log `stop_reason`/`finishReason`, time to first token, total time, and the usage tokens returned by each API.

### Gaps
- No independent 2025–2026 study of real-world schema-validation failure rates for Claude structured outputs or Gemini `responseSchema` was found. The owner's benchmark will have to produce this number.
- How Gemini `responseSchema` behaves when streaming (partial JSON chunks) could not be confirmed this session.

## 5. Realistic latency budgets and cost per 10/20-minute session

### Takeaway
Industry targets for voice agents are about 0.7–1.4 s from the end of the user's speech to the first reply audio. A calm meditation guide can tolerate the upper end, and even wants longer endpointing so it does not cut in. Per session, Gemini Live audio-only comes to about $0.10–0.25 and audio+video at 1 FPS to about $0.12–0.30 for 10–20 minutes, before any context re-billing. A Claude cascade is dominated by STT and TTS costs. OpenAI Realtime is about 4x Gemini.

### Cited Findings
- Twilio (cascaded) targets about 1,115 ms mouth-to-ear, with an upper limit of 1,400 ms. Its stage targets are STT 350 ms, LLM time to first token 375 ms and TTS first byte 100 ms. — [Twilio latency guide](https://www.twilio.com/en-us/blog/developers/best-practices/guide-core-latency-ai-voice-agents)
- LiveKit suggests a practical end-to-end target of 700 ms–1.2 s. ElevenLabs gives a sample P50 of about 680 ms and P95 of about 1,560 ms. (Both figures come from the search summary; the pages were not opened.) — [ElevenLabs latency guide](https://elevenlabs.io/de/blog/voice-agent-latency-optimization); [DEV: 30-stack benchmark](https://dev.to/cloudx/cracking-the-1-second-voice-loop-what-we-learned-after-30-stack-benchmarks-427)
- In cascades, LLM TTFT plus TTS TTFB is reported as 90%+ of loop time, with streaming STT nearly negligible. Endpointing (end-of-utterance detection) is a major component. — [openbenchmarks voice-agent-latency](https://github.com/openbenchmarks-labs/voice-agent-latency); [Hugging Face latency playbook](https://huggingface.co/blog/dvalle08/voice-agent-latency-playbook)
- TTFT varies a lot between runs and providers change their stacks without notice. — [MarkTechPost TTFT benchmark, Aug 2026](https://www.marktechpost.com/2026/08/30/lowest-latency-inference-apis-for-voice-and-realtime-agents-a-time-to-first-token-ttft-first-benchmark/)
- Gemini Live's default end-of-speech silence is about 800 ms. — [Live guide](https://aistudio.google.com/docs/live-guide)
- Per-minute rates used below: Gemini Live audio in $0.005, video $0.002, audio out $0.018 ([Gemini pricing](https://aistudio.google.com/docs/pricing)). OpenAI Realtime 1.5 audio is $32/$64 per 1M at 10 and 20 tokens/s ([OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-1.5); [realtime costs](https://developers.openai.com/docs/guides/realtime-costs)). Claude Haiku 5.5 is $0.10/$0.50 per 1M ([Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)).

### Inferences (my arithmetic; assumes the mic streams continuously and the guide speaks about 40% of the time)
| Option | 10 min | 20 min |
|---|---|---|
| Gemini Live, audio only (10×$0.005 + 4×$0.018) | ≈ $0.12 | ≈ $0.24 |
| Gemini Live, audio + 1 FPS video (+10×$0.002) | ≈ $0.14 | ≈ $0.28 |
| OpenAI gpt-realtime-1.5, audio only (10×$0.019 + 4×$0.077) | ≈ $0.50 | ≈ $1.00 |
| Claude Haiku 5.5 cascade: Claude tokens only (20–40 turns, cached prompt, 640×480 frame per turn) | < $0.01 | < $0.02 |
| … plus Gemini transcribe-live-1 STT ($0.0064/min) | +$0.06 | +$0.13 |
| … plus TTS | not researched | not researched |

- Meditation sessions have lots of silence and little guide speech (perhaps 20–30%), so real audio-out costs may come in below these figures. Gating mic upload with on-device VAD cuts audio-in cost, but must respect Gemini's 120 s inactivity close.
- A target of **≤1.5 s to first audio** is reasonable for a calm guide. Much of the perceived "latency" will be deliberate endpointing patience (1–1.5 s of silence before the guide replies). For a meditation app that is a feature, not a bug.
- Speech-to-speech (Gemini Live) avoids the STT and TTS hops, so it should beat a Claude cascade on time to first audio. No official number was found to quantify the gap.

### Gaps
- No vendor-published Gemini Live or Claude Haiku 5.5 latency figures were found. Independent benchmarks are vendor-mixed and were not opened in full.
- Context re-billing per turn in Live sessions (Gemini and OpenAI) is unconfirmed and could multiply the input-cost rows.

## 6. Chrome extension (MV3) constraints

### Takeaway
An MV3 extension can capture mic and camera in an offscreen document (reason `USER_MEDIA`) or a visible extension page, and stream them over WebSocket. API keys must never ship in the extension. For Gemini, a small backend should mint Live ephemeral tokens. For Claude, a backend proxy is needed: no ephemeral-token mechanism was found, and ZDR orgs cannot call the Claude API from a browser at all.

### Cited Findings
- Offscreen documents run DOM APIs hidden from the service worker. Reasons include `USER_MEDIA` (getUserMedia), `DISPLAY_MEDIA`, `WEB_RTC` and `AUDIO_PLAYBACK` (which closes after 30 s without audio). — [chrome.offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- Offscreen constraints:
  - Only one offscreen document can be open per extension at a time.
  - `chrome.runtime` is the only extension API available inside it.
  - It must be a bundled static HTML file, cannot be focused, and has a `null` opener.
  - Reasons other than AUDIO_PLAYBACK have no lifetime limit.
  - The API has existed since Chrome 109.
  — [chrome.offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- The offscreen doc page does not say whether `getUserMedia()` can show a permission prompt from an offscreen document. Only that extension permissions carry over. — [chrome.offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- Gemini ephemeral tokens are recommended over API keys for client connections. They are Live-API-only and `v1beta`, and only as secure as your backend's own auth. — [Live API overview](https://aistudio.google.com/docs/live); [Ephemeral tokens](https://aistudio.google.com/docs/ephemeral-tokens)
- "Organizations with a ZDR arrangement cannot call the Claude API directly from a browser: the API rejects their cross-origin (CORS) requests." Requests should come from your own back end. — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)

### Inferences
- Architecture for plain JS with no build step:
  - The side panel or session page (visible) requests mic and camera permission once.
  - An offscreen document (`USER_MEDIA`, plus `AUDIO_PLAYBACK` or `WEB_RTC` as needed) holds the streams, captures 16 kHz PCM through an AudioWorklet and grabs JPEG frames from a canvas at ≤1 FPS.
  - The offscreen document opens the Live WebSocket with an ephemeral token fetched from the backend. Messages go to the service worker or UI over `chrome.runtime`.
- Offscreen documents cannot show UI. The common pattern (unverified this session) is to grant the camera and mic permission first in a visible extension page, such as a tab or options page, after which the extension origin keeps it.
- The backend can be tiny: a serverless function with user auth and rate limiting. It mints Gemini tokens (locking model, config and system instruction, `uses: 1`, short expiry) and proxies Claude Messages streaming via SSE.
- A 20-minute Gemini session exceeds no token limit if you mint with a 30-minute `expireTime` and rely on resumption. Longer sessions need a fresh token.

### Gaps
- Not re-verified this session: MV3 default CSP (`script-src 'self'`; `connect-src` not restricted by default), whether `host_permissions` is needed for `wss://` and CORS, Chrome Web Store disclosure requirements for camera and mic, and whether getUserMedia prompts in a side panel. These need a check against developer.chrome.com before implementation.
- Claude's `anthropic-dangerous-direct-browser-access` header for non-ZDR browser calls is background knowledge **(unverified)**. Either way, shipping a key is unsafe.

## 7. Privacy: retention, training, ZDR, user disclosure

### Takeaway
Use **paid** Gemini tiers only: free-tier data is used to improve Google products. Anthropic says API data is never used for training without express permission and that conversation content is not retained by default for non-Covered models, including Haiku 5.5. Flagged content can be kept up to 2 years, and formal ZDR is a sales-negotiated arrangement. Camera and mic leaving the device needs explicit, prominent consent.

### Cited Findings
- Gemini: free-tier data **is** used to improve products and paid-tier data is not. This holds for every Live and Flash model listed. — [Gemini pricing](https://aistudio.google.com/docs/pricing)
- Anthropic's statements on retention and ZDR:
  - "Retained data is never used for model training without your express permission."
  - "Conversation content (your prompts and Claude's outputs) is not retained by default". Covered Models (Fable/Mythos 5.x) are the exception and require 30-day retention.
  — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
  - Legacy ZDR is arranged through sales, per organization. HIPAA readiness can be self-enabled in the Console with a BAA, and once on it is permanent.
  - Even with ZDR, flagged content may be retained for up to **2 years**, and data may be kept where the law requires.
  - Structured outputs are ZDR-eligible (qualified): only the JSON schema is cached, for up to 24 h. Don't put personal data in schemas.
  — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention); [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

### Inferences
- Minimum disclosure for Shhanti:
  - Say clearly that live audio and video (or frames) are sent to Google and/or Anthropic, and name the vendor and model.
  - State whether data is stored or used for training (paid tier: no training).
  - Give retention caveats (abuse/flagged-content retention).
  - Use opt-in toggles with camera off by default, and show a visible "live" indicator while streaming.
  - Offer an audio-only or on-device-only mode.
- Biometric-like video of a person in a vulnerable state is sensitive. Minimizing frames, for example by sending pose summaries instead (Section 8), lowers the privacy exposure a lot.

### Gaps
- Gemini paid-tier abuse-monitoring retention days, Google's ZDR options on the Gemini Developer API vs Vertex AI, and Chrome Web Store user-data policy wording were not confirmed this session.
- No specific legal guidance (GDPR, BIPA, etc.) was researched.

## 8. Hybrid designs: on-device classifiers + events/summaries vs raw media streaming

### Takeaway
Hybrid is the more practical default for an extension. On-device YAMNet (sound events) and MediaPipe Pose (posture and stillness) would send compact JSON events to a cheap text model (Claude Haiku 5.5 or Gemini Flash-Lite) through the schema-validated path. This keeps camera pixels on the device, avoids Gemini Live's session-limit mechanics, and costs a fraction of a cent per session. Raw Live streaming adds natural voice barge-in and genuine "seeing", at the price of complexity, privacy exposure and per-minute cost.

### Cited Findings
- Claude Haiku 5.5 text input costs $0.10/1M (cache hits $0.01/1M) and output $0.50/1M. Gemini 3.5 Flash-Lite costs $0.30 / $2.50. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing); [Gemini pricing](https://aistudio.google.com/docs/pricing)
- Gemini Live audio+video sessions require compression and resumption (2-min A/V cap, ~10-min connections) and close after 120 s of client inactivity. — [Live session management](https://aistudio.google.com/docs/live-session)
- Claude structured outputs give schema-constrained JSON, which suits event-in, instruction-out turns. — [Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

### Inferences
- **Pros of hybrid:**
  - Privacy: no raw video leaves the device.
  - Cost: events are tens of tokens.
  - Robustness: plain HTTPS request and response, no long-lived WebSocket or token-expiry choreography.
  - Fits the owner's JSON-schema, validate and retry, and two-model benchmark requirements directly. It is model-agnostic, so it works with both Claude and Gemini.
  - Works within MV3 offscreen limits.
- **Cons of hybrid:**
  - The model never sees nuance the classifiers miss (facial tension, etc.).
  - Classifier accuracy and latency become your problem.
  - Voice output still needs TTS (browser `speechSynthesis` is free but lower quality; cloud TTS adds cost and latency).
  - Speech understanding still needs STT if the user talks.
- **Pros of raw Live streaming:**
  - Lowest-latency natural conversation.
  - Built-in VAD, barge-in and proactive audio.
  - The model can comment on anything visible or audible.
- **Cons of raw Live streaming:**
  - Gemini only (Claude has no equivalent).
  - No documented schema mode in Live.
  - Session limits and inactivity timeouts.
  - Per-minute cost at least 10x the hybrid.
  - Heavier privacy disclosure.
- A pragmatic staged roadmap:
  1. Hybrid events plus Claude/Gemini text with schema and TTS. This runs the benchmark.
  2. An optional "live voice" mode on Gemini Live, audio-only, with structured actions via function calls.
  3. Opt-in low-FPS video only if pilots show real value.

### Gaps
- Current (2026) versions, model sizes, licensing and in-browser performance of YAMNet (TF.js) and MediaPipe Tasks Pose, and whether they run under MV3 CSP (WASM `wasm-unsafe-eval`), were not researched this session.
- No published case study of a meditation or wellness app using either architecture was found.
