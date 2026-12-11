// Maps YAMNet's 521 sound labels to the six groups in the spec, and turns frame-by-frame
// scores into sound events: a sound counts once it persists for ~0.5 s (two windows in a row)
// or is heard very clearly, and counts again only after it has stopped for a few seconds.
// Left unmapped on purpose: music genres ("Music" covers them), the meditator's own body sounds
// (breathing, sighs, crying…) and the synthetic voice, and room acoustics (silence, hum, static…).

export const GROUP_NAMES = {
  animals: 'Animals',
  traffic: 'Traffic',
  household: 'Household',
  voices: 'Voices',
  weather: 'Weather',
  interruptions: 'Interruptions',
};

// Instruments someone might be playing or practising nearby: all "music nearby".
// (The singing bowl is left out: it is Shhanti's own bell. Bells have their own entry.)
const INSTRUMENTS = ['Musical instrument', 'Plucked string instrument', 'Guitar', 'Electric guitar', 'Bass guitar', 'Acoustic guitar',
  'Steel guitar, slide guitar', 'Tapping (guitar technique)', 'Strum', 'Banjo', 'Sitar', 'Mandolin', 'Zither', 'Ukulele',
  'Keyboard (musical)', 'Piano', 'Electric piano', 'Organ', 'Electronic organ', 'Hammond organ', 'Synthesizer', 'Sampler',
  'Harpsichord', 'Percussion', 'Drum kit', 'Drum machine', 'Drum', 'Snare drum', 'Rimshot', 'Drum roll', 'Bass drum', 'Timpani',
  'Tabla', 'Cymbal', 'Hi-hat', 'Wood block', 'Tambourine', 'Rattle (instrument)', 'Maraca', 'Mallet percussion',
  'Marimba, xylophone', 'Glockenspiel', 'Vibraphone', 'Steelpan', 'Orchestra', 'Brass instrument', 'French horn', 'Trumpet',
  'Trombone', 'Bowed string instrument', 'String section', 'Violin, fiddle', 'Pizzicato', 'Cello', 'Double bass',
  'Wind instrument, woodwind instrument', 'Flute', 'Saxophone', 'Clarinet', 'Harp', 'Harmonica', 'Accordion', 'Bagpipes',
  'Didgeridoo', 'Shofar', 'Theremin'];

