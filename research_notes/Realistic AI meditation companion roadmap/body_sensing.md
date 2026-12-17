# Body and State Sensing for a Browser Meditation Guide (webcam, microphone, wearables), as of Dec 2026

Scope note: researched for Shhanti (Chrome MV3 extension, Chrome 116+, already runs MediaPipe Tasks Audio + YAMNet on-device). Research budget was limited (~20 tool calls), so some sub-questions rest on one or two sources; gaps are flagged explicitly. "Background knowledge" items in Inferences were not re-verified this session and should be checked before being stated as fact.

## 1. Breathing rate from webcam and from microphone

### Takeaway
Under lab conditions (seated, still, well-lit, facing the camera) a laptop webcam can measure breathing rate with MAE well under 1 breath/min, and close-range microphones do similarly well. These results come from small, controlled studies. Real-world accuracy (loose clothing, low light, moving, room noise, laptop mic ~50 cm away) is much worse and poorly characterised, so this is "feasible prototype / research-grade", not "reliable today".

### Cited Findings
- Massaroni et al., Sensors 2019: built-in MacBook Pro iSight webcam (1280x720, 30 Hz), pixel-intensity changes in an ROI around the jugular notch (not optical flow), bandpass 0.05-2 Hz, compared with a nasal pressure cannula. 12 healthy adults, seated and still at ~1.2 m, stable indoor lighting. Bias -0.01 breaths/min, limits of agreement ±1.02 breaths/min, overall MAE 0.39 breaths/min across 414 breaths; slim-fit t-shirt LoA ±0.98 vs loose-fit ±1.07; female LoA ±0.73 vs male ±1.22. Simulated fast breathing (2 subjects) MAE 1.05 and 0.48. Limits: 12 subjects only, one distance, semi-automatic ROI (user clicks a pixel), offline processing, "undesired subject motion is not yet addressed" — [Massaroni et al. 2019, PMC6631485](https://pmc.ncbi.nlm.nih.gov/articles/PMC6631485)
- A Dec 2025 arXiv preprint ("A Robust Camera-based Method for Breath Rate Measurement") reports average MAE 0.57 breaths/min and cites earlier camera methods at 1.12 and 2.10 breaths/min in daylight (some tested on a phantom). Preprint, not peer-reviewed — [arXiv 2512.03827](https://arxiv.org/html/2512.03827v1)
- Smartphone-camera face + upper-torso video, 50 participants including people with chronic respiratory disease: MAE 0.78 ± 0.61 breaths/min (medRxiv preprint) — [medRxiv 2021.03.08.21252408](https://medrxiv.org/content/10.1101/2021.03.08.21252408v1.full)
- Microphone near the nose (phone or headset, ~30 cm still workable), 6-90 breaths/min: median error under 1%, but doubling errors at high rates with nasal congestion — [IEEE 7273825](https://ieeexplore.ieee.org/document/7273825)
- Phone microphone on the neck (tracheal sounds) vs spirometry: bias ~0.1 breaths/min, limits of agreement ~±1.5 — [PMC4179049](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4179049/)
- In uncontrolled everyday use (BreathTrack), acoustic breathing-rate RMSE was 4.1 breaths/min over 25 trials — [par.nsf.gov 10301951](https://par.nsf.gov/servlets/purl/10301951)
- Near-field earbuds (AirPods-type) used for post-exercise breathing rate; ground truth was manual counting (weak reference) — [arXiv 2107.14028](https://ar5iv.labs.arxiv.org/html/2107.14028)
- YAMNet has a "Breathing" class (index 36) plus Gasp, Pant, Snort, Sniff, Wheeze, Snoring — it labels the presence of breath sounds, not rate — [YAMNet class map](https://raw.githubusercontent.com/tensorflow/models/master/research/audioset/yamnet/yamnet_class_map.csv)

### Inferences
- The meditation setting helps: the user is seated and fairly still, which matches the lab conditions. Quiet meditation breathing is often slow (roughly 4-10 breaths/min), and breath sounds are faint. A laptop mic at arm's length probably won't capture breath sounds reliably unless the user wears a headset or earbud mic. Camera chest/shoulder motion is the more promising channel.
- A practical browser approach: MediaPipe Pose shoulder landmarks or a chest ROI just below the face landmarks, then optical-flow or intensity signal, then bandpass and peak counting, all on-device. Show it as an approximate "breath pacing" cue (e.g. "your breathing has slowed"), not as a clinical number.
- Low light will raise sensor noise, and dark or loose clothing will weaken the signal. None of the sources quantified low-light performance.

### Gaps
- No peer-reviewed study found of webcam breathing rate in low light, with blankets/shawls, or with an automatic ROI in a real browser.
- No study found measuring laptop-built-in-mic breathing rate at typical laptop distance in a quiet room.
- No browser-specific open-source respiration library found and evaluated.

## 2. Remote photoplethysmography (rPPG): heart rate and HRV from a webcam

### Takeaway
On clean, still, well-lit datasets, webcam heart rate reaches about 1-4 bpm MAE (classic POS/CHROM about 4 bpm with no training, neural models about 1-1.5 bpm in-domain). Accuracy collapses to 12-17 bpm MAE on harder mobile data with darker skin, low light, motion and talking. HRV (RMSSD) from webcam is much less reliable than heart rate. Treat heart rate as "experimental, still user, good light" and HRV as research-only. Any heart or HRV claim invites medical-device scrutiny.

### Cited Findings
- rPPG-Toolbox benchmark (Liu et al., NeurIPS 2023 Datasets track), video-level HR MAE in bpm:
  - Unsupervised POS: PURE 3.67, UBFC-rPPG 4.00, UBFC-Phys 4.51, MMPD 12.36. CHROM: 5.77 / 3.98 / 4.49 / 13.66. GREEN: 10.09 / 19.81 / 13.55 / 21.68. ICA: 4.77 / 14.70 / 10.03 / 18.60.
  - Supervised, cross-dataset (trained on PURE, tested on UBFC-rPPG): PhysNet 0.98, DeepPhys 1.21, TS-CAN 1.29, PhysFormer 1.44, EfficientPhys-C 2.07. Trained on UBFC-rPPG and tested on PURE: TS-CAN 3.69, EfficientPhys-C 5.47, DeepPhys 5.54, PhysNet 8.06, PhysFormer 12.92. Every model scores about 9.5-17.5 on MMPD.
  — [rPPG-Toolbox paper, arXiv 2210.00716](https://arxiv.org/pdf/2210.00716v3.pdf)
- Dataset conditions (same source): UBFC-rPPG uses a Logitech C920 webcam, 640x480 at 30 Hz, uncompressed, ~1 m away, natural plus artificial indoor light, pulse-oximeter reference. PURE has 10 subjects (8 male), 640x480, ~1.1 m, window light, six motion conditions. MMPD has 660 one-minute phone videos compressed to 320x240, Fitzpatrick skin types 3-6, four lighting conditions (LED-low, LED-high, incandescent, natural), and stationary, head-rotation, talking and walking tasks — [arXiv 2210.00716](https://arxiv.org/pdf/2210.00716v3.pdf)
- The same paper warns of performance gaps by skin tone and lighting — [arXiv 2210.00716](https://arxiv.org/pdf/2210.00716v3.pdf)
- Baseline for context: always predicting 75 bpm gives MAE 17.6 on PURE and 13.7 on UBFC-rPPG. MMPD results of ~12-17 bpm are therefore barely better than guessing — [PhysBench, arXiv 2305.04161](https://ar5iv.labs.arxiv.org/html/2305.04161)
- An ECG-validated test of a commercial rPPG product (Noldus FaceReader) found it overestimated low and underestimated high heart rates; the authors judged its precision unacceptable — [PMC6874325](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6874325/)
- Webcam "HRV" is really pulse-rate variability (PRV). Agreement of rPPG SDNN/RMSSD with a reference improves with longer recordings; pNN50 does not improve — [PMC6953345](https://pmc.ncbi.nlm.nih.gov/articles/PMC6953345)
- Real-time webcam HR/HRV work on UBFC-rPPG treats under ~20 ms RMSSD error as "acceptable", a loose threshold — [Gudi et al., arXiv 1909.01206](https://arxiv.org/pdf/1909.01206); [arXiv 2012.15846](https://arxiv.org/pdf/2012.15846)
- A registered trial comparing smartphone-camera breathing-related HRV with ECG (NCT07922161) had no published results at time of search — [ClinicalTrials.gov NCT07922161](https://clinicaltrials.gov/study/NCT07922161)

### Inferences
- POS and CHROM are a few dozen lines of signal processing on the mean RGB of a face-skin ROI. They are easy to run in-browser on MediaPipe Face Landmarker cheek/forehead regions, need no model download, and have small CPU cost. Neural models (TS-CAN, EfficientPhys) could be exported to ONNX or TF.js, but none of the sources benchmarked a browser deployment.
- Webcam compression and auto-exposure/white-balance in consumer webcams likely hurt rPPG more than the uncompressed UBFC-rPPG recordings suggest. MMPD (compressed) is probably the more realistic number.
- For meditation, "heart rate trending down over the session" is a plausible soft cue. Live HRV or "coherence" scores from a webcam are not defensible.
- Regulatory (background knowledge, verify): presenting heart rate or HRV for diagnosis or treatment would make the product a medical device (FDA SaMD; EU MDR). FDA's general-wellness policy covers low-risk relaxation and stress-management claims without disease claims. Keep copy to "wellness" and "approximate".

### Gaps
- No maintained, evaluated open-source browser (JS/WASM) rPPG library with published accuracy was found in this session.
- No published webcam rPPG RMSSD-vs-ECG error figure with clear conditions was found.
- Regulatory guidance texts (FDA general wellness guidance, EU MDR Rule 11) were not fetched this session.

## 3. Posture, fidgeting/stillness, eyes, drowsiness, facial expression and emotion

### Takeaway
MediaPipe Face Landmarker (478 landmarks plus 52 blendshapes, including eyeBlinkLeft/Right) and Pose run in the browser today. They give reliable geometric signals: head tilt, shoulder slump, motion energy (stillness vs fidgeting), and eyes open or closed. Drowsiness detection from eye closure works in driving-style datasets at roughly 87-89% accuracy. Inferring emotions from faces is scientifically contested and legally sensitive. Use observable states ("eyes have been open for 30 s", "head dropping"), not emotion labels.

### Cited Findings
- MediaPipe Face Landmarker outputs 52 blendshape scores. Left/Right blendshapes refer to the subject's face, so mirroring the webcam image swaps them — [MediaPipe Face Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)
- MediaPipe blendshapes fed into a dual-attention hierarchical BiLSTM for driver drowsiness on UTA-RLDD: 86.90% window-level accuracy, 88.89% video-level, 91.14% sensitivity on critical windows. eyeBlink was the main indicator of microsleeps and eye-closure duration — [CMS Conferences 2026, 978-1-964867-80-9_7](https://openaccess.cms-conferences.org/publications/book/978-1-964867-80-9/article/978-1-964867-80-9_7)
- MediaPipe Face Mesh plus Eye Aspect Ratio (EAR) for real-time webcam drowsiness detection; the abstract claims high accuracy but gives no numbers — [arXiv 2511.13618](https://arxiv.org/pdf/2511.13618)
- Barrett et al. 2019 (Psychological Science in the Public Interest 20(1):1-68): facial movements are "not universally diagnostic" of emotions. The same expression (e.g. a smile) can mean different things. The authors argue against inferring emotion from faces in industry, education and medicine and recommend neutral terms like "facial configuration" — [PMC6640856](https://pmc.ncbi.nlm.nih.gov/articles/PMC6640856); [APS summary](https://www.psychologicalscience.org/publications/emotional-expressions-reconsidered-challenges-to-inferring-emotion-from-human-facial-movements.html)
- Critics agree facial expressions carry meaning, just not a one-to-one mapping to six basic emotions — [APA Monitor 2020](https://www.apa.org/monitor/2020/10/behind-smile)

### Inferences
- Signals that are reasonably robust in a browser now:
  - Eyes closed vs open, from the eyeBlink blendshapes or EAR, with a per-user threshold calibrated at session start.
  - Head nodding or falling forward, from head pitch, as a drowsiness cue (meditators often have eyes closed, so eye closure alone cannot mean drowsiness).
  - Gross stillness or fidgeting, from frame-to-frame landmark displacement energy.
  - Upright vs slouched, from the shoulder-ear vertical distance or neck angle vs a calibrated baseline. Laptop webcams often see only head and shoulders, so hip landmarks are unreliable.
- A meditating user's eyes are usually closed, which undercuts EAR-based "sleepiness". Use head-drop, breathing slowing plus loss of posture, or YAMNet "Snoring" as stronger sleep cues.
- Accuracy numbers for posture/slouch classification from a laptop webcam were not found; plan an in-house calibration and validation study.

### Gaps
- No published accuracy benchmark found for MediaPipe Pose slouch or posture classification from a laptop-height webcam.
- No CPU or battery measurements found for MediaPipe Face Landmarker/Pose in Chrome on laptops.
- No study found on eye-closure detection under low light or with glasses for the browser pipeline.

## 4. Voice and sound: sighs, yawns, coughs, speaking, speech emotion

### Takeaway
The YAMNet model Shhanti already runs covers most body sounds relevant to meditation: Breathing, Sigh, Snoring, Cough, Throat clearing, Sneeze, Sniff, Gasp, Pant, Speech, Whispering, Humming, Laughter, Crying, Stomach rumble, Hiccup. It has no "Yawn" class. These are presence/event detections usable today on-device. Speech emotion recognition is research-grade, shares the validity problems of facial emotion recognition, and in the EU counts as biometric emotion recognition.

### Cited Findings
- YAMNet (AudioSet) body-related classes and indices: Speech 0, Whispering 12, Laughter 13, Crying/sobbing 19, Sigh 23, Humming 32, Groan 33, Breathing 36, Wheeze 37, Snoring 38, Gasp 39, Pant 40, Snort 41, Cough 42, Throat clearing 43, Sneeze 44, Sniff 45, Chewing 49, Stomach rumble 52, Hiccup 54, Heart sounds/heartbeat 59. **No Yawn class** — [YAMNet class map CSV](https://raw.githubusercontent.com/tensorflow/models/master/research/audioset/yamnet/yamnet_class_map.csv)
- Under the EU AI Act, emotion recognition is defined as inference from biometric data, and voice counts. The Commission's guidelines give a call-centre example of tracking anger by voice. The Hungarian DPA ordered a bank to stop voice-based emotion analysis — [FPF analysis](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)

### Inferences
- Yawns could be detected visually instead (Face Landmarker jawOpen blendshape held for more than ~1.5 s, with eyes squinting), or by a small custom audio classifier on top of YAMNet embeddings.
- Sighs and snoring are useful teaching cues: "a deep sigh can be a natural release" and a gentle wake-up on snoring. Accuracy of YAMNet on soft, close-mic sighs in a quiet room is unknown and should be tested; AudioSet labels are noisy.
- "User is speaking" via YAMNet Speech, or a VAD (voice activity detector), is reliable enough to pause guidance.

### Gaps
- No per-class precision/recall found for YAMNet on Sigh, Breathing or Snoring.
- No search was done on current speech-emotion-recognition accuracy; no numbers are given here.

## 5. Wearables: what a Chrome extension can actually access

### Takeaway
Directly, only Bluetooth LE devices that expose open GATT services work, via Web Bluetooth from an extension page (side panel or popup), not the service worker. Standard heart-rate chest straps (Heart Rate Service 0x180D, often with RR intervals, so real HRV) and Muse 2/S EEG headbands (via the community muse-js library) both qualify. Oura, Fitbit/Google and Garmin data is only reachable through their cloud OAuth APIs, with delay and approval hurdles. Apple Health has no web route.

### Cited Findings
- Web Bluetooth heart-rate pattern: `navigator.bluetooth.requestDevice({filters:[{services:['heart_rate']}]})` then `device.gatt.connect()`. Requires a secure context and a user gesture — [Chrome Web Bluetooth docs](https://developer.chrome.com/docs/capabilities/bluetooth?hl=en)
- Web Bluetooth is not exposed in Web Workers. `requestDevice()` needs transient user activation, which implies it can't run in an MV3 service worker — [MDN Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API); [MDN requestDevice](https://developer.mozilla.org/docs/Web/API/Bluetooth/requestDevice)
- Offscreen documents in MV3 expose only chrome.runtime messaging among extension APIs — [Chrome offscreen docs](https://developer.chrome.com/docs/extensions/reference/offscreen)
- For WebHID, Chromium developers note `requestDevice` must be called in an extension page to grant the device to the extension (closest documented analogue) — [blink-dev PSA](https://groups.google.com/a/chromium.org/g/Blink-dev/c/BVeLvYX7oEY)
- muse-js is a Web Bluetooth library for Muse 1/2/S. It streams EEG, and PPG on Muse 2/S only (no PPG on Muse 1/1.5). A newer fork (web-muse) describes muse-js as no longer actively maintained — [muse-js](https://www.github.com/urish/muse-js); [web-muse](https://github.com/itayinbarr/web-muse/)
- Fitbit Web API support ended 30 Sep 2026; the endpoints are being shut off (Google pages give conflicting dates, 30 Oct or 2 Nov 2026) and return HTTP 410. The replacement Google Health API uses Google OAuth, and all its scopes are "Restricted", requiring a privacy/security review — [Google Health API about](https://developers.google.com/health/about); [Google Health newsletter Aug 2026](https://developers.google.com/health/newsletters)
- Oura API v2: personal access tokens deprecated Dec 2025, OAuth2 only. Heart rate at `/v2/usercollection/heartrate`. Reportedly no public raw inter-beat-interval route (community notes). Apps are limited to 10 users before Oura approval. Gen3+ users need an active membership — [Oura API auth docs](https://api.ouraring.com/docs/authentication); [Oura OpenAPI 1.35](https://cloud.ouraring.com/v2/static/json/openapi-1.35.json); [community field notes](https://cdn.jsdelivr.net/npm/oura-hr@1.1.0/OURA-API.md); [Terra blog](https://tryterra.co/blog/oura-api-ai-apps-access-permissions-commercial-restrictions)

### Inferences
- Architecture for Shhanti: do Bluetooth pairing and streaming in the side panel (an extension page with DOM). That page must stay open during the session. If the extension also uses an offscreen document for audio, the BLE connection probably still has to live in the visible extension page.
- Of the options, a BLE chest strap is the best accuracy-per-effort sensor for real HRV and breathing-linked heart-rate changes during meditation. It beats webcam rPPG by a wide margin.
- Background knowledge (verify): Apple HealthKit is only reachable from native iOS/watchOS apps (no web or REST API), so an extension would need a companion iOS app relaying data. Google Health Connect is an on-device Android API with no web access. Garmin's Health API needs business approval in the Garmin Connect Developer Program and delivers data after sync, not live. Garmin and Apple Watch do not broadcast standard BLE heart rate by default, though some Garmin watches have an optional "broadcast heart rate" mode.
- Cloud wearable APIs (Oura, Google Health, Garmin) deliver data after sync, so they suit "how did you sleep / readiness" context before a session, not live teaching.

### Gaps
- Garmin Health API access terms and Apple HealthKit web limits were not verified in this session.
- No source confirmed whether Web Bluetooth works inside a Chrome side panel specifically (inferred from extension-page rules).

## 6. On-device vs cloud: browser-runnable models and their cost

### Takeaway
Everything needed for sensing (MediaPipe Face/Pose/Holistic, YAMNet, classic rPPG and respiration signal processing) runs on-device in Chrome today via WASM/WebGL/WebGPU. Chrome's built-in Gemini Nano Prompt API accepts image and audio input in extensions from Chrome 138. It has heavy hardware requirements (more than 4 GB VRAM, 16 GB RAM, 22 GB free disk; audio requires a GPU) and outputs only text. It suits occasional "describe this frame or audio clip" reasoning, not continuous per-frame sensing. Shhanti's Chrome 116+ floor would need raising to use it.

### Cited Findings
- Prompt API in Chrome Extensions: available from Chrome 138 (web pages Chrome 148). Inputs are text, image (HTMLImageElement, Canvas, Blob…) and audio (AudioBuffer, ArrayBuffer, Blob); output is text only. Audio input requires a GPU — [Chrome Prompt API for extensions](https://developer.chrome.com/docs/extensions/ai/prompt-api)
- Requirements: Windows 10/11, macOS 13+, Linux, or ChromeOS on Chromebook Plus; GPU with more than 4 GB VRAM; 4+ CPU cores with 16 GB+ RAM; at least 22 GB free on the profile volume (the model is deleted if free space drops below 10 GB); unmetered network for the first download. Not on Android/iOS — [Chrome Prompt API for extensions](https://developer.chrome.com/docs/extensions/ai/prompt-api)
- Chrome states that no data is sent to Google or third parties when using the built-in model — [Chrome Prompt API for extensions](https://developer.chrome.com/docs/extensions/ai/prompt-api)
- The context window is per-session (`session.contextWindow`); old turns drop on overflow; no documented audio-length limit — [Chrome Prompt API for extensions](https://developer.chrome.com/docs/extensions/ai/prompt-api)
- MediaPipe Face Landmarker provides landmarks plus 52 blendshapes for the web — [MediaPipe Face Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)

### Inferences
- Suggested split: continuous lightweight signals (landmarks at reduced FPS, e.g. 5-10 fps; YAMNet at ~1 Hz; rPPG/respiration DSP) run locally. Gemini Nano (where available) turns aggregated numeric features into natural-language teaching ("your shoulders have risen over the last two minutes"). Sending summarised features, not raw frames, keeps the LLM call cheap and private.
- Lowering camera FPS and resolution, and running only Face Landmarker (not full Holistic), are the main levers for laptop battery and heat.
- Sending video or audio to a cloud model would break Shhanti's "audio never leaves the computer" promise and trigger heavier legal duties (see section 7).

### Gaps
- No measured CPU, GPU or battery figures found for MediaPipe vision tasks, TF.js, ONNX Runtime Web/WebGPU or Gemini Nano multimodal on typical laptops. This needs in-house profiling.
- No accuracy evaluation found of Gemini Nano on image or audio understanding for body-state tasks.
- Release status (stable vs flag/origin trial) of multimodal input specifically was not clear from the docs page.

## 7. Privacy and law: camera and biometric data in wellness apps

### Takeaway
Keeping all processing on-device is the strongest privacy position and should be stated precisely in consent copy. Under the EU AI Act, inferring emotions from face or voice is banned in workplaces and education (since Feb 2025) and high-risk elsewhere. Detecting physical states such as fatigue, posture or eye closure is not emotion recognition. Shhanti should avoid emotion labels, especially for corporate-wellness or school deployments. Heart rate, breathing and face data are likely "health" and/or "biometric" special-category data under GDPR if processed by the controller. India's DPDP Rules (notified Nov 2025, 18-month phase-in) require purpose-specific notice and consent.

### Cited Findings
- AI Act definition (Art. 3(39)): emotion recognition means "identifying or inferring emotions or intentions of natural persons" based on biometric data. Biometric data (Art. 3(34)) covers "physical, physiological or behavioural characteristics" — [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)
- Physical states are excluded: "physical states, such as pain or fatigue, are not included." Fatigue detection for pilots and drivers is explicitly outside. Detecting a smile or frown is not covered unless used to infer emotion. Text-based emotion inference is outside the ban — [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/); [CMS](https://cms.law/en/gbr/legal-updates/eu-commission-issues-guidelines-on-prohibited-ai-practices-part-ii)
- Art. 5(1)(f) bans emotion inference in workplaces and education. "Workplace" is read broadly, including home working and recruitment. The medical/safety exception is narrow, covering only CE-marked medical devices, and "does not extend to general well-being monitoring, such as stress or burnout detection" — [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)
- Emotion recognition outside workplaces and education is high-risk under Annex III 1(c) — [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)
- Commentators disagree on whether the ban reaches intention inference (Freshfields says the guidelines include it; FPF reads it as excluded). Commission guidelines are non-binding; personal use with no employment effect falls outside — [Freshfields](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/eu-ai-act-unpacked-25-european-commission-releases-critical-ai-act-implementati-102kfql); [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)
- Commission guidelines' examples: a call centre using webcams and voice to track employee anger; a school using emotion recognition to gauge student interest/attention — [WSGR](https://www.wsgr.com/en/insights/eu-commission-issues-guidelines-on-prohibited-ai-practices-under-eu-ai-act.html)
- India DPDP Rules 2025 notified 13/14 Nov 2025 with an 18-month phased rollout; detailed notice/consent duties apply after the transition. Notices must be clear and purpose-specific; verifiable parental consent for children — [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655); [PIB PDF](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf); [YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months); [Mondaq](https://webiis08.mondaq.com/india/data-protection/1775140/from-draft-to-reality-key-changes-in-indias-dpdp-rules-2025)

### Inferences
- GDPR (background knowledge, verify):
  - Art. 9 makes health data and biometric data "for the purpose of uniquely identifying" a person special-category. Explicit consent is the realistic legal basis.
  - Heart rate, breathing and HRV are health data.
  - Face landmarks used only for posture, not identification, are arguably not "biometric" under GDPR's narrower definition, but would be "biometric data" under the AI Act's broader one.
  - Purely local processing, where the developer never receives the data, may mean Shhanti is not a controller for that data at all. That holds only until any telemetry, sync or cloud LLM call happens.
- India DPDP has no separate "sensitive" category (unlike GDPR). Consent and notice obligations apply to all digital personal data, and Shhanti's local-only design would minimise exposure. No source found on biometric treatment under DPDP.
- Consent UX good practice (inference, aligned with the sources):
  - Make camera sensing a separate, opt-in toggle from audio, off by default.
  - Explain in plain words what is computed (posture, eyes open/closed, breathing pace), what is never computed (identity, emotion labels), and that frames are never stored or sent.
  - Show a live camera-on indicator and a one-click pause.
  - Offer a "show me what you see" debug view.
  - Delete derived metrics at session end unless the user saves them.
- Product guardrail: phrase feedback as observation of the body ("your head has tilted forward"), never as emotion attribution ("you look anxious"). This avoids AI Act emotion-recognition scope and the Barrett validity critique, and it suits meditation pedagogy.

### Gaps
- GDPR Arts. 4(14) and 9, EDPB guidance on biometrics, and FDA general-wellness guidance were not fetched this session.
- No source found on how India's DPDP Rules treat biometric or health data specifically.
- AI Act Art. 50 transparency duties for emotion recognition/biometric categorisation were not detailed in the sources reviewed.
