// The shared sound vocabulary for comparing sound models: 52 short sound IDs in 7 groups, plus
// "other" and "silence". YAMNet's labels and the Gemini models' answers are both turned into these
// IDs, so every model answers in the same words and can be scored against the user's own label.
//
// This is separate from the guide's sound names in js/sounds.js on purpose: the guide's behaviour
// doesn't change. Here a few sounds are split out (a sneeze from a cough, chanting from singing…),
// the meditator's own body sounds get their own group, and some YAMNet labels the guide ignores
// (music styles, water sounds, a hum) are counted.
import { SOUNDS } from './sounds.js';

export const GROUPS = ['animals', 'traffic', 'household', 'voices', 'body', 'weather', 'interruptions'];

// [id, group, how it's shown, the guide's name in js/sounds.js (its YAMNet labels come along), hint for the models]
const TABLE = [
  ['dog', 'animals', 'a dog barking', 'a dog barking', 'barking, growling, a dog whining'],
  ['cat', 'animals', 'a cat', 'a cat', 'meowing, purring, cats fighting'],
  ['birds', 'animals', 'birds', 'birds', 'birdsong, pigeons cooing, parrots, owls (not a crow or a rooster)'],
  ['crow', 'animals', 'a crow', 'a crow', 'a crow cawing'],
  ['rooster', 'animals', 'a rooster', 'a rooster', 'a rooster crowing, hens clucking'],
  ['animal', 'animals', 'animals nearby', 'animals nearby', 'any other animal: cows, goats, monkeys, ducks, frogs'],
  ['insects', 'animals', 'insects', 'insects', 'crickets, mosquitoes, flies, bees buzzing'],
  ['horn', 'traffic', 'a horn', 'a horn', 'a car, bus, truck or auto-rickshaw horn'],
  ['motorbike', 'traffic', 'a motorbike', 'a motorbike', 'a motorbike, scooter or auto-rickshaw engine'],
  ['traffic', 'traffic', 'traffic', 'traffic', 'cars, buses, trucks, road noise, a vehicle reversing'],
  ['train', 'traffic', 'a train', 'a train', 'a train, metro or train horn'],
  ['plane', 'traffic', 'a plane overhead', 'a plane overhead', 'an aeroplane or jet overhead'],
  ['helicopter', 'traffic', 'a helicopter', 'a helicopter', 'a helicopter'],
  ['door', 'household', 'a door', 'a door', 'a door opening, closing or slamming, a cupboard, a drawer'],
  ['footsteps', 'household', 'footsteps', 'footsteps', 'someone walking or running'],
  ['dishes', 'household', 'dishes in the kitchen', 'dishes in the kitchen', 'vessels, pots, cutlery, chopping, frying'],
  ['water', 'household', 'running water', 'running water', 'a tap, a bucket filling, a flush, dripping, boiling, a stream'],
  ['typing', 'household', 'typing', 'typing', 'a keyboard, a typewriter'],
  ['tv_radio', 'household', 'a TV or radio', 'a TV or radio', 'a TV or radio playing'],
  ['music', 'household', 'music nearby', 'music nearby', 'music or an instrument nearby, Bollywood, Carnatic, a wedding band'],
  ['appliance', 'household', 'an appliance', 'an appliance', 'a mixer grinder, a water pump or motor, a fan, an AC, a vacuum cleaner, a hum'],
  ['clock', 'household', 'a clock ticking', 'a clock ticking', 'a clock ticking'],
  ['construction', 'household', 'construction work', 'construction work', 'drilling, hammering, sawing, power tools'],
  ['bang', 'household', 'a bang', 'a bang', 'a single bang, thud, crash or something breaking'],
  ['whistle', 'household', 'a whistle', 'a whistle', 'a pressure cooker whistle, a kettle, someone whistling with a whistle'],
  ['bells', 'household', 'bells', 'bells', 'temple or pooja bells, wind chimes, a gong'],
  ['fireworks', 'household', 'fireworks', 'fireworks', 'crackers, fireworks, explosions'],
  ['beep', 'household', 'a beep', 'a beep', 'an electronic beep, an inverter or UPS beep, a microwave beep'],
  ['notification', 'household', 'a notification', null, 'a phone or computer notification: a ping, a ding, a message tone'],
  ['voices', 'voices', 'voices', 'voices', 'people talking, a crowd, a loudspeaker announcement'],
  ['shout', 'voices', 'someone calling out', 'someone calling out', 'someone shouting or calling out, a street vendor calling'],
  ['laughter', 'voices', 'laughter', 'laughter', 'laughing, giggling'],
  ['singing', 'voices', 'singing', 'singing', 'someone singing or humming (not prayers or chanting)'],
  ['chanting', 'voices', 'chanting', null, 'prayers, mantras, bhajans, aarti, a call to prayer'],
  ['clapping', 'voices', 'clapping or cheering', 'clapping or cheering', 'clapping, applause, cheering'],
  ['children', 'voices', 'children', null, 'children playing, talking or shouting'],
  ['cough', 'body', 'a cough', 'a cough', 'a cough, clearing the throat'],
  ['sneeze', 'body', 'a sneeze', null, 'a sneeze'],
  ['breathing', 'body', 'heavy breathing', null, 'loud or heavy breathing, panting, gasping, sniffing'],
  ['sigh', 'body', 'a sigh', null, 'a sigh, a groan'],
  ['snoring', 'body', 'someone snoring', 'someone snoring', 'snoring'],
  ['crying', 'body', 'someone crying', null, 'an adult or older child crying or sobbing (a baby is "baby")'],
  ['rain', 'weather', 'rain', 'rain', 'rain'],
  ['thunder', 'weather', 'thunder', 'thunder', 'thunder'],
  ['wind', 'weather', 'wind', 'wind', 'wind, leaves rustling'],
  ['doorbell', 'interruptions', 'the doorbell', 'the doorbell', 'a doorbell'],
  ['knock', 'interruptions', 'a knock at the door', 'a knock at the door', 'knocking'],
  ['phone', 'interruptions', 'a phone ringing', 'a phone ringing', 'a phone ringing, a ringtone'],
  ['baby', 'interruptions', 'a baby crying', 'a baby crying', 'a baby crying'],
  ['smoke_alarm', 'interruptions', 'a smoke or fire alarm', 'a smoke or fire alarm', 'a smoke or fire alarm'],
  ['alarm', 'interruptions', 'an alarm', 'an alarm', 'an alarm clock, a buzzer, a car alarm'],
  ['siren', 'interruptions', 'a siren', 'a siren', 'an ambulance, police or fire siren'],
];

