# Shhanti: Noise-Aware Meditation Guide

Version 1.6.0 · **Meditation runs entirely on this computer.** Two separate pages use Google's Gemini with your own key: the Word Weave quiz, and Validate AI models (testing and R&D).

Shhanti is a Chrome extension with a spoken meditation tutor that listens to the room. It recognises everyday sounds on your computer, such as a dog, traffic, rain or a knock at the door, and the tutor weaves them into the practice instead of asking for a silence you don't have.

## Install (load unpacked)

1. Unzip `shhanti.zip`. You get a folder called `shhanti`.
   *Coming from TaPause (the old name)?* Chrome treats a folder in a new place as a new extension, with a fresh history. To keep your history and settings, copy everything inside `shhanti` into your old `tapause` folder instead, and click the reload icon on its card. Otherwise remove TaPause and load `shhanti` as below.
   *Updating from an earlier Shhanti build?* Either replace the old `shhanti` folder with the new one in the same place and click the reload icon on the Shhanti card, which keeps your history and microphone permission; or remove the old Shhanti and load the new folder as below, which starts fresh.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `shhanti` folder: the one that contains `manifest.json`.
5. Click the puzzle-piece icon in the toolbar and pin **Shhanti**.
6. Click the Shhanti icon, then **Meditate** (or **Settings**).

Chrome 116 or newer is required. The extension is about 28 MB (a 21 MB zip), because the sound model, its runtime, the background sounds, the voice and the Validate AI models page's 68 sound clips are bundled: Manifest V3 doesn't allow downloading code, and a bundled voice works offline.

## New in 1.6.0

### Word Weave, an eyes-closed listening quiz
Open **Word Weave** at the top of the check-in screen, or in the toolbar popup. It has its own page (`quiz.html`).

- **How it goes:** you say the words you like from the ten on the screen, then close your eyes. Monika says them back, woven into a pattern, and you count how many times each word came and how many words in total. *"Moon river, river moon, moon river"* is moon three, river three, total six.
- **Three modes, three rounds each:** **Easy** (2 words, slow), **Medium** (3 words, normal pace) and **Difficult** (5 words, changing pace). Every round is longer than the one before. The game ends with a quiet minute.
- **Answer with your voice or by typing.** Shhanti records only after the beep, until you stop talking (15 seconds at most). If there's noise behind your voice it says so, and asks again when the noise covered your answer.
- **Your Gemini key:** paste it in step 3 on the page. It's the same key as on *Validate AI models*, kept only in this browser.
- **The patterns** are *krama* (1-2, 2-3), *jata* (1-2, 2-1, 1-2) and *ghana* (1-2, 2-1, 1-2-3, 3-2-1, 1-2-3), which Vedic students use to remember a text exactly. Only the patterns are used, with everyday words; no mantra is spoken.
- **How Gemini runs it:** as an agent with four tools, `offer_words`, `play_pattern`, `ask_count` and `check_count`. Gemini chooses the next step, and the code plays the sounds, records you and counts the words. *Show Gemini's steps* lists every call with its reason and result, and *Copy the log* copies them.
- **Everything is said by Monika:** Gemini chooses from recorded lines and never speaks its own text. 106 clips were added, 722 in all.
- **If something goes wrong:** the screen says *Waiting for Gemini…* when a reply is slow. After 20 seconds without one the game stops and gives the reason, with the model's name.
- Games aren't scored in your history, and don't count toward a streak.

