<div align="center">

<img src="icons/icon128.png" width="88" alt="Shhanti icon">

# Shhanti

**Meditate with the noise, not against it.**

A Chrome extension with a spoken meditation guide that listens to your room.<br>
When a dog barks, a phone rings or the doorbell goes, the guide notices it too<br>
and helps you meet the sound calmly. You don't need a silent room to practise.

Chrome 116+ · Manifest V3 · Version 1.2.0 · Sound recognition runs on your computer, and nothing is recorded

</div>

![A session in progress. A dog barks, and the guide says: "A dog barking in the distance… let it be part of the background."](docs/images/05-noise-line.jpg)

## YOUTUBE VIDEO 
### https://www.youtube.com/watch?v=QToNinfXrlU

## Why Shhanti?

Most meditation apps assume a quiet room. Real rooms have traffic, neighbours, pressure cookers, doorbells and phones. Usually a noise breaks the practice: you get annoyed, lose the thread, or give up.

Shhanti turns that around. It recognises everyday sounds as they happen, on your own computer, and the guide works them into the practice: *"Birds outside… let them be part of the background."* If something needs you, like the doorbell or your phone, it stops mid-sentence and lets you choose whether to go.

## Demo videos

<!-- To play the videos inline on GitHub: open a new issue, drag an .mp4 from docs/videos into the comment box (no need to submit), copy the link GitHub inserts, and paste it on its own line here. Both files are under the 10 MB limit for free accounts. -->

| Promo (42 s) | Explainer (2 min 36 s) |
|---|---|
| [![Watch the promo](docs/images/video-promo.jpg)](docs/videos/shhanti-promo.mp4) | [![Watch the explainer](docs/images/video-explainer.jpg)](docs/videos/shhanti-explainer.mp4) |
| A phone rings and a dog barks during a real session. | A full walk-through: check-in, sound check, the practice, interruptions, everyday noise, what it heard, and privacy. |

## What it does

- **A spoken guide with captions.** Short daily sessions with a calm voice (Monika, built in), a breathing orb, a progress ring and a singing-bowl bell at the start and end.
- **Listens to the room.** A sound model on your computer recognises 521 kinds of sound, twice a second. Shhanti groups 307 of them into 45 named sounds in six groups: Animals, Traffic, Household, Voices, Weather and Interruptions.
- **Starts with a sound check.** For the first 15 seconds the guide listens and names what it hears, so you start by accepting the room as it is.
- **Works sounds into the practice.** Everyday sounds get a gentle line once the guide finishes its sentence. Loud, sudden sounds and interruptions cut in straight away, and the cut sentence is said again afterwards.
- **Handles real interruptions.** For a doorbell, knock, phone, crying baby, siren or alarm, it names the sound and offers an **I need to go** button. A smoke or fire alarm stops the session within about 3 seconds.
- **A 5-day course, then more.** *Foundation* teaches one skill a day over 5 days. Finishing it on 5 consecutive days earns a certificate and unlocks *Flow*, with shorter cues and longer silences.
- **Shapes each session to you.** Your goal (Calm, Focus, Work stress, Restless mind) changes what the guide says, and if you feel unsettled it begins with three slow breaths.
- **Private by design.** The microphone audio never leaves your computer and is never saved. Only the names and times of sounds go into your session history, which stays in your browser.

## A session, step by step

### 1. Welcome tour and check-in

On first launch, a one-minute tour explains the idea and asks for the microphone. Each day after that starts at the check-in: today's course day, your streak, a goal, a length (10, 15 or 20 minutes), an optional background sound, and how settled you feel.

| Welcome tour | Check-in |
|---|---|
| ![Welcome tour, step 1 of 7: "Welcome to Shhanti. Meditation that works with the noise around you."](docs/images/01-welcome-tour.jpg) | ![Check-in for Day 5, Sounds as practice, with Work stress selected, 10 minutes, and background sound Off](docs/images/03-check-in.jpg) |

### 2. The sound check

After the bell, the guide listens for 15 seconds and names each new sound once (*"Birds outside…"*). The orb counts down, and the **Sounds heard** panel in the corner lists everything noticed. Then the guide explains that it won't mention every sound straight away, but will always tell you about anything that needs your attention.

![The sound check: the orb shows 7 seconds left, the caption reads "Birds outside…", and the panel shows "birds, named in sound check"](docs/images/04-sound-check.jpg)

### 3. Everyday noise becomes part of the practice

A dog, traffic, rain, voices, music next door: the guide waits for its sentence to end, then speaks to the sound and goes back to the breath. Cooldowns stop it from talking too much: at most one line every 30 seconds, and 45 seconds before the same group of sounds is mentioned again. If the same sound returns within those 45 seconds, it says one short line (*"Barking again… let it be."*).

![The guide responds to a dog barking: "A dog barking in the distance… let it be part of the background." The panel shows "dog barking, spoke"](docs/images/05-noise-line.jpg)

### 4. Interruptions: you decide

When the phone rings, the guide stops mid-sentence, names the sound, and offers **I need to go** at the top of the screen. Ignore it and the session carries on, starting again from the sentence that was cut. The third interruption ends the session kindly.

![A phone rings. The guide says "A phone is ringing. If you need to take the call, press I need to go. If not, let it ring, and stay with your breath." The I need to go button is at the top](docs/images/06-interruption.jpg)

### 5. Results, streaks and certificates

