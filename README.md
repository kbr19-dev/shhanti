<div align="center">

<img src="icons/icon128.png" width="88" alt="Shhanti icon">

# Shhanti

**Meditate with the noise, not against it.**

A Chrome extension with a spoken meditation guide that listens to your room.<br>
When a dog barks, a phone rings or the doorbell goes, the guide notices it too<br>
and helps you meet the sound calmly. You don't need a silent room to practise.

Chrome 116+ · Manifest V3 · Version 1.5.1 · Sound recognition runs on your computer, and meditation never records or sends anything

</div>


![A session in progress on the dusk screen. A dog barks, and the guide says: "A dog barking in the distance… let it be part of the background."](docs/images/05-noise-line.jpg)

## Videos

| Walkthrough (3 min) | Validate AI models (44 s) |
|---|---|
| [![Watch the walkthrough on YouTube](docs/images/video-walkthrough.jpg)](https://youtu.be/hQEWSePxFJ8) | [![Watch the Validate AI models video on YouTube](docs/images/video-promo-validate.jpg)](https://youtu.be/VqNsnbGPgYI) |
| The whole app, narrated by Monika: where it started, the check-in and Settings, a real 10-minute session with a dog and a snorer, and the Validate AI models page. | YAMNet on the laptop and two Gemini models hear the same six clips, side by side, and the results go into a table. |

The first version of Shhanti, before the redesign, is [on YouTube too](https://www.youtube.com/watch?v=QToNinfXrlU).

## Why Shhanti?

Most meditation apps assume a quiet room. Real rooms have traffic, neighbours, pressure cookers, doorbells and phones. Usually a noise breaks the practice: you get annoyed, lose the thread, or give up.

Shhanti turns that around. It recognises everyday sounds as they happen, on your own computer, and the guide works them into the practice: *"Birds outside… let them be part of the background."* If something needs you, like the doorbell or your phone, it stops mid-sentence and lets you choose whether to go.

## What it does

- **A spoken guide with captions.** Short daily sessions with a calm voice (Monika, built in), a breathing orb, a progress ring and a singing-bowl bell at the start and end.
- **Listens to the room.** A sound model on your computer recognises 521 kinds of sound, twice a second. Shhanti groups 307 of them into 45 named sounds in six groups: Animals, Traffic, Household, Voices, Weather and Interruptions.
- **Starts with a sound check.** For the first 15 seconds the guide listens and names what it hears, so you start by accepting the room as it is.
- **Works sounds into the practice.** Everyday sounds get a gentle line once the guide finishes its sentence. Loud, sudden sounds and interruptions cut in straight away, and the cut sentence is said again afterwards.
- **Handles real interruptions.** For a doorbell, knock, phone, crying baby, siren or alarm, it names the sound and offers an **I need to go** button. A smoke or fire alarm stops the session within about 3 seconds.
- **A 5-day course, then more.** *Foundation* teaches one skill a day over 5 days. Finishing it on 5 consecutive days earns a certificate and unlocks *Flow*, with shorter cues and longer silences.
- **Shapes each session to you.** Your goal (Calm, Focus, Work stress, Restless mind) changes what the guide says, and if you feel unsettled it begins with three slow breaths.
- **Says as much as you want.** Choose how often everyday sounds are mentioned (Often, Balanced or Rarely), and set the voice's speed and pause length.
- **A silent timer.** No voice, just bells: one to begin, optional bells every 2 to 15 minutes, and one to end. Doorbells and phones still show **I need to go**.
- **Validate AI models (testing and R&D, not part of the meditation).** A separate page, opened from Settings, runs 68 fixed public sound clips through the on-device model and two Gemini models with your own free Gemini key: the replies stream in, every reply is checked against a JSON schema (with one retry that includes the errors), and a baseline table records success, valid-JSON rate and latency. Sessions never use it.
- **Workday bells.** Optional gentle reminders during working hours ("One breath, right here."), with a 1-minute sit one click away. Set them up in **Settings → Workday bells**.
- **Private by design.** On the free path, the microphone audio never leaves your computer and is never saved. Only the names and times of sounds go into your session history, which stays in your browser.

## A session, step by step

### 1. Welcome tour and check-in

On first launch, a one-minute tour explains the idea and asks for the microphone, then opens **Settings**, where every setting is chosen once (none is preset) before the first session. Each day after that starts at the check-in: today's course day, your streak, a goal, a length (10, 15 or 20 minutes), an optional background sound, and how settled you feel.

| Welcome tour | Check-in |
|---|---|
| ![Welcome tour, step 1 of 7: "Welcome to Shhanti. Meditation that works with the noise around you."](docs/images/01-welcome-tour.jpg) | ![Check-in for Day 1, Arriving, with Calm selected, 10 minutes, and background sound Off](docs/images/03-check-in.jpg) |

![Settings, Voice and captions: Monika's voice, speed, pauses, captions and full screen. The list on the left shows Voice and captions, Listening to the room, Workday bells, and Tour and help](docs/images/09-settings.jpg)

### 2. The sound check

After the bell, the guide listens for 15 seconds and names each new sound once (*"Birds outside…"*). The orb counts down, and the **Sounds heard** panel in the corner lists everything noticed. Then the guide explains that it won't mention every sound straight away, but will always tell you about anything that needs your attention.

![The sound check: the orb shows 11 seconds left and the caption reads "A dog barking in the distance…"](docs/images/04-sound-check.jpg)

### 3. Everyday noise becomes part of the practice

A dog, traffic, rain, voices, music next door: the guide waits for its sentence to end, then speaks to the sound and goes back to the breath. Cooldowns stop it from talking too much: 45 seconds before the same group of sounds is mentioned again, and a *silence budget* you choose on the check-in screen. **Balanced** (the default) allows a line at most every 45 seconds and about one per 2.5 minutes of session (4 in 10 minutes); **Rarely** halves that; **Often** keeps the original rules (a line every 30 seconds, no limit). Flow says less, and Foundation Day 5 a little more. If the same sound returns within the 45 seconds, it says one short line (*"Barking again… let it be."*).

![The guide responds to a dog barking: "A dog barking in the distance… let it be part of the background."](docs/images/05-noise-line.jpg)

### 4. Interruptions: you decide

When the phone rings, the guide stops mid-sentence, names the sound, and offers **I need to go** at the top of the screen. Ignore it and the session carries on, starting again from the sentence that was cut. The third interruption ends the session kindly.

![A phone rings. The guide says "A phone is ringing. If you need to take the call, press I need to go. If not, let it ring, and stay with your breath." The I need to go button is at the top](docs/images/06-interruption.jpg)

### 5. Results, streaks and certificates

At the end you say how you feel now, and see your minutes, streak, the sounds you sat with, and your mood before and after. Five consecutive Foundation days earn **Foundation Certified**, which unlocks Flow. You can add your name and save the certificate as an image.

| Session complete | Certificate |
|---|---|
| ![Session complete: "Well done." Day 5 is done and Foundation Certified is earned, with a View your certificate button. On the right: how settled you feel now, what helped, and the session's minutes and streak](docs/images/07-complete.jpg) | ![The Foundation Certified certificate with the name Asha Rao, listing the five skills of the course](docs/images/08-certificate.jpg) |

### The toolbar popup

<table>
<tr>
<td width="300"><img src="docs/images/02-popup.jpg" width="280" alt="The popup: Flow, Day 1 of 7, the course bar, the streak, the Foundation Certified badge, a Meditate button and Settings"></td>
<td>

Click the Shhanti icon in the toolbar to see:

- your level (Foundation or Flow) and today's course day
- the course bar, with each day's skill (Foundation) or day number (Flow)
- your streak, and any certificates earned
- two buttons: **Meditate** (into the meditation room) and **Settings**

</td>
</tr>
</table>

## Validate AI models (testing and R&D)

A separate page, opened from **Settings**, for the project's research: how well does each model name a sound? It sends a fixed set of public sound clips (ESC-50) to YAMNet on your computer and to two Gemini models you choose, through your own Gemini key. Meditation never uses it.

- Each clip's answers appear side by side as they arrive: YAMNet's in a few milliseconds, each Gemini reply as it streams in.
- Every Gemini reply is checked against a JSON schema. A reply that fails gets one retry, with the errors sent back.
- Each model gets 20 seconds per clip. A model that hasn't answered by then is marked "no answer in 20 s", so one slow model can't hold up the run.
- The results go into a clip-by-clip table and a baseline table: success, valid-JSON rate and latency for each model.

| Live replies | Clip by clip |
|---|---|
| ![Clip 1, a dog barking. YAMNet answered in 34 ms with Dog 0.89. gemini-3.8-flash is still waiting for its first text. gemini-3.5-flash-lite streamed valid JSON, "dog barking", in 5.2 s](docs/images/10-validate-replies.jpg) | ![The clip-by-clip table for six clips. YAMNet got all six right. gemini-3.8-flash gave no answer within 20 s on any clip. gemini-3.5-flash-lite got four right, hearing a siren for the rooster and a baby crying for the cat](docs/images/11-validate-table.jpg) |

In this run, gemini-3.8-flash never started replying within the 20 seconds, which is the kind of thing the page is there to show.

## How it listens

```mermaid
flowchart TD
  A[Microphone] --> B[Audio worklet<br/>1 s of sound every 0.5 s]
  B --> C[YAMNet sound model<br/>521 sound types, on device]
  C --> D[Sound groups<br/>Animals, Traffic, Household,<br/>Voices, Weather, Interruptions]
  D --> E{What should<br/>the guide do?}
  E -->|everyday sound| F[Wait for the sentence to end,<br/>then a gentle line]
  E -->|interruption or loud, sudden sound| G[Cut in, respond,<br/>then repeat the sentence]
  E -->|smoke alarm or far too noisy| H[Stop the session kindly]
```

| What it hears | Examples | What the guide does |
|---|---|---|
| Everyday sounds | birds, traffic, rain, voices, music, the TV | Finishes its sentence, then works the sound in. Cooldowns keep it from over-talking. |
| Loud, sudden sounds (the model is at least 50% sure) | a dog barking, a horn, a bang, crackers, thunder, construction, a pressure-cooker whistle | Cuts its sentence short, responds, takes a breath, and says the sentence again. |
| Interruptions | doorbell, knock, phone, crying baby, siren, alarms | Names it and offers **I need to go**. The third time, the session stops. |
| Smoke or fire alarm | an alarm that keeps sounding | *"Please check that you're safe."* The session stops within about 3 seconds. |
| Too much noise | 6 sounds in 3 minutes, or loud for over a minute | Stops the session kindly. A stopped session doesn't count toward the streak. |

The background sounds (Rain, Ocean waves, Brown noise, Singing bowl) dip under the voice. While one plays, the sounds it makes itself, such as rain for Rain, are ignored, so the guide never responds to its own background.

## The course

**Foundation:** 5 days, one skill each, in 10, 15 or 20 minutes.

| Day | Skill | What you practise |
|---|---|---|
| 1 | Arriving | Posture, noticing the natural breath |
| 2 | Counting breaths | Count each out-breath from 1 to 10, then start again |
| 3 | Slow breathing | In for 4, out for 6, with the orb keeping the rhythm |
| 4 | Body scan | Head to toe, breathing into tense spots |
| 5 | Sounds as practice | Label a sound "hearing", then return to the breath |

**Flow** (15, 20 or 25 minutes) unlocks with Foundation Certified. It uses short cues, long silences and soft rain underneath. Seven consecutive Flow days earn **Flow Certified**.

A day counts when you complete one full session. A missed day resets the streak (*"Beginning again is part of the practice."*), but the course carries on from where you were, and certificates are never taken away.

## Privacy

- The microphone audio is analysed in memory on your computer. It is **never recorded, saved or sent anywhere**. Only the names and times of sounds noticed are kept in the session history.
- The microphone is on only during a session, or during the microphone test in Settings.
- Settings, history and certificates stay in this browser (`chrome.storage.local`).
- The permissions are `storage`, `alarms` and `offscreen` (the workday bells, and the hidden page that plays their sound), plus the microphone prompt Chrome shows you. `notifications` is optional: Chrome asks for it only if you turn on workday bells. There are no host permissions, no content scripts, and no tracking.
- **Meditation never sends anything. Only the Validate AI models page does, when you run it:** its own public clips (ESC-50) and fixed instructions go to two Gemini models through the user's own Gemini API key. Nothing from the room, the history or the settings is sent.
- The key is stored only in this browser, apart from the settings, is used only by that page, and is sent only to Google's Gemini API (in a request header, never in a web address). On a free key Google may use what it receives to improve its products; a key with billing turned on keeps it out of that.
- The sound model and its runtime are bundled, because Manifest V3 doesn't allow downloading code. Nothing is fetched while you meditate.
- Apart from the Validate AI models page, only two things can use the internet: the help-video link (when set), and computer voices marked "(online)" if you choose one. The app tells you about each. The built-in Monika voice plays from inside the extension.

## Install

**From the zip**

1. Download `shhanti.zip` from the [latest release](https://github.com/kbr19-dev/shhanti/releases/latest) and unzip it. You get a folder called `shhanti`.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `shhanti` folder (the one containing `manifest.json`).
4. Pin **Shhanti** from the puzzle-piece menu, click its icon, then **Go to the meditation room**.
5. When Chrome asks *"Shhanti wants to use your microphone"*, choose **Allow**.

**From this repository:** clone it and load the repository folder itself with **Load unpacked**. It has `manifest.json` at the top.

The extension is about 28 MB, because the sound model, the background sounds and the voice clips are all bundled, so it also works offline (about 6.5 MB of that is the Validate AI models page's sound clips).

## Voices

**Monika**, a calm Indian English meditation voice made with ElevenLabs, is built in and is the default. Every one of the 616 sentences the guide can say is a short audio clip inside the extension, so it sounds the same on every computer and works offline. Monika is the only voice: on the **Settings** page (the button at the top right of the check-in screen, or **Settings** in the toolbar popup) you choose her speed and pauses. A sentence without a clip yet is said by the computer's own voice, so nothing goes silent.

## Built with

- **Plain JavaScript, HTML and CSS.** No framework, no build step for the extension itself.
- **[MediaPipe Tasks Audio](https://www.npmjs.com/package/@mediapipe/tasks-audio) 0.10.21** (WebAssembly), running **YAMNet**, Google's audio event classifier trained on AudioSet. Both are bundled and both are Apache 2.0 (see [`vendor/README.md`](vendor/README.md)).
- **AudioWorklet** for microphone capture, and the **Web Audio API** for the bell, background mixing and voice playback.
- **ElevenLabs** for the voice clips. They are generated once by `dev/make-voice.mjs` and shipped as Opus files.
- Background sounds generated from noise and sine waves by `dev/make-ambient.py`, so there are no third-party rights in them (see [`sounds/README.md`](sounds/README.md)).

## Project layout

```
manifest.json         Manifest V3: "storage", "alarms" and "offscreen" (optional "notifications"), and 'wasm-unsafe-eval' so the sound model can run
popup.html            toolbar popup
room.html             meditation room: welcome tour, check-in, session, results
validate.html         Validate AI models (testing and R&D): the fixed clips through YAMNet and two Gemini models
benchmark/            the 68 fixed clips (ESC-50) and their credits, for validate.html
certificate.html      certificates: drawn on a canvas, optional name, save as PNG
js/room.js            screens and the session lifecycle
js/player.js          plays a script: speech, pauses, flexible rests, breath cues
js/library.js         builds a session from script parts for the chosen day, goal and length
js/listener.js        microphone capture (AudioWorklet), 1-second windows every 0.5 s
js/classifier.js      MediaPipe audio classifier with the bundled YAMNet model
js/sounds.js          YAMNet labels → the six sound groups, and when a sound counts
js/embrace.js         what the guide does about each sound: interruptions, cut-ins, cooldowns, noise lines
js/listening.js       microphone permission, listening indicator, Sounds heard panel
js/voice.js           built-in voice clips, with the computer's voices as a fallback
js/progress.js        streaks, certificates and the Flow unlock
js/store.js           settings and history (chrome.storage.local)
js/service-worker.js  workday bells (chrome.alarms + optional notifications)
js/offscreen.js       plays the workday bell's sound (offscreen.html; a service worker has no audio)
js/validate.js        the Validate AI models page: runs, live replies, the schema self-test, results
js/live.js            the Gemini key (validate page only): checking it with Google, and the key form
js/sound-ids.js       the 54 sound labels shared by YAMNet and Gemini
js/sound-compare.js   one clip to YAMNet and two Gemini models: streaming, JSON check, one retry
js/scorecard.js       the validate page's scores: accuracy, valid JSON, speed, export
data/                 the Foundation and Flow scripts, and the noise lines
sounds/               the four background sounds (Ogg Vorbis)
voice/                built-in voices: voice/monika/ holds the clips and clips.json
vendor/, models/      MediaPipe runtime and yamnet.tflite
dev/                  build and maintenance scripts (not included in shhanti.zip)
docs/                 the full guide, and this page's screenshots
```

## Building

```bash
bash dev/build.sh
```

This packages the extension as `shhanti.zip` next to the repository folder, leaving out `dev/`, `docs/`, `reports/`, `research_notes/` and `SCRIPTS.md`. It also makes `shhanti-test.zip`, a test build with developer tools in the meditation room (`room.html?dev`): it installs beside the release as "Shhanti (test build)" and keeps its own data. It needs `zip` and runs on macOS and Linux.

Other scripts:

- `node dev/check-scripts.mjs` checks that every session fits its time, using the voice's real clip lengths.
- `node dev/export-scripts.mjs` rewrites [`SCRIPTS.md`](SCRIPTS.md), the full text of everything the guide can say.
- `node dev/make-voice.mjs` makes the voice clips. It needs `ELEVENLABS_API_KEY`, which is never written into the extension.
- `python3 dev/make-ambient.py` remakes the background sounds.
- `python3 dev/video/promo.py` and `python3 dev/video/long.py` render the two videos from screen recordings (GStreamer and Pillow); `python3 dev/video/make-vo.py` makes the walkthrough's narration with ElevenLabs, and `python3 dev/video/readme_shots.py <url>` takes this page's screenshots from the test build in headless Chrome.
- `python3 dev/benchmark/make-benchmark.py <download-folder>` rebuilds the benchmark: 68 clips (34 sounds × 2) from the public ESC-50 dataset, CC0 and CC-BY recordings only, written to `benchmark/` and credited in [`benchmark/CREDITS.md`](benchmark/CREDITS.md). The Validate AI models page (`validate.html`, in *Settings*) runs them through YAMNet and two Gemini models.

The [full guide](docs/GUIDE.md) covers every feature in detail, microphone troubleshooting and voices.

## A note on wellbeing

Shhanti is a meditation practice tool. It is not therapy or medical care, and it doesn't give health advice.
