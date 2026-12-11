# Shhanti: Noise-Aware Meditation Guide

Version 1.2.0 · **Shhanti's own voice (Monika), more sounds recognised, and the new name.** All seven milestones are complete, with the follow-up changes (goal and mood, a calmer session screen, a calmer voice).

Shhanti is a Chrome extension with a spoken meditation tutor that listens to the room. It recognises everyday sounds on your computer, such as a dog, traffic, rain or a knock at the door, and the tutor weaves them into the practice instead of asking for a silence you don't have.

## Two zips

| Zip | For | Unzips to |
|---|---|---|
| `shhanti.zip` | **The released version.** The test switch is off, and the dev files are left out. | `shhanti/` |
| `shhanti-test.zip` | **Development only.** The same extension with the hidden test switch on, so the 5-day unlock can be checked in a few minutes. It shows as "Shhanti (test build)" in `chrome://extensions`. | `shhanti-test/` |

The two can be installed side by side. Each has its own history and settings, so testing never touches your real streak.

## Install (load unpacked)

1. Unzip `shhanti.zip`. You get a folder called `shhanti`.
   *Coming from TaPause (the old name)?* Chrome treats a folder in a new place as a new extension, with a fresh history. To keep your history and settings, copy everything inside `shhanti` into your old `tapause` folder instead, and click the reload icon on its card. Otherwise remove TaPause and load `shhanti` as below.
   *Updating from an earlier Shhanti build?* Either replace the old `shhanti` folder with the new one in the same place and click the reload icon on the Shhanti card, which keeps your history and microphone permission; or remove the old Shhanti and load the new folder as below, which starts fresh.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `shhanti` folder: the one that contains `manifest.json`.
5. Click the puzzle-piece icon in the toolbar and pin **Shhanti**.
6. Click the Shhanti icon, then **Start meditation**.

Chrome 116 or newer is required. The extension is about 21 MB (a 15 MB zip), because the sound model, its runtime, the background sounds and the voice are bundled: Manifest V3 doesn't allow downloading code, and a bundled voice works offline.

## New in 1.2.0

### Shhanti's own voice: Monika