At the end you say how you feel now, and see your minutes, streak, the sounds you sat with, and your mood before and after. Five consecutive Foundation days earn **Foundation Certified**, which unlocks Flow. You can add your name and save the certificate as an image.

| Session complete | Certificate |
|---|---|
| ![Session complete: "Well done." Day 5 is done and Foundation Certified is earned, with a View your certificate button](docs/images/07-complete.jpg) | ![The Foundation Certified certificate with the name Asha Rao, listing the five skills of the course](docs/images/08-certificate.jpg) |

### The toolbar popup

<table>
<tr>
<td width="300"><img src="docs/images/02-popup.jpg" width="280" alt="The popup: Foundation, Day 5 Sounds as practice, the course bar, the streak, and a Go to the meditation room button"></td>
<td>

Click the Shhanti icon in the toolbar to see:

- your level (Foundation or Flow) and today's course day
- the course bar, with each day's skill
- your streak, and any certificates earned
- one button into the meditation room

</td>
</tr>
</table>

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
- The microphone is on only during a session, or during the microphone test on the check-in screen.
- Settings, history and certificates stay in this browser (`chrome.storage.local`).
- The only permission is `storage`, plus the microphone prompt Chrome shows you. There are no host permissions, no content scripts, and no tracking.
- The sound model and its runtime are bundled, because Manifest V3 doesn't allow downloading code. Nothing is fetched while you meditate.
- Only two things can use the internet: the help-video link (when set), and computer voices marked "(online)" if you choose one. The app tells you about each. The built-in Monika voice plays from inside the extension.

## Install

**From the release zip**

1. Download `shhanti.zip` from the [Releases](../../releases) page and unzip it. You get a folder called `shhanti`.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `shhanti` folder (the one containing `manifest.json`).
4. Pin **Shhanti** from the puzzle-piece menu, click its icon, then **Go to the meditation room**.
5. When Chrome asks *"Shhanti wants to use your microphone"*, choose **Allow**.

**From this repository:** clone it and load the repository folder itself with **Load unpacked**. It has `manifest.json` at the top.

The extension is about 21 MB, because the sound model, the background sounds and the voice clips are all bundled, so it also works offline.

**Test build.** `shhanti-test.zip` is the same extension with a hidden test switch turned on. It installs alongside the release as "Shhanti (test build)", with its own history. It has buttons to simulate sounds (dog, horn, doorbell, smoke alarm…) and to add practice days, and silences run 20 times shorter, so the 5-day certificate can be checked in about 5 minutes. See [the full guide](docs/GUIDE.md#the-hidden-test-switch-development-only).

## Voices

**Monika**, a calm Indian English meditation voice made with ElevenLabs, is built in and is the default. Every one of the 616 sentences the guide can say is a short audio clip inside the extension, so it sounds the same on every computer and works offline. You can change the voice and speed in **Settings → Voice and captions**. The computer's own voices are also listed, with Indian English voices first. A second built-in voice, Viraj, is planned.

## Built with

- **Plain JavaScript, HTML and CSS.** No framework, no build step for the extension itself.
- **[MediaPipe Tasks Audio](https://www.npmjs.com/package/@mediapipe/tasks-audio) 0.10.21** (WebAssembly), running **YAMNet**, Google's audio event classifier trained on AudioSet. Both are bundled and both are Apache 2.0 (see [`vendor/README.md`](vendor/README.md)).
- **AudioWorklet** for microphone capture, and the **Web Audio API** for the bell, background mixing and voice playback.
- **ElevenLabs** for the voice clips. They are generated once by `dev/make-voice.mjs` and shipped as Opus files.
- Background sounds generated from noise and sine waves by `dev/make-ambient.py`, so there are no third-party rights in them (see [`sounds/README.md`](sounds/README.md)).

## Project layout

```
manifest.json         Manifest V3: "storage" permission, and 'wasm-unsafe-eval' so the sound model can run
popup.html            toolbar popup
room.html             meditation room: welcome tour, check-in, session, results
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
data/                 the Foundation and Flow scripts, and the noise lines
sounds/               the four background sounds (Ogg Vorbis)
voice/                built-in voices: voice/monika/ holds the clips and clips.json
vendor/, models/      MediaPipe runtime and yamnet.tflite
dev/                  build and maintenance scripts (not shipped in the release zip)
docs/                 the full guide, and this page's screenshots and videos
```

## Building

```bash
bash dev/build.sh
```

This writes `shhanti.zip` (the release: test switch off, no `dev/`, `docs/` or `SCRIPTS.md`) and `shhanti-test.zip` (test switch on) next to the repository folder. It needs `zip` and runs on macOS and Linux.

Other scripts:

- `node dev/check-scripts.mjs` checks that every session fits its time, using the voice's real clip lengths.
- `node dev/export-scripts.mjs` rewrites [`SCRIPTS.md`](SCRIPTS.md), the full text of everything the guide can say.
- `node dev/make-voice.mjs` makes the voice clips. It needs `ELEVENLABS_API_KEY`, which is never written into the extension.
- `python3 dev/make-ambient.py` remakes the background sounds.

The [full guide](docs/GUIDE.md) covers every feature in detail, microphone troubleshooting, voices, and a testing checklist.

## A note on wellbeing

Shhanti is a meditation practice tool. It is not therapy or medical care. If you need support, please reach out to someone you trust or a local helpline. In India, Tele-MANAS is available on **14416**.