## New in 1.5.1
- **Meditation stays on this computer; AI models are tested on their own page.** Comparing sound models during sessions is gone: the Free or Live AI choice, *Comparing · N clips*, the live *Model answers* panel, *What did we hear?* and the scorecard. Sessions never send anything. Testing Gemini against the on-device model, which was for testing, R&D and the project's assignment, moved to **Validate AI models** (*Settings → Validate AI models → Open the page*), with your Gemini key. Clips kept by earlier versions are deleted from this browser the next time the room opens; past sessions stay in your history.
- **Safety questions and support removed.** Shhanti no longer asks about health or offers support services, since it isn't qualified to: the optional safety questions (welcome tour, the check-in card, *Settings → Safety and support*), the support card and helpline numbers, *Stop and ground* and *Need support now?* in the session menu, the 2-minute grounding, and the card after an unsettled session are gone. Answers saved by earlier versions are deleted from this browser the next time the room opens. A one-line note remains: Shhanti is a wellbeing practice, not therapy or medical care.
- **The toolbar popup has two buttons:** **Meditate** opens the meditation room (or brings back the one already open), and **Settings** opens the check-in screen at Settings. During a session, Settings only brings the tab forward; it never interrupts.
- **A Settings page.** What stays the same for every session now has its own page: **Voice and captions** (Monika: speed, pauses, captions and full screen), **Listening to the room**, **Workday bells**, and **Tour and help**, with a **Validate AI models** card at the bottom (a link to that page; it isn't in the section list). Open it with the **Settings** button at the top right of the check-in screen, or **Settings** in the toolbar popup; **← Back** returns to the check-in, which now holds only the choices for the next session. The speed reads **Normal** at Monika's own pace, and *Slower* or *Faster* with a percentage either side.
- **Listening to the room moved to Settings,** with the microphone test, *Mention everyday sounds* and the silent timer's *listen for doorbells, phones and alarms*. The check-in keeps one line about the microphone: *allowed*, *not allowed yet* (with **Allow microphone**), or *blocked* (with **How to fix it**, which opens Settings at the help). On the silent timer it says whether the timer will listen.
- **The silent timer is simpler:** its tab no longer shows *Background sound* or *How settled do you feel right now?*, its closing screen no longer asks *How settled do you feel now?*, and a timer never plays a background sound.
- **Workday bells moved to Settings,** next to *Listening to the room*, with **Try one now** and a new **Sit for one minute now** (the same 1-minute silent sit a bell opens; afterwards the check-in comes back to the tab you were on).
- **Settings must be chosen before the first session.** Nothing is preset any more: every choice on the Settings page starts empty, and each has to be picked once. These are speed, pauses, captions, full screen, how often everyday sounds are mentioned, whether the silent timer listens, and workday bells on or off. The bell times appear only when the bells are on.
  - **The page layout:** on the left, a progress bar ("3 of 7 chosen") and the four sections, each showing its current value or what it still needs ("2 to choose"); click one to jump to it. On the right, one card per section, with one row per setting: the name and a short explanation on the left, the choice on the right. On a narrow window the rows stack.
  - **Save and continue** stays at the bottom of the window. If something is missing, each unanswered row gets a *Choose one* tag and the page scrolls to the first one; when nothing is missing it says **Done** and goes back to the check-in.
  - The first welcome tour now ends in Settings (its last button says **Go to Settings**).
  - Anyone who opens the check-in with choices still missing (from the popup's **Meditate**, ← Back, or after updating) sees *Finish your settings first*. **Begin** and *Sit for one minute now* won't start a session until the choices are made, and **Open Settings** goes straight there.
  - People who used Shhanti before 1.5.1 choose once too; their old values aren't counted as choices.
- **Monika is the only voice.** The voice picker, the computer's voices and *Use the defaults* are gone from *Settings → Voice and captions*. Speed is now three buttons: **Slower**, **Normal** (Monika's own pace) or **Faster**. If a sentence has no Monika clip yet, the computer's voice still says that one sentence, so nothing goes silent.

## Validate AI models (testing and R&D)

**Not part of the meditation.** This page tests how well AI models name a sound, for the project's research and its assignment. Sessions never use it and never send anything. Open it from *Settings → Validate AI models → Open the page* (it opens in a new tab, `validate.html`).

It runs the **same 68 clips** every time, so runs can be compared across models, settings and versions. Each clip goes to YAMNet on this computer and to two Gemini models with your own key.

- **Your Gemini key:** paste it and choose *Save and check* (free from [Google AI Studio](https://aistudio.google.com/apikey)). Shhanti asks Google which Gemini models the key can use to listen to a sound clip, and keeps the key only if there are at least two. It stays in this browser, shows only its last 4 characters, and is sent only to Google, in a request header. *Remove key* deletes it. Without a key, only YAMNet runs.
- **The clips** (`benchmark/`): 34 of Shhanti's sounds, 2 clips each, cut from the public ESC-50 dataset: the loudest 3 seconds, mono, 16 kHz. Only recordings licensed CC0 or CC-BY are used; every clip's source and author are in `benchmark/CREDITS.md`. `python3 dev/benchmark/make-benchmark.py <download-folder>` rebuilds them. Sounds ESC-50 doesn't have (doorbell, phone, music, voices, chanting, TV, beep, a pressure cooker…) aren't in this set.
- **The four assignment tasks** are shown as cards at the top, each with its state: (1) connect to Gemini, (2) streaming, (3) JSON that follows a schema, checked, with one retry that includes the errors, (4) a baseline table on two models.
- **Choose the two models:** once the key is saved, every Gemini model it can use to listen to a sound clip is listed under *Choose the two models*. The newest Flash and Flash-Lite are marked *(suggested)* and picked at first; choose any other two, or *None* to leave one out. *Check again* on the key reloads the list if Google adds models.
- **Run:** all 68 clips, one per sound (34) or a quick check (6), the space between clips (8 s by default, to stay under the free tier's per-minute limits), whether Gemini is asked to follow the JSON schema, and whether to play each clip aloud. The table fills in clip by clip (▶ plays a clip; ✓ right, ½ later guess or same group, ✗ wrong).
- **Live replies:** one card each for YAMNet, model A and model B. The Gemini replies stream in as they arrive; each try shows whether it passed the check, and a reply that failed shows the exact errors sent back for the one retry. Click a row in the table to see that clip's replies again.
- **The schema and the check:** the JSON schema, the rules every reply is checked against, the instructions sent with each clip, and a self-test of the check on sample replies.
- **Gemini thinking:** *Low* (the default) or *the model's own default* (Gemini 3 and later think more by default, which is slower). Running both on the same clips shows what thinking adds.
- **20 seconds per model per clip:** each Gemini model gets at most 20 s to answer a clip, everything included (the retry with the errors, and asking again after a busy or rate-limit reply). A model that hasn't answered by then counts as *no answer* for that clip, with where it stalled, and the run moves on to the next clip. Hover over a Gemini cell to see when Google replied, the first event, the first answer text, the finish reason and the thinking setting.
- **Rate limits and busy:** if Google says a model hit its rate limit, or is busy (5xx), the page waits 3 s and asks that model once more, but only if at least 8 s of its 20 s are left; otherwise that clip counts as *no answer*. The wait isn't counted in the model's time. The space between clips (8 s by default) keeps a free key under its per-minute limit.
- **Results:** the baseline table (success, valid JSON, latency) and the full detail: score out of 100 (1 if the first guess is right, ½ if a later guess is or the first guess is in the same group, 0 otherwise), first guess right, valid JSON first try and after one retry, no answer, time to first label and total time, and the most common mistakes. *Copy as text*, *Download CSV* and *Download JSON*; none of them holds audio or your key.
- **Saved runs:** the last 10 stay in this browser, with each model's score; *Show* opens one again.
- The clips each hold one clear sound, so scores are higher than they would be in a real room. *Stop* ends a run early; the clip in progress isn't counted.

**What leaves this computer:** only when you press *Run the benchmark*, and only from this page: each public clip and the fixed instructions, sent to Google with your key. Nothing from your room, your sessions or your settings. On a free key, Google may use what it receives to improve its products; a key with billing turned on keeps it out of that. See Google's Gemini API terms.

**History:** 1.4.0 added the Free or Live AI choice; 1.5.0 compared Gemini with YAMNet on clips of your own room during sessions, with labelling and a scorecard. 1.5.1 moved all of that to this page, on fixed public clips, so meditation never sends anything. An early build of 1.4.0 also had a spoken conversation with a Gemini voice; it was removed.

## New in 1.3.0

### Silent timer
At the top of the check-in screen, choose **Silent timer** instead of **Guided session**. Pick a length (1 to 60 minutes) and, if you like, a softer bell every 2, 5, 10 or 15 minutes. There's no voice: a bell begins the sit, and a bell ends it. If you tick *Listen for doorbells, phones and alarms*, an interruption shows the **I need to go** button without a word, and a smoke or fire alarm still stops the session. Timer sits are saved in your history but don't count toward the Foundation or Flow streak, and stopping one early is fine. Since 1.5.1 the timer tab asks only for the length and the bells: no background sound and no *How settled do you feel?* question, before or after (a background chosen for the timer before then isn't played).

### How often sounds are mentioned (the silence budget)
In *Settings → Listening to the room*, choose **Often**, **Balanced** (the default) or **Rarely**. The note under it says exactly what that means for your next session (the level and length chosen on the check-in), for example "Up to 4 mentions of everyday sounds in this 10-minute session, at least 45 seconds apart." Flow says less, and Foundation Day 5 (sounds as practice) a little more. Doorbells, phones, alarms and the sound check are never limited. The Sounds heard panel shows *not mentioned · silence budget* once the budget is used.

### Pause length
*Settings → Voice and captions → Pauses*: **Shorter**, **Normal** or **Longer**. It changes the breath between the guide's sentences and its fixed pauses. The flexible silences still stretch, so the session still ends on time.

### Safety and support (1.3 to 1.5.0)
- **Safety questions (optional).** A new step in the welcome tour, also in *Settings → Safety and support*: trauma or PTSD, panic attacks, a heart or breathing condition, pregnancy, epilepsy, or a current crisis. Existing users see a one-time *Answer now / Not now* card on the check-in screen. Answers stay in this browser and only change how the practice is offered: a *Looking after yourself* note on the check-in screen, "Stop and ground" highlighted in the session menu, no ripples or moving rings, and the support card shown straight away for a current crisis.
- **Support card.** Fixed text, never generated: Tele-MANAS (India) 14416 and Emergency (India) 112. Open it from the check-in footer (*All support options*), *Settings → Safety and support*, or the gear menu during a session (*Need support now?*), where the guidance keeps playing behind it.
- **After an unsettled session.** If you finish *Unsettled* or *Very unsettled*, or less settled than you started, Shhanti thanks you for being honest and offers a 2-minute grounding and the support numbers.
- **2-minute grounding.** Eyes open, on screen: a slow breathing circle (in 4, out 6) and seven short 5-4-3-2-1 steps that move on by themselves. **Stop and ground** in the session menu ends the session (it doesn't count) and starts it.
- *All of this was removed in 1.5.1 (see above).*

### Workday bells
*Settings → Workday bells* (the Settings button at the top right of the check-in screen): a soft singing-bowl bell and a gentle Chrome notification during working hours (untick *Sound* for the notification alone), every 60 or 90 minutes or 2 hours, between the hours you choose, weekdays only if you like. Chrome asks once to allow notifications when you turn it on. The bells stay quiet while a session is running. Clicking one opens a 1-minute silent sit. *Try one now* shows one straight away.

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

TaPause is now **Shhanti**: the extension name, popup, tour, certificates (`Shhanti-…-Certified.png`) and zip (`shhanti.zip`). Your saved history and settings carry over if you update the old folder in place (see *Install*).

## New in Milestone 7

### The welcome tour

On first use, a short tour runs before anything else; the check-in screen appears only after it. It has seven steps, with Back and Next (the arrow keys work too):

1. **Welcome to Shhanti:** meditation that works with the noise around you, the sound check that starts each session, and why the tutor won't mention every sound.
2. **Foundation first, then Flow:** the two levels, and what earns each certificate (5 days in a row for Foundation, which also unlocks Flow; 7 for Flow).
3. **The streak rule:** one full session a day, no pauses, and a missed day resets the streak.
4. **If you miss a day:** an example week (Mon ✓, Tue ✓, Wed missed, Thu ✓). It shows that the streak goes back to zero but the lessons don't restart: on Thursday the course carries on with Day 3, and certificates are never taken away.
5. **Headphones help,** and what happens with laptop speakers.
6. **The audio stays on this laptop:** why Shhanti asks for the microphone while you meditate, what is and isn't kept, and the one exception, the Word Weave quiz. An **Allow the microphone** button asks Chrome for permission right there and shows the result (allowed, blocked, or not answered yet).
7. **A practice, not therapy:** a one-line note that Shhanti isn't therapy or medical care, and the **How to use this app** video link.

On first use there's no Close button: the last step says **Go to Settings**, where every setting is chosen before the first session (see *New in 1.5.1*). Until 1.5.1 the tour also asked Free or Live AI, with the key (now gone; see *Validate AI models*). The tour is marked as seen only when you reach the end. Closing the tab partway through means it runs again next time.

**Replay it** from **Settings → Tour and help → Replay the tour** (the Settings button at the top right of the check-in screen); afterwards you're back on the Settings page. A replay has a **Close tour** button, and Esc also closes it.

The popup tells a new user *"New here? A one-minute welcome tour comes first."*

### How to use this app (help video)

- The popup has a **How to use this app** link that opens the video in a new tab. The tour's last step and **Settings → Tour and help** link to it too.
- **To add your video:** open `js/config.js` and paste the YouTube link between the quotes:
  ```js
  export const HELP_VIDEO_URL = 'https://www.youtube.com/watch?v=XXXXXXXXXXX';
  ```
  Then reload the extension. Until it's set, the links say *"video coming soon"*.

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

- While you meditate, the microphone audio is analysed in memory on your computer. It is never recorded, saved or sent anywhere. Only the names and times of sounds noticed are kept in the session history.
- **The Word Weave quiz is different, because Gemini has to hear your answers.** Your short spoken replies go to Google's Gemini with your own key. It records only after the beep, until you stop talking (15 seconds at most), and never saves the recordings. On a free key, Google may use them to improve its products. You can type your answers instead, and then the microphone stays off.
- The microphone is on only during a session, during a Word Weave game played by voice, or during the microphone test in *Settings → Listening to the room*.
- Settings, history and certificates stay in this browser.
- Permissions: `storage`, `alarms` and `offscreen` (workday bells and their sound) and, only if you turn on workday bells, `notifications`.
- **Meditation never sends anything.** Two separate pages do, only when you use them, and only to Google with your key: *Word Weave* (your request, your replies and the game so far) and *Validate AI models* (its own public clips).
- The only other things that use the internet are the help video (it opens on YouTube, in a new tab) and computer voices marked "(online)" (the script text goes to the voice provider). The app tells you about each. Shhanti's own voices (Monika) play from inside the extension and send nothing.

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

**Monika** is the only voice (since 1.5.1). In **Settings → Voice and captions** (the Settings button at the top right of the check-in screen) you choose her speed (**Slower**, **Normal** or **Faster**), the pauses, captions and full screen, and press **Hear Monika** to preview her. None of these is preset: each is chosen once before the first session.

- **Monika** is built into the extension. She sounds the same on every computer, works offline, and needs nothing installed.
- **A safety net:** a sentence with no Monika clip yet is said by the computer's own voice (Indian English first), so the guide never goes silent. That's the only time another voice is heard.
- **Mac:** Samantha, Daniel, Karen and Moira are on-device voices. You can download better ones in System Settings → Accessibility → Spoken Content.
- **Windows:** Microsoft voices (Zira, David, Hazel…) are on-device. You can add more in Settings → Time & language → Speech.
- **"(online)" voices:** these include Chrome's "Google UK English Female". They often sound more natural, but the script text is sent to the voice provider to be spoken.
- **No English voice installed:** Monika still speaks. (If the computer's voice were needed and there were none, the session would run with captions only.)

## Building the zip

```bash
bash dev/build.sh
```

This writes `shhanti.zip` next to the source folder, leaving out `dev/`, `docs/` and `SCRIPTS.md`. It runs on macOS and Linux and needs `zip`.

The other dev scripts: `node dev/check-scripts.mjs` checks the timing of every script combination (with the default voice's real clip lengths), `node dev/export-scripts.mjs` rewrites `SCRIPTS.md`, `dev/make-ambient.py` remakes the background sounds, and `python3 dev/benchmark/make-benchmark.py <download-folder>` rebuilds the benchmark clips (see *The fixed-clip benchmark*).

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
- **Settings used:** `eleven_multilingual_v2`, speed 0.9, stability 0.6, similarity 0.75, style 0; the clips are trimmed and saved as Opus (32 kbps mono, about 7.6 MB per voice).
- After making clips, run `node dev/check-scripts.mjs` to confirm every session still fits its time.

## Project layout

```
manifest.json         Manifest V3: "storage" permission, and 'wasm-unsafe-eval' so the sound model can run
popup.html            toolbar launcher
room.html             meditation room: welcome tour, check-in, session, results
quiz.html             Word Weave, the eyes-closed listening quiz
validate.html         Validate AI models (testing and R&D): the fixed clips through YAMNet and two Gemini models
benchmark/            the 68 fixed clips (ESC-50) and their credits, for validate.html
certificate.html      certificates: drawn on a canvas, optional name, save as PNG
css/                  styles
js/config.js          help-video URL, tour version, helpline, mood labels
js/tour.js            the welcome tour, and the help-video links
js/room.js            room screens and session lifecycle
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
js/validate.js        the Validate AI models page: runs, live replies, the schema self-test, results
js/quiz.js            the Word Weave page: setup, the game screen, Gemini's steps, results
js/quiz-agent.js      the agent loop between Gemini and the tools
js/quiz-tools.js      the four tools Gemini can call, and their error messages
js/quiz-patterns.js   builds the word patterns and counts them (no AI)
js/quiz-lines.js      every line Monika can say in the quiz
js/quiz-voice.js      plays the quiz's voice clips on a steady beat
js/reply-recorder.js  records a short spoken reply, and notices noise behind it
js/live.js            the Gemini key (Word Weave and the validate page): checking it with Google, and the key form
js/sound-ids.js       the 54 sound labels shared by YAMNet and Gemini
js/sound-compare.js   one clip to YAMNet and two Gemini models: streaming, JSON check, one retry
js/scorecard.js       the validate page's scores: accuracy, valid JSON, speed, export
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
| 7 | Welcome tour, help video link, polish | Done |
| 1.2 | Shhanti's own voice (Monika; Viraj to follow), more sounds recognised, and the new name | Done |
| 1.3 | Silent timer, silence budget, pause length, safety questions and support card, grounding, workday bells | Done |
| 1.4 | Free or Live AI: your own Gemini key | Done |
| 1.5 | Live AI compares sound models: clips by loudness, Gemini vs YAMNet in a fixed JSON format, labelling, scorecard and export | Done |
| 1.5.1 | Safety questions and support removed; popup Meditate and Settings buttons; a Settings page (voice, listening, workday bells, help) where every choice is required before the first session; comparing sound models moved out of sessions to the Validate AI models page; Monika only; a simpler silent timer | Done |
| 1.6 | Word Weave: an eyes-closed listening quiz run by a Gemini agent with four tools; 106 new Monika clips | Done |

Shhanti is a wellbeing practice, not therapy or medical care.