// [group, how the tutor names it, ...YAMNet labels]
const SOUND_TABLE = [
  ['animals', 'a dog barking', 'Dog', 'Bark', 'Yip', 'Howl', 'Bow-wow', 'Growling', 'Whimper (dog)', 'Canidae, dogs, wolves'],
  ['animals', 'a cat', 'Cat', 'Purr', 'Meow', 'Hiss', 'Caterwaul'],
  ['animals', 'birds', 'Bird', 'Bird vocalization, bird call, bird song', 'Chirp, tweet', 'Squawk', 'Pigeon, dove', 'Coo', 'Owl', 'Hoot', 'Bird flight, flapping wings'],
  ['animals', 'a crow', 'Crow', 'Caw'],
  ['animals', 'a rooster', 'Fowl', 'Chicken, rooster', 'Cluck', 'Crowing, cock-a-doodle-doo'],
  ['animals', 'animals nearby', 'Animal', 'Domestic animals, pets', 'Livestock, farm animals, working animals', 'Horse', 'Clip-clop', 'Neigh, whinny', 'Cattle, bovinae', 'Moo', 'Pig', 'Oink', 'Goat', 'Bleat', 'Sheep', 'Turkey', 'Gobble', 'Duck', 'Quack', 'Goose', 'Wild animals', 'Rodents, rats, mice', 'Mouse', 'Frog', 'Croak'],
  ['animals', 'insects', 'Insect', 'Cricket', 'Mosquito', 'Fly, housefly', 'Buzz', 'Bee, wasp, etc.'],
  ['traffic', 'a horn', 'Vehicle horn, car horn, honking', 'Toot', 'Air horn, truck horn'],
  ['traffic', 'a motorbike', 'Motorcycle'],
  ['traffic', 'traffic', 'Vehicle', 'Motor vehicle (road)', 'Car', 'Car passing by', 'Truck', 'Bus', 'Traffic noise, roadway noise', 'Engine', 'Light engine (high frequency)', 'Medium engine (mid frequency)', 'Heavy engine (low frequency)', 'Engine starting', 'Idling', 'Accelerating, revving, vroom', 'Engine knocking', 'Air brake', 'Reversing beeps', 'Skidding', 'Tire squeal', 'Race car, auto racing', 'Car alarm', 'Ice cream truck, ice cream van', 'Bicycle', 'Bicycle bell'],
  ['traffic', 'a train', 'Rail transport', 'Train', 'Train whistle', 'Train horn', 'Railroad car, train wagon', 'Train wheels squealing', 'Subway, metro, underground'],
  ['traffic', 'a plane overhead', 'Aircraft', 'Aircraft engine', 'Jet engine', 'Propeller, airscrew', 'Fixed-wing aircraft, airplane'],
  ['traffic', 'a helicopter', 'Helicopter'],
  ['household', 'a door', 'Door', 'Sliding door', 'Slam', 'Cupboard open or close', 'Drawer open or close', 'Squeak', 'Creak'],
  ['household', 'footsteps', 'Walk, footsteps', 'Run', 'Shuffle'],
  ['household', 'dishes in the kitchen', 'Dishes, pots, and pans', 'Cutlery, silverware', 'Chopping (food)', 'Frying (food)', 'Sizzle', 'Clatter', 'Chink, clink'],
  ['household', 'running water', 'Water tap, faucet', 'Sink (filling or washing)', 'Bathtub (filling or washing)', 'Toilet flush', 'Pour', 'Fill (with liquid)'],
  ['household', 'typing', 'Typing', 'Typewriter', 'Computer keyboard'],
  ['household', 'a TV or radio', 'Television', 'Radio'],
  ['household', 'music nearby', 'Music', ...INSTRUMENTS],
  ['household', 'an appliance', 'Microwave oven', 'Blender', 'Vacuum cleaner', 'Hair dryer', 'Mechanical fan', 'Air conditioning', 'Sewing machine', 'Electric shaver, electric razor', 'Electric toothbrush', 'Printer'],
  ['household', 'a clock ticking', 'Clock', 'Tick', 'Tick-tock'],
  ['household', 'construction work', 'Tools', 'Hammer', 'Jackhammer', 'Sawing', 'Power tool', 'Drill', 'Sanding', 'Filing (rasp)', 'Lawn mower', 'Chainsaw'],
  ['household', 'a bang', 'Bang', 'Thump, thud', 'Smash, crash', 'Breaking', 'Shatter'],
  ['household', 'a whistle', 'Whistle', 'Steam whistle', 'Steam'],
  ['household', 'bells', 'Bell', 'Church bell', 'Chime', 'Wind chime', 'Jingle bell', 'Change ringing (campanology)', 'Tubular bells', 'Gong', 'Cowbell'],
  ['household', 'fireworks', 'Fireworks', 'Firecracker', 'Explosion', 'Boom', 'Burst, pop', 'Gunshot, gunfire', 'Cap gun', 'Machine gun'],
  ['household', 'a beep', 'Beep, bleep', 'Ping', 'Ding'],
  ['voices', 'voices', 'Speech', 'Child speech, kid speaking', 'Conversation', 'Narration, monologue', 'Babbling', 'Whispering', 'Chatter', 'Crowd', 'Hubbub, speech noise, speech babble', 'Children playing'],
  ['voices', 'someone calling out', 'Shout', 'Bellow', 'Whoop', 'Yell', 'Children shouting', 'Screaming'],
  ['voices', 'laughter', 'Laughter', 'Baby laughter', 'Giggle', 'Snicker', 'Belly laugh', 'Chuckle, chortle'],
  ['voices', 'singing', 'Singing', 'Choir', 'Chant', 'Mantra', 'Child singing', 'Humming'],
  ['voices', 'a cough', 'Cough', 'Sneeze', 'Throat clearing'],
  ['voices', 'clapping or cheering', 'Clapping', 'Applause', 'Cheering'],
  ['voices', 'someone snoring', 'Snoring'],
  ['weather', 'rain', 'Rain', 'Raindrop', 'Rain on surface'],
  ['weather', 'thunder', 'Thunder', 'Thunderstorm'],
  ['weather', 'wind', 'Wind', 'Rustling leaves'],
  ['interruptions', 'the doorbell', 'Doorbell', 'Ding-dong'],
  ['interruptions', 'a knock at the door', 'Knock'],
  ['interruptions', 'a phone ringing', 'Telephone', 'Telephone bell ringing', 'Ringtone', 'Telephone dialing, DTMF', 'Dial tone', 'Busy signal'],
  ['interruptions', 'a baby crying', 'Baby cry, infant cry'],
  ['interruptions', 'a smoke or fire alarm', 'Smoke detector, smoke alarm', 'Fire alarm'],
  ['interruptions', 'an alarm', 'Alarm', 'Alarm clock', 'Buzzer'],
  ['interruptions', 'a siren', 'Siren', 'Civil defense siren', 'Police car (siren)', 'Ambulance (siren)', 'Fire engine, fire truck (siren)', 'Emergency vehicle'],
];

export const SOUNDS = new Map();
for (const [group, name, ...labels] of SOUND_TABLE) {
  for (const label of labels) SOUNDS.set(label, { group, name });
}