- **The same voice on every computer.** The tutor now speaks with **Monika**, a calm Indian English meditation voice made with ElevenLabs. Every sentence the tutor can say (616 of them, 30 minutes of speech) is a short audio clip inside the extension, in `voice/monika/`. Nothing needs installing on Windows, Mac or Linux, nothing is sent online, and it works offline.
- **New users get Monika.** Anyone upgrading is moved to Monika once, whatever voice they had. After that, a voice picked in **Settings → Voice and captions** is kept. The picker lists *Shhanti voices* first, then the computer's own voices.
- **Speed still works:** the speed slider plays the clips faster or slower without changing the pitch (default 0.85× is Monika's natural pace).
- **Breaths kept:** the 0.6 s breath between sentences, and every session still ends on time. `dev/check-scripts.mjs` checks all 72 sessions against Monika's real clip lengths.
- **A safety net:** if a sentence ever has no clip (for example, a script line edited without making its clip), that one sentence is said by the computer's own voice, Indian English first.
- **Alarm warnings are said in full:** when an alarm keeps sounding, the session still stops after the third detection, but Monika first finishes the warning (*"That sounds like a smoke or fire alarm. Please check that you're safe."*), takes a breath, then says the stop line. Before, the stop line cut the warning off after about 2 seconds.
- **"I need to go" moved to the top:** it now appears in the middle of the top bar, above the circle, so it never covers the captions. In windows narrower than about 1080 px it shows just the button (its explanation becomes the tooltip), so the microphone indicator and settings stay visible.
- **Viraj coming:** a second built-in voice, **Viraj** (male), is ready to make once there are enough ElevenLabs credits. It will appear under *Shhanti voices* in the picker; Monika stays the default.

### More sounds recognised

- **307 of the model's 521 sound types** now mean something to the tutor (202 before), as 45 named sounds:
  - **Weather** (a new group): rain, thunder, wind. *"Rain falling outside… let it wash over you, and stay with the breath."*
  - **Household:** a whistle (*"A whistle, maybe the pressure cooker…"*), bells, crackers or fireworks, a beep. Instruments (tabla, sitar, harmonium, flute, piano, drums…) now count as *music nearby*, a lawn mower or chainsaw as *construction work*.
  - **Voices:** clapping or cheering, someone snoring.
  - **Interruptions:** phone dial tones now count as *a phone ringing*.
- **A knock is now an interruption,** like the doorbell: *"Someone is knocking. If you need to answer the door, press "I need to go". If not, let it pass, and stay with your breath."* The third knock stops the session. A knock needs the ordinary confidence (30%), not the lower bar alarms get, because tapping can sound like one.
- **The specific sound wins:** a beep heard with a smoke alarm, phone or doorbell counts as that; a ding with the doorbell counts as the doorbell; a bang with crackers, thunder or a knock counts as those; a whistle with a train counts as the train.
- **Shhanti's own bell** is not mistaken for bells, a beep or music: those are ignored while it rings, as the doorbell and phone already were.
- **Backgrounds:** each bundled background was played to the model again. Rain is heard as rain, and the ocean and brown noise as wind, so those are ignored while that background plays (bells too, for the singing bowl).
- **Left out on purpose:** music genres (the general *Music* label already covers them), your own breathing, sighs or crying, and room hum or static.

### A sound check at the start, and quicker responses

- **Sound check:** every session (both levels) now starts, right after the bell, with *"Welcome. Before we begin, let's listen to the sounds around you."* For 15 seconds the tutor names each new sound as it hears it (*"Voices nearby…" "A phone ringing…" "Birds outside…"*), once each. If it hears nothing: *"It's quiet around you right now."* A doorbell, knock or phone during the check is only named: it doesn't count toward the three interruptions and doesn't show **I need to go**. A smoke or fire alarm is handled as always. The check replaces the old "Listening" part, so session lengths are unchanged, and the room's normal level is measured during it.
- **A countdown during the check:** the orb shows the seconds left (15 → 1), a glowing ring around it sweeps away clockwise, and faint rings drift in toward the orb, like sounds arriving. All of it fades away when the check ends. With *reduce motion* switched on in the computer's settings, the number and the ring step once a second instead, with no drifting rings.
- **Then it explains:** *"I won't mention every sound straight away, so the practice can flow. If something needs your attention, like the doorbell, I'll let you know."* The welcome tour says the same.
- **Quicker responses:** one noise line every **30 s** at most (was 45 s), and **45 s** of silence about a sound group after mentioning it (was 90 s). Both now count from when the line was actually said, not when the sound was heard.
- **During paced breathing** (Day 3), a waiting line is said right after an out-breath. Before, lines waited for the whole breathing block and could be lost.
- **Interruption lines are never dropped,** so the tutor always says why **I need to go** appeared. Other lines that couldn't be said within 15 s are still dropped, and no longer hold back the next one.
- **Clearer panel:** instead of *"quiet (recent)"*, the **Sounds heard** panel says why the tutor stayed quiet: *"not mentioned · spoke 12 s ago"*, *"not mentioned · birds named 30 s ago"*, *"not mentioned · another line first"*, or *"named in sound check"*.
- **Forest removed:** the model heard its birds, so real birds outside couldn't be mentioned while it played. Anyone who had chosen Forest now gets Ocean waves.
- **YouTube link and My file removed** for the same reason: the microphone heard their music and voices as sounds in the room, so the tutor had to ignore music, singing and the TV while they played, and loud passages could count as noise. The background is now one of the four bundled sounds. A saved YouTube link or file falls back to the level's default (Off for Foundation, Rain for Flow), and the stored file is deleted from the browser to free its space.

### Cutting in for loud sounds, and "again"

- **Loud, sudden sounds cut in.** An interruption (doorbell, knock, phone, baby, siren), or a dog barking, a horn, a bang, crackers, thunder, construction work or a whistle that the model is sure of (50% or more), no longer waits for the tutor's sentence to end. The sentence fades out over a quarter of a second, the tutor speaks about the sound, takes a breath, and says the cut sentence again from the start, so nothing is missed. Quieter sounds (birds, rain, traffic, voices, music…) still wait for the sentence to end.
- **Never jumpy:** the usual gaps still apply (a line every 30 s at most), a sentence is never cut twice, and noise lines and the "In… Out…" breathing cues are never cut. Alarms work as before.
- **"Again", once:** when the same sound comes back while its group is still in its 45 s silence, the tutor now says one short line instead of staying quiet: *"Barking again… let it be."*, *"Voices again… let them drift."*, *"The TV again… back to the breath."* The silence then starts over, and the next time the full line is used. A different sound from the same group (a cat after the dog) is still not mentioned. The **Sounds heard** panel shows *spoke again*.
- 38 new short clips (*"Barking again…"*); the rest of each line reuses Flow's clips.

### The new name

TaPause is now **Shhanti**: the extension name, popup, tour, certificates (`Shhanti-…-Certified.png`) and zips (`shhanti.zip`, `shhanti-test.zip`). Your saved history and settings carry over if you update the old folder in place (see *Install*).

## New in Milestone 7

### The welcome tour

On first use, a short tour runs before anything else; the check-in screen appears only after it. It has seven steps, with Back and Next (the arrow keys work too):

1. **Welcome to Shhanti:** meditation that works with the noise around you, the sound check that starts each session, and why the tutor won't mention every sound.
2. **Foundation first, then Flow:** the two levels, and what earns each certificate (5 days in a row for Foundation, which also unlocks Flow; 7 for Flow).
3. **The streak rule:** one full session a day, no pauses, and a missed day resets the streak.
4. **If you miss a day:** an example week (Mon ✓, Tue ✓, Wed missed, Thu ✓). It shows that the streak goes back to zero but the lessons don't restart: on Thursday the course carries on with Day 3, and certificates are never taken away.
5. **Headphones help,** and what happens with laptop speakers.
6. **The audio never leaves this laptop:** why Shhanti asks for the microphone, and what is and isn't kept. An **Allow the microphone** button asks Chrome for permission right there and shows the result (allowed, blocked, or not answered yet).
7. **A practice, not therapy:** the Tele-MANAS helpline (14416) and the **How to use this app** video link.

On first use there's no Close button: the last step says **Set up my first session**. The tour is marked as seen only when you reach the end. Closing the tab partway through means it runs again next time.

**Replay it** from **Settings → Tour and help → Replay the tour**, near the bottom of the check-in screen. A replay has a **Close tour** button, and Esc also closes it.

The popup tells a new user *"New here? A one-minute welcome tour comes first."*

### How to use this app (help video)

- The popup has a **How to use this app** link that opens the video in a new tab. The tour's last step and **Settings → Tour and help** link to it too.
- **To add your video:** open `js/config.js` and paste the YouTube link between the quotes:
  ```js
  export const HELP_VIDEO_URL = 'https://www.youtube.com/watch?v=XXXXXXXXXXX';
  ```
  Then reload the extension (or send me the link and I'll rebuild both zips). Until it's set, the links say *"video coming soon"*.

### The hidden test switch (development only)

The released version has no test tools: `TEST_SWITCH` is `false` in `js/config.js`, and adding `?dev` to the room's address does nothing.

In the **test build** (`shhanti-test.zip`):

- The popup shows a **Test room** link (and *"Version 1.2.0 · test build"*). It opens the room with the test tools and silences ×20 shorter. The voice still speaks at its real pace, so a 10-minute session takes about 4 minutes (a Flow session, with less speech, about 2).
- The check-in screen has a **Test switch** row:
  - **Complete a day instantly:** adds one completed day at the current level, as if today's session was finished and a day then passed. Each press adds one day to the streak.
  - **Pretend a day has passed:** moves every saved session one day back.
  - **Miss a day:** the same, but two days, so the streak resets.
  - **Reset progress:** deletes all sessions and certificates (settings and the tour are kept).
- **Developer: play day 1 2 3 4 5** jumps to any course day. The **Sounds heard** panel has **Simulate** buttons (Dog, Horn, Rain, Crackers, Doorbell, Knock, Smoke alarm, Loud 70 s…), so every response can be tried without real noise.

**Checking the 5-day unlock in about 5 minutes:**

1. Open the test build's **Test room**.
2. Press **Complete a day instantly** 4 times. The check-in shows *"Streak: 4 of 5 days. Complete today's session to earn Foundation Certified."*
3. Press **Begin** and let the session finish (about 4 minutes). The complete screen shows **Foundation Certified** with **View your certificate**.
4. Press **Practise again**. The check-in now offers **Foundation | Flow**, with Flow selected.

Sessions made in test mode are tagged `dev` in the history, and simulated days are tagged `simulated`.

### The goal and mood now change the session

**Goal** (Calm, Focus, Work stress, Restless mind) sets the opening, the closing, and now also **2–3 short lines spoken between the practice blocks**. That's 2 lines at 10 and 15 minutes and 3 at 20 in Foundation; in Flow it's 1 line at 15 minutes and 2 at 20 and 25. For example:
- Focus: *"Give this moment your full attention, the way you'd hold something fragile."*
- Work stress: *"Let the shoulders drop a little more. Soften the jaw."*
- Restless mind: *"Thoughts are passing through. Let them pass, like traffic you don't need to follow."*

**Mood** ("How settled do you feel right now?") now shapes the start, right after the goal opening:
- **Unsettled (1–2):** *"You said you're feeling unsettled. That's alright. You don't need to change it. Let's take three slow breaths first."* Then three spoken slow breaths (in 4, out 6) with the orb.
- **Okay (3), or skipped:** no change.
- **Settled (4–5):** *"You're arriving fairly settled. Let's use that, and let it deepen."*
- **On the complete screen:** besides *Before → now*, once 3 or more sessions have both answers, the summary adds a trend: *"Your last 5 sessions: On average you finished about 1.2 steps more settled than you started."*

**One line under each question says what the choice will do,** so you can choose knowingly:
- Under the goals, the selected goal's line, e.g. *"Focus: cues to rest attention on one thing at a time; every wander and return counts as training."* Hovering over (or tabbing to) another goal previews its line.
- Under the mood, before you answer: *"Unsettled: the tutor starts with three slow breaths. Okay: as usual. Settled: it builds on that."* After you pick, it confirms, e.g. *"Okay: the session starts as usual."* The goal lines live in `data/foundation.json` and `data/flow.json` (each goal's `effect`).

Every session still ends on time; the silences absorb the extra lines (`node dev/check-scripts.mjs` checks every combination with and without the unsettled start). All the new lines are in `SCRIPTS.md`, under *Mood at check-in* and each goal's *Practice lines*.

### A calmer session screen

- **Numbered check-in:** the five questions are numbered 1–5 (goal, length, background sound, mood, microphone). Settings stays unnumbered, since it's optional.
- **Dark during the session:** the screen fades to near-black, and the orb and captions dim.
- **Calm controls:** after 4 still seconds, the top bar, End session and the Sounds panel fade almost away (the timer stays faintly visible). Moving the mouse brings them back.
- **Full screen, offered:** when a session starts, a small card offers **Go full screen**, **Not now** or **Don't ask again**. It fades after 15 seconds if ignored, and full screen ends with the session. Turn the offer back on in **Settings → Voice and captions → Full screen**.
- **Settings menu:** the gear next to the timer opens Captions, Sounds heard panel, Background sound with its volume, and Full screen. Only **End session** stays at the bottom.
- **Animations:**
  - **Light on a path:** a soft dot travels around the ring; one lap is the whole session, a point for open eyes to rest on.
  - **Start ripples:** at each bell, three soft ripples spread from the orb.
  - **Breath glow:** the halo brightens on the in-breath and dims on the out-breath. During guided and natural breathing, a faint ring also spreads outward on each in-breath.
- With the system's *reduce motion* setting on, the ripples, breath ring, dot glow and fade-in are switched off.

### A calmer, Indian English voice

- **Indian English first:** if the computer has an Indian English voice, Shhanti picks it automatically and lists it first in the voice picker, under *Indian English*. That covers Heera or Ravi on Windows, and Isha or Rishi on a Mac.
- **How to add one:** when there's no Indian English voice, Settings → Voice and captions explains how to add one for this computer (Windows or Mac).
- **More natural voices first:** among the rest, voices named *Natural*, *Neural*, *Premium* or *Enhanced* come before the older ones.
- **A breath between sentences:** the tutor now pauses briefly (0.6 s) between sentences, between two lines in a row, and before a spoken breathing cue. Before, it read straight on, like a newsreader. **Hear this voice** previews it the same way.
- Every session still ends on time. To make room on the tightest session (Day 1, 10 minutes, unsettled), two pauses in the unsettled start are one second shorter.

### Polish

- **Settings** heading on the check-in screen, grouping **Voice and captions** and the new **Tour and help** section (replay the tour, the help video, and a one-line privacy note).
- The check-in's "Before you begin" box now includes the streak rule.
- The **Sounds heard** panel is no longer marked *testing* (the tag shows only in test mode).
- The popup shows the version number. The welcome tour works at phone width too, and its Next button stays in reach on short screens.

## Everything Shhanti does

### Sessions

- **Popup launcher:** the level, today's course day, the course bar (5 days for Foundation, 7 steps for Flow), the streak, certificate badges and the help-video link.
- **Meditation room** in its own tab:
  - **Check-in:** goal (Calm, Focus, Work stress, Restless mind), length, background sound, how settled you feel (1–5), the microphone, and Settings. The goal and mood shape the session (see above).
  - **Guided session:** spoken guidance with captions, a breathing orb, and a progress ring and timer. A singing-bowl bell at the start and the end. It opens with a 15-second sound check that names what the tutor hears.
  - **No pause button.** "End session" asks you to confirm. An ended session is saved as *not counted*.
  - **Complete screen:** how you feel now, "What helped?", and a summary: minutes, streak, background sound, sounds noticed, before → now, and your recent trend.
- Rests stretch or shrink so each session ends on time, whatever the voice's speed.

### Foundation: a 5-day course (10, 15 or 20 minutes)

| Day | Skill |
|---|---|
| 1 · Arriving | Posture, noticing the natural breath |
| 2 · Counting breaths | Count each out-breath 1 to 10, then start again at 1 |
| 3 · Slow breathing | In 4, out 6, with the orb keeping the rhythm and the count inside it |
| 4 · Body scan | Head to toe, breathing into tense spots |
| 5 · Sounds as practice | Label a sound "hearing" and return to the breath |

The next day follows your last completed one (Day 1 → 5 → back to Day 1). Practising again on the same day repeats that day. A missed day doesn't send you back to Day 1.

### Flow (15, 20 or 25 minutes)

Unlocked by Foundation Certified. Short cues and long silences, rain underneath by default, and an orb without counting. Foundation stays available any day.

### Streaks and certificates

- A day counts when you complete one full session at your level. Several sessions on one day count once, and the day is the date the session started.
- A missed day resets the streak to 0, with the message *"Your streak restarts. Beginning again is part of the practice."*, on the check-in screen and in the popup. The course carries on from the next day.
- **Foundation Certified** after 5 consecutive Foundation days; it unlocks Flow. **Flow Certified** after 7 consecutive Flow days.
- The certificate page draws the certificate, lets you add your name (optional), and saves it as a PNG. Certificates are never taken away.

### Listening and the tutor's responses

- **On-device sound recognition:** the YAMNet model (521 everyday sound types) runs inside the extension through MediaPipe, on the last second of sound, twice a second. Sounds are grouped as Animals, Traffic, Household, Voices, Weather and Interruptions: 45 named sounds covering 307 of the 521 types.
- **Interruptions** (doorbell, a knock at the door, phone, baby, siren, alarms): the tutor names the sound and offers an **I need to go** button. The third time, the session stops. A **smoke or fire alarm** stops it within about 3 seconds: *"Please check that you're safe."*
- **Too noisy** (6 sounds within 3 minutes, or loud for over a minute): the session stops kindly.
- **Sound check:** each session starts by listening for 15 s and naming each new sound once (see *New in 1.2.0*).
- **Other sounds:** the tutor waits for its sentence to end, then weaves the sound in: *"A dog barking in the distance… let it be part of the background."* Cooldowns stop it from over-talking: 45 s per sound group, and one line every 30 s at most, counted from when a line was said. The same sound back during its 45 s gets one short line (*"Barking again… let it be."*). Day 5 uses labelling lines; Flow uses short ones (*"Barking… let it be."*).
- **Cutting in:** interruptions, and loud, sudden sounds the model is sure of (dog barking, horn, bang, crackers, thunder, construction, whistle), cut the tutor's sentence short; the sentence is said again after the line.
- Stopped sessions never count, and the end screen says why.
- No microphone, or blocked? The session still runs without listening, and the summary says so.

### Background sound

- **Bundled:** Rain, Ocean waves, Brown noise and Singing bowl. They were made for Shhanti (see `sounds/README.md`), work offline and loop with no gap.
- The sound dips to 35% whenever the tutor speaks, and fades in and out. Sounds that the background itself makes (rain for the rain, wind for the ocean and brown noise, music and bells for the singing bowl) are ignored while it plays.

## Privacy

- The microphone audio is analysed in memory on your computer. It is never recorded, saved or sent anywhere. Only the names and times of sounds noticed are kept in the session history.
- The microphone is on only during a session, or during the check-in's microphone test.
- Settings, history and certificates stay in this browser.
- The only things that use the internet are the help video (it opens on YouTube, in a new tab) and computer voices marked "(online)" (the script text goes to the voice provider). The app tells you about each. Shhanti's own voices (Monika) play from inside the extension and send nothing.

## Microphone permission

The first time you allow the microphone (in the tour, with **Allow microphone** on the check-in screen, or with **Begin**), Chrome asks: *"Shhanti wants to use your microphone"*. Choose **Allow**.

If you chose Block by mistake, or the status says *Blocked*:

1. Press **Open microphone settings** on the check-in screen. You can also click the microphone icon at the right of the address bar.
2. Set **Microphone** to **Allow**.
3. Come back and press **Try again**.

If the status says *Not working*:

- **Mac:** System Settings → Privacy & Security → Microphone → turn on **Google Chrome**, then restart Chrome.
- **Windows:** Settings → Privacy & security → Microphone → allow desktop apps.
- **Another app** (Zoom, Teams…) may be holding the microphone. Close it and try again.

## Voices

Open **Settings → Voice and captions** on the check-in screen to choose a voice and speed (default 0.85×), and press **Hear this voice** to preview it.

- **Shhanti voices (recommended):** **Monika** is built into the extension and is the default. She sounds the same on every computer, works offline, and needs nothing installed. (**Viraj** will join her here.)
- **The computer's own voices** are listed below them, and also stand in for any sentence that has no clip. The rest of this section is about those.
- **Indian English:** among the computer's voices, Shhanti prefers these and lists them first.
  - **Windows:** Settings → Time & language → Speech → Add voices → *English (India)*. This adds Heera and Ravi.
  - **Mac:** System Settings → Accessibility → Spoken Content → System voice → Manage Voices → *English (India)*. Download Isha (the Enhanced version sounds best) or Rishi.
  - **Restart Chrome** after adding a voice, so it appears in the list.
- **Microsoft Edge:** Edge has very natural online Indian voices, *Microsoft Neerja* and *Prabhat (Natural)*, and Shhanti should load there the same way (edge://extensions → Developer mode → Load unpacked). It uses only standard features, but hasn't been tested in Edge. These voices are marked "(online)", so you pick them yourself; Shhanti won't choose them for you.
- **Mac:** Samantha, Daniel, Karen and Moira are on-device voices. You can download better ones in System Settings → Accessibility → Spoken Content.
- **Windows:** Microsoft voices (Zira, David, Hazel…) are on-device. You can add more in Settings → Time & language → Speech.
- **"(online)" voices:** these include Chrome's "Google UK English Female". They often sound more natural, but the script text is sent to the voice provider to be spoken.
- **No English voice installed:** Monika still speaks. (If the computer's voice were needed and there were none, the session would run with captions only.)

## What to check while testing (1.2.0)

1. **Monika:** open the room. In **Settings → Voice and captions**, is **Monika** selected under *Shhanti voices*? Press **Hear this voice**: two sentences with a short breath between them. Try it on Windows and Mac if you can; it should sound identical.
2. **Upgrade:** in a Chrome profile where you had chosen another voice, update the folder in place and reload. Monika is selected once; pick another voice, reload, and your choice stays.
3. **A full session:** Day 1, 10 minutes, *Unsettled*. Listen for anything mispronounced or oddly paced, and note the sentence (the captions show it). A single sentence can be remade without redoing the rest (see *Building the zips*).
4. **Speed:** move the slider to 1.0× and back. The voice gets quicker without sounding higher.
5. **Sound check:** start a session and, in the first 15 seconds after *"let's listen to the sounds around you"*, talk, play a phone ringtone, or play bird sounds from your phone. Each should be named once, and the phone shouldn't show **I need to go**. In a quiet room you should hear *"It's quiet around you right now."* The orb counts down from 15 while it listens.
6. **New sounds:** during a session, knock on a door or desk near the microphone three times, a few seconds apart, with 10 s or more between knocks: the first two offer **I need to go**, the third stops the session. Then try clapping, a bell, or a video of rain, thunder or crackers played near the computer, and see what the **Sounds heard** panel shows. In the test room, the **Knock**, **Rain** and **Crackers** buttons do the same without noise.
7. **Background choices:** the check-in offers Off, Rain, Ocean waves, Brown noise and Singing bowl, with no YouTube link or My file. In a profile that had chosen YouTube or a file, Foundation shows Off and Flow shows Rain.
8. **Cutting in and "again":** in the test room, press **Dog** while the tutor is in the middle of a sentence: the sentence fades, the dog line is said, then the same sentence again from the start. Between 30 and 45 s later, press **Dog** again: *"Barking again… let it be."* Press **Rain** mid-sentence: it waits for the sentence to end. A real dog, or something dropped with a bang near the microphone, should do the same.

## What to check while testing (Milestone 7)

1. **First use:** install the release zip into a fresh Chrome profile (or remove and re-add Shhanti). Open the room. Does the tour appear before the check-in? Is the streak rule clear on steps 3 and 4?
2. **Microphone step:** press **Allow the microphone**. Does Chrome ask, and does the tour then say "Microphone allowed"? On the check-in screen, does the microphone show as allowed?
3. **Replay:** Settings → Tour and help → **Replay the tour**. Does **Close tour** (or Esc) bring you back to the check-in?
4. **Help link:** the popup's **How to use this app** says "video coming soon" until you add the link to `js/config.js`.
5. **Test build:** follow *Checking the 5-day unlock* above. Does Foundation Certified appear on the 5th day, and does Flow unlock?
6. **Release build:** confirm that `room.html?dev` shows no test tools.
7. **Goal and mood:** pick *Unsettled* and *Focus* and start a session. Do you hear the three slow breaths, and two Focus lines during the practice? After three sessions where you answer both mood questions, does the summary show the trend line?
8. **Voice:** see *What to check while testing (1.2.0)* above.
9. **Wording:** every tour line is in `room.html` (the `tour-step` sections), and the session scripts, including the new goal and mood lines, are in `SCRIPTS.md` (included in the test zip).

## Building the zips

```bash
bash dev/build.sh
```

This writes `shhanti.zip` and `shhanti-test.zip` next to the source folder. The script checks that `TEST_SWITCH` is `false` in the source, leaves `dev/` and `SCRIPTS.md` out of the release, and turns the switch on (and renames the extension) only in the test copy. It runs on macOS and Linux and needs `zip`.

The other dev scripts: `node dev/check-scripts.mjs` checks the timing of every script combination (with the default voice's real clip lengths), `node dev/export-scripts.mjs` rewrites `SCRIPTS.md`, and `dev/make-ambient.py` remakes the background sounds.

### Making the voice clips

`dev/make-voice.mjs` turns every sentence the tutor can say into clips with ElevenLabs (`node dev/voice-lines.mjs --list` prints them all). It needs Node 18+, `curl`, `ffmpeg` with libopus, and an ElevenLabs plan that allows library voices (Starter or above). Put the API key in `ELEVENLABS_API_KEY`; it is never written into the extension.

```bash
node dev/make-voice.mjs --voice 1mrmwdWVC5cggRCdxBXt --name Monika --default
```

```bash
node dev/make-voice.mjs --voice 1U02n4nD6AdIZ9CjF053 --name Viraj
```

- **Only new or changed sentences cost credits.** Each clip's file name is a fingerprint of what was sent, so after editing a script line, re-run the same command: it makes just that sentence and removes clips that are no longer used. Add `--dry-run` to see how many characters it would send first. A whole voice is about 19,500 characters.
- **A mispronounced sentence:** `--redo "part of the sentence"` makes it again.
- **Settings used:** `eleven_multilingual_v2`, speed 0.9, stability 0.6, similarity 0.75, style 0; the clips are trimmed and saved as Opus (32 kbps mono, about 6.9 MB per voice).
- After making clips, run `node dev/check-scripts.mjs` to confirm every session still fits its time.

## Project layout

```
manifest.json         Manifest V3: "storage" permission, and 'wasm-unsafe-eval' so the sound model can run
popup.html            toolbar launcher
room.html             meditation room: welcome tour, check-in, session, results
certificate.html      certificates: drawn on a canvas, optional name, save as PNG
css/                  styles
js/config.js          help-video URL, test switch, tour version, helpline, mood labels
js/tour.js            the welcome tour, and the help-video links
js/room.js            room screens and session lifecycle (and the test tools, when the switch is on)
js/player.js          plays a script: speech, pauses, flexible rests, breath cues
js/library.js         parses script markers and builds a session from parts (in order, or a per-length block plan)
js/background.js      background sound: bundled loops, dipping under the voice, sounds to ignore while each plays
js/progress.js        streaks, certificates and the Flow unlock
js/course.js          which course day is next (Day 1 → 5 → 1; same day again if practised twice in one day)
js/voice.js           Shhanti's own voices (bundled clips), with the computer's voices as a fallback (Indian English first)
js/listening.js       microphone permission and test, listening indicator, Sounds heard panel, room level
js/embrace.js         what the tutor does about each sound: interruptions, too noisy, cooldowns, noise lines
js/listener.js        microphone capture (AudioWorklet), 1-second windows every 0.5 s, room level
js/tap-worklet.js     audio-thread tap that hands sample blocks to the page
js/classifier.js      MediaPipe Audio Classifier with the bundled YAMNet model
js/sounds.js          YAMNet labels → the six sound groups, and when a sound counts
js/orb.js, bell.js    breathing orb (still, natural, or a paced rhythm with counts) and synthesised bell
js/store.js           settings and history (chrome.storage.local)
data/foundation.json  the Foundation script library
data/flow.json        the Flow script library
data/noise-lines.json noise lines, Day 5 labelling endings, interruption questions and stop messages
sounds/               the five bundled background sounds (Ogg Vorbis, made by dev/make-ambient.py)
voice/                Shhanti's own voices: index.json lists them, voice/<name>/ holds the clips and clips.json
vendor/, models/      MediaPipe runtime 0.10.21 and yamnet.tflite (both Apache 2.0, see vendor/README.md)
dev/                  build.sh (the two zips), check-scripts.mjs, export-scripts.mjs, make-voice.mjs and
                      voice-lines.mjs (the voice clips), make-ambient.py, icon generator
```

## Milestones

| # | Milestone | Status |
|---|---|---|
| 1 | Session player: check-in, spoken Day 1, orb, bell, captions, summary | Done |
| 2 | Microphone and on-device sound recognition | Done |
| 3 | The tutor's responses to sounds (interruptions, too noisy, noise lines) | Done |
| 4 | Foundation Days 2–5 | Done |
| 5 | Streaks, certificates and the Flow level | Done |
| 6 | Background sound: bundled (YouTube and own file removed in 1.2.0) | Done |
| 7 | Welcome tour, help video link, test switch, polish | Done |
| 1.2 | Shhanti's own voice (Monika; Viraj to follow), more sounds recognised, and the new name | Done |

Shhanti is a wellbeing practice, not therapy or medical care. Need support? Tele-MANAS (India): 14416.