export const SPECIAL = {
  other: { id: 'other', group: null, name: 'something else', hint: 'a clear sound that fits none of the above: say what it was in "detail"' },
  silence: { id: 'silence', group: null, name: 'nothing clear', hint: 'nothing clear: silence, or only steady background noise' },
};

export const SOUND_IDS = TABLE.map(([id, group, name, guideName, hint]) => ({ id, group, name, guideName, hint }));
export const ALL_IDS = [...SOUND_IDS.map((s) => s.id), 'other', 'silence'];
const BY_ID = new Map([...SOUND_IDS.map((s) => [s.id, s]), ...Object.entries(SPECIAL)]);

export const soundInfo = (id) => BY_ID.get(id) ?? null;
export const groupOf = (id) => BY_ID.get(id)?.group ?? null;
export const nameOf = (id) => BY_ID.get(id)?.name ?? id;

// YAMNet label → sound ID. Starts from the guide's table, then the changes for comparing.
export const YAMNET_TO_ID = new Map();
const idForGuideName = new Map(SOUND_IDS.filter((s) => s.guideName).map((s) => [s.guideName, s.id]));
for (const [label, sound] of SOUNDS) YAMNET_TO_ID.set(label, idForGuideName.get(sound.name));

const MUSIC_STYLES = ['Pop music', 'Hip hop music', 'Beatboxing', 'Rock music', 'Heavy metal', 'Punk rock', 'Grunge',
  'Progressive rock', 'Rock and roll', 'Psychedelic rock', 'Rhythm and blues', 'Soul music', 'Reggae', 'Country',
  'Swing music', 'Bluegrass', 'Funk', 'Folk music', 'Middle Eastern music', 'Jazz', 'Disco', 'Classical music', 'Opera',
  'Electronic music', 'House music', 'Techno', 'Dubstep', 'Drum and bass', 'Electronica', 'Electronic dance music',
  'Ambient music', 'Trance music', 'Music of Latin America', 'Salsa music', 'Flamenco', 'Blues', 'Music for children',
  'New-age music', 'Vocal music', 'A capella', 'Music of Africa', 'Afrobeat', 'Christian music', 'Gospel music',
  'Music of Asia', 'Carnatic music', 'Music of Bollywood', 'Ska', 'Traditional music', 'Independent music', 'Song',
  'Background music', 'Theme music', 'Jingle (music)', 'Soundtrack music', 'Lullaby', 'Video game music',
  'Christmas music', 'Dance music', 'Wedding music', 'Happy music', 'Sad music', 'Tender music', 'Exciting music',
  'Angry music', 'Scary music', 'Rapping', 'Yodeling'];
