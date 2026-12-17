# Live Teaching Realism: What Human Meditation Teachers Do Live, and How Close AI Gets (as of Dec 2026)

Scope note: research done 15 Dec 2026, about 25 tool calls. Several JMIR and Nature pages could not be fetched directly, so a few findings rely on search-result summaries; those are marked "[search summary, not fetched]". Older (pre-2023) findings are marked "[older]".

## 1. What skilled teachers do live that recorded apps don't (teacher-competency frameworks)

### Takeaway
The main competency framework (MBI:TAC, 2021 version) treats live responsiveness as central to good teaching. Pacing to the group, choosing when to be silent, "inquiry" dialogue after a practice, relational warmth, and "holding" the group all depend on noticing what is happening in the room right now. Scripted audio cannot do any of these. The framework explicitly marks down teaching that is "consistently rigid".

### Cited Findings
- **MBI:TAC structure.** The Mindfulness-Based Interventions: Teaching Assessment Criteria has 6 domains: (1) coverage, pacing and organisation of the session curriculum; (2) relational skills; (3) embodying mindfulness; (4) guiding mindfulness practices; (5) conveying course themes through interactive inquiry and didactic teaching; (6) holding the group learning environment. Teachers are rated on a 6-band scale adapted from the Dreyfus model (Incompetent → Advanced). It was developed from 2008 by Bangor, Exeter and Oxford for MBSR/MBCT, with versions in 2010, 2018 and 2021. The 2021 version added trauma sensitivity and cross-cultural considerations — [MBI:TAC Summary, Bangor University](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 1 (pacing).** Key features are adherence, "responsiveness and flexibility" in following the curriculum, appropriateness, organisation and session flow. Good teaching is "paced well with a sense of spaciousness, steadiness and lack of time pressure". Low bands are marked by sessions that are "consistently rigid or very unstructured" and by a need to be "more responsive to what is happening in the class, matched to the group/level" — [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 2 (relational skills).** Key features are authenticity and potency, warmth and compassion, "curiosity and respect" (real interest in each participant's experience) and mutuality (a collaborative relationship). Failures include "lack of connection, responsiveness... hesitant style, intellectualisation, and judgemental tone" — [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 3 (embodiment).** Key features are present-moment focus shown "through behaviour and non-verbal communication", present-moment responsiveness to what emerges "within self, within individuals and within the group", steadiness and vitality, allowing, and natural presence. A "sense of hurry" counts against the teacher — [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 4 (guiding practices). This is the most directly relevant domain for voice-guide design.**
  - Language should be "clear, precise, accurate and accessible while conveying spaciousness", in everyday words without jargon.
  - Delivery should have a "rate and rhythm that may be slower than conversational speech yet is not hypnotic or trancelike".
  - The guide should invite rather than order ("to reduce resistance") and should use sense words.
  - It should not use language that implies striving, or that promises the practice will be enjoyable or relaxing.
  - It should sometimes say "the breath" rather than "your breath".
  - It should balance "silence with guidance". The "length of silence can increase with the experience of the group".
  - Wandering of the mind should be framed as a natural part of the practice.
  - Source: [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 5 (inquiry).** Inquiry moves through three "layers": direct experience, reflection on direct experience, and linking both to wider learning. It focuses "on process rather than content". Teachers can also use stories, poems and group exercises. The framework notes that inquiry "relies on there being a skilful relational connection" — [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Domain 6 (holding the group).** Key features are:
  - a learning container (ground rules, safety, confidentiality),
  - managing group development over 8 weeks (beginnings, endings, challenges),
  - moving from "personal to universal learning" (common humanity),
  - a leadership style with "authority and potency without imposing the teacher's views".
  - Source: [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Reliability.** The MBI:TAC is described as the first tool for assessing the integrity of mindfulness-based teaching. Psychometric evidence is "encouraging" but more reliability and validity work is needed — [Griffith et al., PMC7922609](https://pmc.ncbi.nlm.nih.gov/articles/PMC7922609); [Can We Agree What Skilled Mindfulness-Based Teaching Looks Like? (2020)](https://pubmed.ncbi.nlm.nih.gov/33110709/)

### Inferences
- The MBI:TAC can be turned into a design checklist for Shhanti, mapping each domain to what an AI could do:
  - Domain 1 → adaptive pacing and session flow.
  - Domain 2 → warm, curious, non-judgemental dialogue that refers back to the user's own words.
  - Domain 3 → prosody that sounds steady and unhurried (the voice is the guide's only "body").
  - Domain 4 → invitational, jargon-free scripts with deliberate silences that lengthen as the user gains experience.
  - Domain 5 → a post-sit "What did you notice?" conversation that moves from experience to reflection to wider learning.
  - Domain 6 → safety framing, group or common-humanity framing, and course structure across sessions.
- Domains 4 and 5 are the most achievable for AI now. Domain 3 (embodied non-verbal presence) and Domain 6 (a real group) are the hardest.
- The rule "silence length increases with experience" gives a concrete parameter for a beginner-to-pro curve. The "not hypnotic or trancelike" rule warns against over-slowed, breathy TTS.

### Gaps
- I did not retrieve primary iRest or Insight Meditation (IMS, Spirit Rock) teacher-training curricula in this pass, so the claims here rest on the MBI:TAC alone.
- I found no observational or quantitative study of how often or how long teachers pause in live classes.

## 2. Live/teacher-led vs app-based outcomes, adherence, and alliance; conversational and adaptive AI guides (2023-2026)

### Takeaway
I found no rigorous head-to-head study comparing teacher-led and app-based mindfulness on adherence. App engagement is very low in the wild, and human support appears to improve adherence in digital interventions generally. Early 2025-2026 studies of conversational or personalized LLM meditation guides show better engagement than static scripts (MindfulAgents: 0.94 vs 0.40 sessions/day). Samples are small, and none of these studies compared the AI against a human teacher.

### Cited Findings
- **Low real-world retention [older].** In Baumel et al. (2019), the median day-30 retention for mindfulness/meditation apps was 4.7%. That was better than many mental-health apps; breathing apps had a median of 0% — [Baumel et al. 2019, JMIR](https://www.jmir.org/2019/9/e14567)
- **Low engagement in 2026.** In a longitudinal study of the Medito app, 50% of users (328/655) practised 16 minutes or less in total in their first month. A 2026 survey of 536 users in five countries found real-world engagement "notably low" — [JMIR mHealth 2026 e79366](https://mhealth.jmir.org/2026/1/e79366) [search summary, not fetched]
- **Face-to-face vs app vs combined (2024).** A 4-week RCT randomized N=177 university students to face-to-face mindfulness, the 7Mind app, both, or an active control (communication training). Neither mindfulness format outperformed the active control at short, medium or long term. Heavier app use was associated with better body awareness but also with higher stress — [Frontiers in Psychology 2024, 10.3389/fpsyg.2024.1355757](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2024.1355757/pdf) [search summary]
- **Self-reported adherence is inflated.** In a study of 174 undergraduates, app users overstated their practice compared with objective logs, even though they knew their logs would be checked — [Mindfulness 2023, 10.1007/s12671-023-02231-3](https://link.springer.com/article/10.1007/s12671-023-02231-3) [search summary]
- **Human guidance and adherence.** A meta-analysis of guided internet/mobile interventions (cited secondhand in the StudiCare trial) found a moderate adherence advantage for guided versions (SMD = 0.52) and a smaller effectiveness advantage (SMD = −0.27). The effectiveness gain may come mostly from better adherence. Individual trials (e.g., tinnitus, social phobia) found no guided/unguided difference — [StudiCare Mindfulness 3-arm RCT, PMC9965996](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9965996/) [secondhand]
- **Supportive accountability.** A 2026 meta-analysis of digital mindfulness in psychiatric populations frames human support as strengthening adherence through "supportive accountability". A 2026 meta-analysis of self-guided digital mindfulness for health-care workers found benefit for depression, but with low to very low certainty — [JMIR 2026 e90730](https://www.jmir.org/2026/1/e90730) [search summary]
- **Alliance with a generative AI (adjacent field: therapy, not meditation).** Therabot (Heinz, Jacobson et al., NEJM AI 2025; ~210 adults with MDD, GAD or eating-disorder risk; about 106 in the Therabot arm) produced significant symptom reductions at 8 weeks. Users rated their working alliance as comparable to published norms for human outpatient therapists. **Caveat:** this was a comparison against benchmarks, not a head-to-head trial, and the control arm was a waitlist — [Dartmouth press release, Mar 2025](https://tto.dartmouth.edu/news/2025/03/first-therapy-chatbot-trial-yields-mental-health-benefits); [MIT Technology Review, 28 Mar 2025](https://www.technologyreview.com/2025/03/28/1114001/the-first-trial-of-generative-ai-therapy-shows-it-might-help-with-depression/amp/)
- **MindfulAgents (CHI '26, Apr 2026; Wu, Creswell, Xu et al.)** is the strongest current evidence for a conversational, personalized AI meditation guide.
  - **Design.** Three LLM agents:
    - an expert-alignment agent (GPT-4.1 fine-tuned with SFT and DPO on Unified Mindfulness curriculum and expert edits),
    - a reflection chatbot (fine-tuned on 30+ hours of instructor-student dialogue),
    - a personalization agent (uses goal, duration, guidance level, mood, technique and practice history).
  - **Delivery.** Scripts are generated per session and voiced with ElevenLabs.
  - **Expert ratings (1-10).** Base model 5.72 → fine-tuned 7.76 → plus a technique refresher and reflection content 8.51.
  - **Lab study (N=13, within-subjects).** Beat the static-script baseline on self-awareness and stress reduction. 84.6% ranked the static baseline last.
  - **4-week deployment (N=62).** 0.94 vs 0.40 sessions/day against a static expert-aligned baseline (p=0.002, r=0.46). FFMQ mindfulness gains were also significant (p reported inconsistently: .023 vs .006).
  - **Limitations.** 24 of 91 enrolled participants were excluded for completing fewer than 11 lessons, a possible selection bias. Personalization without reflection was not significantly different from the full system.
  - Users described static scripts as "generic" and "distracting". They valued narrating their own situation beforehand.
  - Source: [MindfulAgents, arXiv 2603.06926](https://arxiv.org/html/2603.06926v1)
- **GenAI-DBT pilot RCT (arXiv, 19 Nov 2026).**
  - **Design.** N=45 students (42 completed), 30 days, three arms: a static web resource (n=15), a general LLM chatbot (n=13), and a DBT-specific GenAI system (n=14).
  - **Outcomes.** No group differences in mindfulness (MAAS, p=.54) or emotion regulation (DERS, interaction p=.95). Weekly adherence was descriptively higher for GenAI-DBT: 71.4% vs 53.3% (web) and 42.3% (generic chatbot).
  - **What users disliked about the AI.** Slow responses, "repetitive suggestions across different situations", and a "mechanical tone".
  - **What users liked.** Scenario practice tied to their own lives. Some were more honest because the system was "not a person".
  - The authors state that clinical efficacy is not established. No alliance measure was reported.
  - Source: [GenAI-DBT, arXiv 2611.25428](https://arxiv.org/html/2611.25428)
- **"Tell Me" (arXiv, Nov 2025).** An LLM well-being assistant that generates TTS-voiced guided meditations. It was evaluated within-subjects with only N=10 — [arXiv 2511.14445](https://arxiv.org/pdf/2511.14445) [search summary]
- **AI vs expert meditation content [very weak].** In a 2023 master's thesis, experienced meditators (N=6) rated AI and expert content equally, and novices (N=6) preferred the AI content — [Panguluri 2023, NAU](https://openknowledge.nau.edu/6316/1/Panguluri_2023_comparative_analysis_content_human_expert_vs_artificial.pdf)

### Inferences
- The AI evidence consistently shows that personalization and reflective dialogue raise engagement and frequency. Clear improvements in clinical outcomes have not yet been shown.
- Shhanti's current scripted-clip model is effectively the "StaticAgent" baseline these studies beat. Adding a short pre-sit check-in plus a post-sit reflection dialogue is the evidence-backed next step.
- Some of the human-support adherence benefit ("supportive accountability") may transfer to an AI companion that remembers the user and follows up. This is untested for meditation specifically.

### Gaps
- No RCT compares an AI meditation guide with a live human teacher.
- No meditation-specific study of AI "therapeutic alliance" was found.
- The source and year of the meta-analysis behind SMD 0.52 were not verified.
- Long-term (>3 month) outcomes of AI guides are unknown.

## 3. Voice realism: expressive, low-latency TTS and perception of synthetic vs human voices in meditation

### Takeaway
Studies of mindfulness voices up to 2023 consistently found that untuned TTS loses to the best human voices. The losses were on emotional expressiveness and naturalness, not on clarity. Letting users personalize the voice (pitch, speed, pauses) closed most of the gap. By 2026 commercial TTS offers sub-100 to ~250 ms first audio and steerable emotion, but no meditation-specific perception study using 2025-2026 voices was found.

### Cited Findings
- **Shi, Matarić et al. (USC, HRI 2023 / arXiv Jan 2024) [older generation of TTS].**
  - **Sample.** N=471 online plus N=94 in person, comparing Amazon Polly TTS voices with recorded human therapists for a 2-minute mindfulness practice.
  - **Human vs TTS.** The female human therapist was rated significantly higher than all TTS voices in every embodiment.
  - **Where TTS fell short.** TTS clarity was above neutral (mean 5.35/7), but emotional expressiveness (3.69) and naturalness (3.48) were below neutral.
  - **Personalization.** User-personalized TTS (gender, accent, pitch, speed, break time) beat the best default TTS (r≈0.47-0.51, p<.001). It was not significantly different from the best human voice in two of three embodiments.
  - Participants called default TTS "too robotic" and "emotionless".
  - Source: [arXiv 2401.03581](https://arxiv.org/html/2401.03581)
- **Menhart & Cummings [older, ~2022].** A human voice produced more enjoyment, perceived usefulness and relaxation than a synthetic voice in mindfulness apps. The usefulness penalty for synthetic voices was larger for female voices — [APA PsycNet](https://psycnet.apa.org/fulltext/2023-10946-001.html); [ResearchGate](https://www.researchgate.net/publication/365313847_The_effects_of_voice_qualities_in_mindfulness_meditation_apps_on_enjoyment_relaxation_state_and_perceived_usefulness) [search summary]
- **Scientific Reports 2025.** For AI-generated mindfulness exercises, "trained" AI voices were judged similar to human-led ones on some measures, while untrained AI voices made exercises seem less human. A mismatch between voice personality and context lowered ratings — [Sci Rep 2025, s41598-025-21290-1](https://www.nature.com/articles/s41598-025-21290-1.pdf) [search summary; paywall redirect, not fetched]
- **"Breathe Deep" breath-sensitive coach [older, ~2018].** Users preferred a human coach's voice. Some found synthetic speech "too robotic" and distracting — [ResearchGate](https://www.researchgate.net/publication/327524655_Breathe_Deep_A_Breath-Sensitive_Interactive_Meditation_Coach) [search summary]
- **2026 TTS landscape (vendor or blog comparisons; numbers conflict).**
  - **Cartesia Sonic** leads on latency. Claims range from ~40 ms (Sonic 4, May 2026) to ~82 ms; an independent test measured a median of 248 ms for Sonic 3.6.
  - **ElevenLabs** Flash v2.5 is cited at ~75-100 ms. ElevenLabs v3 is most praised for expressive narration and supports inline audio tags, but needs more prompt engineering.
  - **Hume Octave 2** is cited at ~100-200 ms and is described as the emotional-fidelity leader, steered with natural-language "acting instructions" rather than SSML.
  - **OpenAI** steers delivery with free-text style instructions.
  - Sources: [FutureAGI 2026 comparison](https://futureagi.com/blog/best-text-to-speech-providers-2026/); [Speechify Hume alternatives, Jul 2026](https://speechify.ai/alternatives/hume); [MarkTechPost, 30 May 2026](https://www.marktechpost.com/2026/05/30/best-text-to-speech-tts-models-in-2026-a-benchmark-based-comparison/); [aipedia emotion-aware voice guide](https://aipedia.wiki/guides/best-voice-ai-for-emotion-aware-products/)
- **Two Alibaba "product insights" pages** citing a 2023 fMRI study and an RCT on AI meditation voices could not be verified. Treat them as unreliable — [example](https://www.alibaba.com/product-insights/ai-meditation-guides-vs-recorded-human-led-sessions-do-neural-voice-modulations-reduce-anxiety-effectively.html)

### Inferences
- Expressiveness and naturalness are the gaps, not clarity. For calm guidance, emotion-steerable models (ElevenLabs v3 tags, Hume Octave acting instructions, OpenAI style prompts) target exactly those weak dimensions.
- Shhanti's pre-recorded clips probably beat live TTS on naturalness today. A hybrid is sensible: human or high-quality pre-rendered clips for core guidance, plus live TTS only for responsive lines. The responsive lines should match the clip voice, e.g. a cloned voice used with consent.
- User-adjustable voice parameters (speed, pause length, pitch, gender) are a cheap, evidence-backed improvement.
- Latency matters for conversation (check-ins and Q&A). It matters little during the sit itself, where lines can be pre-generated a few seconds ahead.

### Gaps
- No 2025-2026 peer-reviewed perception study compared current expressive TTS or voice clones against human teachers for meditation.
- No data on synthetic breath sounds or deliberate pausing in TTS for meditation.
- The vendor latency figures are not independently verified.

## 4. Real-time adaptivity: biofeedback and adaptive sessions, and which adaptations improve outcomes

### Takeaway
Adapting to physiology works modestly for narrow physiological targets: just-in-time HRV-triggered breathing prompts produced small, significant short-term HRV increases. Adaptive breathing pacing improves engagement in early studies. EEG neurofeedback (mostly Muse) shows no reliable brain-target effect in RCTs. The adaptations with the best behavioural evidence are content and dialogue personalization (Section 2), not biosignals.

### Cited Findings
- **JITAI microrandomized trials (Schwerdtfeger et al., JMIR 2025; N=60 and N=50).** Brief slow-breathing or attention prompts were triggered by wearable-detected drops in HRV. They produced small but significant HRV increases over the next 10 minutes — [JMIR 2025 e69582](https://www.jmir.org/2025/1/e69582) [search summary, not fetched]
- **Consumer EEG neurofeedback (2025 meta-analysis, mostly Muse trials).** It found "no mechanistic modulation of brain targets" in RCTs or within-participant designs — [JMIR 2025 e68204](https://jmir.org/2025/1/e68204) [search summary, not fetched]
- **Earlier exploratory Muse study [older].** Muse-guided and unassisted relaxation produced equal short-term HRV increases, so neurofeedback added nothing — [PMC6423491](https://pmc.ncbi.nlm.nih.gov/articles/PMC6423491) [search summary]
- **Adaptive cardio-respiratory biofeedback (Tsinghua, CHI 2026).** A hand-worn device adapted breathing guidance to heart and respiration signals. It reported better engagement and training efficacy than static pacing [preliminary] — [Tsinghua PDF](https://pi.cs.tsinghua.edu.cn/wp-content/uploads/2026/04/3772318.3790488.pdf) [search summary]
- **HRV biofeedback vs fixed paced breathing (~6/min) [older, 2022].** No clear winner in the snippets — [Frontiers in Computer Science 2022](https://www.frontiersin.org/articles/10.3389/fcomp.2022.926649). A 2025 review and a 2026 review note heterogeneous response, including "autonomic non-responsiveness" in some individuals — [Applied Psychophysiology and Biofeedback 2025](https://link.springer.com/article/10.1007/s10484-025-09750-w) [search summary]

### Inferences
- For a Chrome extension without wearables, the realistic adaptive signals are microphone-based. Options are room-noise events (already handled by YAMNet), possibly breath audio, user speech in check-ins, and behaviour (skips, pauses, session length, time of day, streaks). Physiology adds limited proven value beyond these.
- Responding to room noises with acceptance-framed guidance ("let the sound of the dog be part of the field of hearing") matches the MBI:TAC's emphasis on present-moment responsiveness. It is a real differentiator, though I found no outcome study on it.

### Gaps
- No Apple Watch Mindfulness, Calm or Headspace documentation on live session adaptation was retrieved.
- No studies were found on microphone-based breath detection for guided meditation from 2023-2026. "Breathe Deep" [older] is the nearest example.
- No studies were found on adapting to ambient noise in meditation.

## 5. Group and community presence: live group sits, "sitting together", ambient co-presence

### Takeaway
Group or simulated-group practice reliably raises perceived social connection. The claim that groups improve consistency is plausible, but in my searches it was supported only by non-controlled sources. Even simulated co-presence (seeing others meditate on video) increased connectedness in a small pilot.

### Cited Findings
- **Hanley et al. (2022) pilot [older].** Novices who practised in a video-simulated group, or watched others meditate, reported more social connectedness and similar gains in state mindfulness. The sample was small and the group was simulated, not live — [Mindfulness 2022, 10.1007/s12671-022-01856-0](https://d-nb.info/1264741944/34) [search summary]
- **Group vs individual chanting (Frontiers 2021) [older].** Both formats improved mood. The group format gave no clear social-connection advantage, contrary to the authors' hypothesis — [Frontiers in Psychology 2021](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.647632/pdf)
- **"Social Noting" online meditation thesis (Lesley).** Group practice showed greater perceived social connection and accountability. The author calls for research on synchronous interactive group video, because the prerecorded format limited conclusions — [Lesley DigitalCommons](https://digitalcommons.lesley.edu/cgi/viewcontent.cgi?article=1088&context=mindfulness_theses)
- **Mind-wandering in individual vs group mindfulness.** A study exists, but I could not see its findings — [ResearchGate](https://www.researchgate.net/publication/413724649_Mind-wandering_dynamics_during_individual_vs_group_mindfulness_meditation)
- **Group membership and consistency.** The claim that membership boosts consistency through social commitment appears in blogs, not in controlled data — [example blog](https://www.nottldr.com/MindfulMoment/the-group-meditation-effect-nobody-talks-about-0mtpd0r)

### Inferences
- Cheap ambient co-presence could give some of the connectedness benefit without real-time video. Examples are "N others are sitting now", scheduled synchronous sits, and the guide using common-humanity language (MBI:TAC Domain 6, "personal to universal learning").
- An AI cannot supply the actual group. Framing that is honest about this ("people around the world are sitting with you", if true) is better than fabricated presence.

### Gaps
- I found no controlled study on whether live online group sits (e.g., Insight Timer live events) improve adherence.
- I found no product data from Insight Timer, Calm or Headspace on group features.

## 6. Hardest parts to make realistic, and known failure modes

### Takeaway
The documented failure modes are:
- generic or repetitive content,
- a mechanical or emotionless tone,
- slow responses,
- voice/context mismatch,
- distracting artefacts.

The teaching framework adds pacing that is too rigid or rushed, too little silence, directive (non-invitational) language, and promising relaxation. The hardest elements to replicate are embodied presence, real group holding, and real attunement during inquiry.

### Cited Findings
- **Generic content.** Static scripts were called "generic" and "distracting" by MindfulAgents participants — [arXiv 2603.06926](https://arxiv.org/html/2603.06926v1)
- **Repetition, tone and lag.** GenAI-DBT users reported "repetitive suggestions across different situations", a "mechanical tone" and slow responses — [arXiv 2611.25428](https://arxiv.org/html/2611.25428)
- **Robotic voice and embodiment.** Default TTS was "too robotic" and "emotionless". Pairing a voice with an embodiment (robot) lowered ratings for one voice. Motor noise was distracting — [arXiv 2401.03581](https://arxiv.org/html/2401.03581)
- **Voice/context mismatch.** A mismatch between voice personality and context reduced ratings of AI mindfulness exercises — [Sci Rep 2025](https://www.nature.com/articles/s41598-025-21290-1.pdf) [search summary]
- **Teaching failures (MBI:TAC).**
  - Sessions that are "consistently rigid", too slow or too fast.
  - Language that conveys striving or that promises the body will relax.
  - A "sense of hurry".
  - Delivery that is "hypnotic or trancelike".
  - Imbalance between silence and guidance.
  - Missing trauma-sensitivity.
  - Source: [MBI:TAC Summary](https://mbitac.bangor.ac.uk/documents/MBITACsummary0517.pdf)
- **Disclosure effects (adjacent clinical studies).** Perceived human authorship raised ratings of psychological advice even when raters could not tell AI from expert text. Participants preferred human support even when they rated LLM responses as more supportive — summarised in [search results; primary sources not fetched, see PMC12169703](https://pmc.ncbi.nlm.nih.gov/articles/PMC12169703/)

### Inferences
Hardest to replicate, roughly in order:
1. Embodied, non-verbal presence and seeing the student's body and posture. These are impossible without a camera, which is privacy-heavy.
2. A real group container.
3. Skilful live inquiry with real attunement. LLMs can follow the three-layer structure but tend toward generic validation.
4. Judging silence: when not to speak.

Likely failure modes for Shhanti specifically:
- **Over-reacting to YAMNet events.** Commenting on every noise would break silence. Rate-limiting and a "silence budget" that grows with user experience fit the MBI:TAC guidance.
- **Repeated stock phrases across sessions.** Variation and memory are needed.
- **Prosody mismatch** between pre-recorded clips and live TTS.
- **Over-claiming humanness.**

### Gaps
- I found no peer-reviewed study specifically on over-talking or interrupting silence by AI meditation guides.
- I found no empirical "uncanny valley" study for meditation voices using 2025-2026 TTS.