// Thresholds to tune with real rooms. Alarms get a lower bar because missing one matters more.
const THRESHOLD = { interruptions: 0.25, default: 0.3 };
// A knock is an interruption, but tapping and thuds can look like one: it keeps the ordinary bar.
const NAME_THRESHOLD = { 'a knock at the door': 0.3 };
const CLEAR = 0.5; // one window this confident is enough
const GAP_MS = 2500; // silence needed before the same sound counts again
// Broad labels that YAMNet reports alongside a specific one ("Animal" with "Cat"); they only count on their own.
const GENERIC = new Set(['animals nearby', 'traffic', 'an alarm']);
// Sounds that count again every so often while they continue. Smoke and fire alarms beep every
// second, so they reach the third detection, and stop the session, within a few seconds.
const REPEAT_MS = { 'a smoke or fire alarm': 1000 };
// Vague sounds that are usually part of something more specific heard at the same time: a beep from
// the smoke alarm, a ring from the doorbell, a bang from crackers or thunder. They only count on their own.
const OVERRIDDEN_BY = {
  'a beep': ['a smoke or fire alarm', 'an alarm', 'a phone ringing', 'the doorbell', 'traffic', 'an appliance'],
  bells: ['the doorbell', 'a phone ringing', 'an alarm', 'a smoke or fire alarm', 'traffic'],
  'a whistle': ['a train', 'a smoke or fire alarm', 'an alarm', 'traffic', 'a siren'],
  'a bang': ['fireworks', 'thunder', 'a knock at the door'],
  fireworks: ['thunder'],
};

export class SoundDetector {
  constructor({ hopMs = 500, onEvent = () => {} } = {}) {
    this.hopMs = hopMs;
    this.onEvent = onEvent;
    this.active = new Map(); // sound name → {hits, lastSeen, counted}
    this.muted = []; // [{until, test(sound, label)}]
    this.ignored = new Set(); // sound names ignored for the whole session (the background sound's own)
  }

  reset() {
    this.active.clear();
    this.muted = [];
    this.ignored = new Set();
  }

  setIgnored(names = []) {
    this.ignored = new Set(names);
  }

  // Ignore matching sounds until a time, e.g. voices while the tutor speaks, or the doorbell right after our own bell.
  mute(ms, test, now = performance.now()) {
    this.muted.push({ until: now + ms, test });
  }

  isMuted(sound, label, now) {
    this.muted = this.muted.filter((m) => m.until > now);
    return this.muted.some((m) => m.test(sound, label));
  }

  // categories: [{name, score}] for one window; now: ms timestamp. Returns the events emitted.
  process(categories, now = performance.now(), { tutorSpeaking = false } = {}) {
    const seen = new Map(); // sound name → {sound, label, score}
    for (const c of categories) {
      const sound = SOUNDS.get(c.name);
      if (!sound) continue;
      if (c.score < (NAME_THRESHOLD[sound.name] ?? THRESHOLD[sound.group] ?? THRESHOLD.default)) continue;
      if (tutorSpeaking && sound.group === 'voices') continue;
      if (this.ignored.has(sound.name)) continue;
      if (this.isMuted(sound, c.name, now)) continue;
      const prev = seen.get(sound.name);
      if (!prev || prev.score < c.score) seen.set(sound.name, { sound, label: c.name, score: c.score });
    }

    for (const [name, hit] of seen) {
      if (!GENERIC.has(name)) continue;
      const specific = [...seen.values(), ...[...this.active].filter(([, st]) => now - st.lastSeen <= GAP_MS).map(([n, st]) => ({ sound: { name: n, group: st.group } }))]
        .some((h) => h.sound.name !== name && !GENERIC.has(h.sound.name) && h.sound.group === hit.sound.group);
      if (specific) seen.delete(name);
    }
    const heardNow = (n) => seen.has(n) || (this.active.has(n) && now - this.active.get(n).lastSeen <= GAP_MS);
    for (const name of [...seen.keys()]) {
      if (OVERRIDDEN_BY[name]?.some(heardNow)) seen.delete(name);
    }

    const events = [];
    for (const [name, hit] of seen) {
      const st = this.active.get(name) || { hits: 0, lastSeen: -Infinity, counted: false, group: hit.sound.group };
      const continuous = now - st.lastSeen <= this.hopMs * 1.6;
      st.hits = continuous ? st.hits + 1 : 1;
      st.lastSeen = now;
      const emit = (repeat) => {
        st.lastEmit = now;
        const ev = { name, group: hit.sound.group, label: hit.label, score: hit.score, at: now, repeat };
        events.push(ev);
        this.onEvent(ev);
      };
      if (!st.counted && (st.hits >= 2 || hit.score >= CLEAR)) {
        st.counted = true;
        emit(false);
      } else if (st.counted && REPEAT_MS[name] && now - st.lastEmit >= REPEAT_MS[name] * 0.9) {
        emit(true);
      }
      this.active.set(name, st);
    }
    for (const [name, st] of this.active) {
      if (now - st.lastSeen > GAP_MS) this.active.delete(name);
    }
    return events;
  }
}