const EXTRA = {
  music: MUSIC_STYLES,
  water: ['Water', 'Drip', 'Trickle, dribble', 'Boiling', 'Gurgling', 'Stream', 'Waterfall', 'Ocean', 'Waves, surf', 'Splash, splatter', 'Gush'],
  appliance: ['Hum', 'Whir'],
  sneeze: ['Sneeze'],
  chanting: ['Chant', 'Mantra'],
  children: ['Children playing', 'Children shouting', 'Child speech, kid speaking'],
  notification: ['Ding', 'Ping', 'Chirp tone'],
  breathing: ['Breathing', 'Wheeze', 'Gasp', 'Pant', 'Snort', 'Sniff'],
  sigh: ['Sigh', 'Groan'],
  crying: ['Crying, sobbing', 'Whimper', 'Wail, moan'],
};
for (const [id, labels] of Object.entries(EXTRA)) for (const label of labels) YAMNET_TO_ID.set(label, id);

// Broad IDs that YAMNet reports next to a specific one ("Animal" with "Dog"): dropped when a
// specific sound of the same group was heard in the same clip.
const BROAD = new Set(['animal', 'traffic', 'alarm', 'voices']);
const YAMNET_MIN = 0.2;

// YAMNet's labels for a whole clip ([{name, score}], best per label) → the comparison answer:
// {sounds: [{label, confidence, detail}]}, at most three, most confident first.
export function yamnetAnswer(categories, { min = YAMNET_MIN } = {}) {
  const best = new Map(); // id → {score, label}
  for (const c of categories) {
    const id = YAMNET_TO_ID.get(c.name);
    if (!id || c.score < min) continue;
    if ((best.get(id)?.score ?? 0) < c.score) best.set(id, { score: c.score, label: c.name });
  }
  for (const id of [...best.keys()]) {
    if (!BROAD.has(id)) continue;
    const g = groupOf(id);
    if ([...best.keys()].some((o) => o !== id && !BROAD.has(o) && groupOf(o) === g)) best.delete(id);
  }
  const sounds = [...best].sort((a, b) => b[1].score - a[1].score).slice(0, 3)
    .map(([label, h]) => ({ label, confidence: Math.round(h.score * 100) / 100, detail: `YAMNet: ${h.label}` }));
  if (sounds.length) return { sounds };
  // Nothing in the list was heard clearly. A clear sound outside the list is "other"; weak guesses
  // and room tone are "silence".
  const ROOM_TONE = /^(Silence|Inside, |Outside, |Noise|Environmental noise|Static|Mains hum|White noise|Pink noise|Reverberation|Echo)/;
  const clear = categories.find((c) => c.score >= min && !YAMNET_TO_ID.get(c.name) && !ROOM_TONE.test(c.name));
  if (!clear) return { sounds: [{ label: 'silence', confidence: 1, detail: '' }] };
  return { sounds: [{ label: 'other', confidence: Math.round(clear.score * 100) / 100, detail: `YAMNet: ${clear.name}` }] };
}

// The list the API models choose from, one line per ID, for the request.
export function labelGuide() {
  const lines = [];
  for (const group of GROUPS) {
    lines.push(`${group}:`);
    for (const s of SOUND_IDS.filter((x) => x.group === group)) lines.push(`  ${s.id}: ${s.hint}`);
  }
  lines.push('special:', `  other: ${SPECIAL.other.hint}`, `  silence: ${SPECIAL.silence.hint}`);
  return lines.join('\n');
}
