// Writes SCRIPTS.md: every script part in reading order, for tone and accuracy review.
// Usage: node dev/export-scripts.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { GOAL_ORDER } from '../js/library.js';
import { RULES } from '../js/embrace.js';
import { SOUNDS } from '../js/sounds.js';

const lib = JSON.parse(readFileSync(new URL('../data/foundation.json', import.meta.url)));
const line = (raw) => {
  const m = /^\[(\w+)\s*([^\]]*)\]$/.exec(raw.trim());
  if (!m) return `- ${raw}`;
  const [, tag, arg] = m;
  if (tag === 'pause') return `- *(pause ${arg} s)*`;
  if (tag === 'rest') return `- *(silence, about ${arg} s; stretches to fit the length)*`;
  if (tag === 'breathe') return `- *(paced breath: ${arg.replace(/(\d+) (\d+)/, 'in $1, out $2').replace('say', '— voice says "Breathe in… and out…"')})*`;
  if (tag === 'bell') return '- *(bell)*';
  if (tag === 'soundcheck') return `- *(sound check: listens for ${arg} s and names each new sound once, e.g. "Voices nearby…"; if nothing is heard: "It's quiet around you right now.")*`;
  if (tag === 'orb') {
    const paced = /^paced (\d+) (\d+)/.exec(arg);
    return paced ? `- *(orb keeps the rhythm going: in ${paced[1]}, out ${paced[2]}, with the count shown)*` : `- *(orb: ${arg})*`;
  }
  if (tag === 'focus') return `- *(label under the orb: "${arg}")*`;
  return `- ${raw}`;
};
const block = (items) => items.map(line).join('\n');
// A named block's title is its first [focus …] label, if it has one.
const blockTitle = (items, name) => {
  const f = items.find((r) => /^\[focus /.test(r));
  return f ? `${f.slice(7, -1)} (${name})` : name;
};

let md = `# Shhanti script library: Foundation and Flow\n\nGenerated from \`data/foundation.json\`. Edit the JSON, then run \`node dev/export-scripts.mjs\` and \`node dev/check-scripts.mjs\`.\n\n`;
md += `Every session = start → goal opening → (mood lines) → listening → day teaching → practice blocks, with the goal's practice lines between them → goal closing.\n`;
md += `Practice blocks by length: ${Object.entries(lib.lengths).map(([m, v]) => `${m} min = ${v.blocks}`).join(', ')} (days with a block plan list their own). Silences longer than ${lib.maxSilence} s are split by a short reminder.\n\n`;
md += `Goal practice lines by length: ${Object.entries(lib.lengths).map(([m, v]) => `${m} min = ${v.goalLines || 0}`).join(', ')}, spread evenly between the practice blocks.\n\n`;
md += `## Start (every session)\n\n${block(lib.start)}\n\n`;
md += `## Mood at check-in\n\nAfter the goal opening. Nothing is added for "Okay" (3) or when the mood is skipped.\n\n### Unsettled (1 or 2)\n\n${block(lib.moods.unsettled)}\n\n### Settled (4 or 5)\n\n${block(lib.moods.settled)}\n\n`;
md += `## Listening (every session)\n\n${block(lib.listen)}\n\n`;
for (const g of GOAL_ORDER) {
  const goal = lib.goals[g];
  md += `## Goal: ${goal.name}\n\n_${goal.blurb}_\n\n### Opening\n\n${block(goal.opening)}\n\n### Practice lines (between blocks)\n\n${block(goal.practice)}\n\n### Closing\n\n${block(goal.closing)}\n\n`;
}
for (const [day, d] of Object.entries(lib.days)) {
  const info = lib.course.find((c) => c.day === Number(day));
  md += `## Day ${day}: ${info.title}\n\n_${info.skill}_\n\n### Teaching\n\n${block(d.teaching)}\n\n`;
  if (d.plan) {
    md += `### Which blocks play at each length\n\n${Object.entries(d.plan).map(([m, names]) => `- **${m} min:** ${names.map((n) => blockTitle(d.blocks[n], n)).join(' → ')}`).join('\n')}\n\n`;
    for (const [name, b] of Object.entries(d.blocks)) md += `### Block: ${blockTitle(b, name)}\n\n${block(b)}\n\n`;
  } else {
    d.practice.forEach((b, i) => { md += `### Practice block ${i + 1}\n\n${block(b)}\n\n`; });
  }
  if (d.noiseStyle === 'label') md += `_On this day, noise lines use the labelling endings (see Noise responses)._\n\n`;
  md += `### Reminders (used to break up long silences)\n\n${d.reminders.map((r) => `- ${r}`).join('\n')}\n\n`;
}
// Flow (Milestone 5)
const flow = JSON.parse(readFileSync(new URL('../data/flow.json', import.meta.url)));
md += `# Flow\n\nGenerated from \`data/flow.json\`. Unlocked by Foundation Certified. Every Flow session = start → goal opening → listening → Flow intro → practice blocks in order → goal closing. `;
md += `Blocks by length: ${Object.entries(flow.lengths).map(([m, v]) => `${m} min = ${v.blocks}`).join(', ')}. Silences longer than ${flow.maxSilence} s are split by a reminder. The orb shows in/out without counting.\n\n`;
md += `Goal practice lines by length: ${Object.entries(flow.lengths).map(([m, v]) => `${m} min = ${v.goalLines || 0}`).join(', ')}.\n\n`;
md += `## Flow start\n\n${block(flow.start)}\n\n## Flow mood lines\n\n### Unsettled (1 or 2)\n\n${block(flow.moods.unsettled)}\n\n### Settled (4 or 5)\n\n${block(flow.moods.settled)}\n\n## Flow listening\n\n${block(flow.listen)}\n\n## Flow intro\n\n${block(flow.session.teaching)}\n\n`;
for (const g of GOAL_ORDER) {
  const goal = flow.goals[g];
  md += `## Flow goal: ${goal.name}\n\n### Opening\n\n${block(goal.opening)}\n\n### Practice lines (between blocks)\n\n${block(goal.practice)}\n\n### Closing\n\n${block(goal.closing)}\n\n`;
}
flow.session.practice.forEach((b, i) => { md += `## Flow practice block ${i + 1}\n\n${block(b)}\n\n`; });
md += `## Flow reminders\n\n${flow.session.reminders.map((r) => `- ${r}`).join('\n')}\n\n`;
const pending = lib.course.filter((c) => !lib.days[String(c.day)]);
if (pending.length) md += `## Not written yet\n\n${pending.map((c) => `- Day ${c.day}: ${c.title} (${c.skill})`).join('\n')}\n`;
// Noise responses (Milestone 3)
const noise = JSON.parse(readFileSync(new URL('../data/noise-lines.json', import.meta.url)));
const cutIn = RULES.cutInSounds.map((n) => noise.sounds[n]?.short || n).join(', ');
md += `## Noise responses\n\nWhen a sound is heard, Foundation says the sound's phrase + "… " + a tail for its group (tails rotate). Flow uses the short form. The tutor stays silent about a group for ${RULES.groupCooldownMs / 1000} s after speaking about it, and says at most one noise line every ${RULES.lineGapMs / 1000} s. If the same sound comes back during that silence, it says the short "again" line once (all levels), and the silence starts over.\n\nMost lines wait for the tutor's sentence to end. Interruptions, and loud, sudden sounds the model is sure of (${cutIn}), cut in: the sentence fades out, the line is said, and the sentence is said again from the start.\n\n`;
md += `| Sound | Foundation phrase | Flow | Again |\n|---|---|---|---|\n`;
for (const [name, s] of Object.entries(noise.sounds)) {
  const group = [...SOUNDS.values()].find((x) => x.name === name)?.group;
  const again = noise.again.replace('{short}', s.againShort ?? s.short).replace('{tail}', (noise.shortTails[group]?.[0] || '').replaceAll('{it}', s.plural ? 'them' : 'it'));
  md += `| ${name} | ${s.say}… | ${s.short}… | ${again} |\n`;
}
md += `\n### Tails by group (\`{it}\` becomes "them" for plural sounds)\n\n`;
for (const [g, tails] of Object.entries(noise.tails)) md += `- **${g}**: ${tails.map((t) => `"${t}"`).join(' · ')} — Flow: "${noise.shortTails[g].join('" · "')}"\n`;
md += `- **Day 5 (Sounds as practice), all groups**: ${noise.labelTails.map((t) => `"${t}"`).join(' · ')}\n`;
md += `\nExample: "${noise.sounds['a dog barking'].say}… ${noise.tails.animals[0].replaceAll('{it}', 'it')}"\n\n### Interruptions (1st and 2nd time ask; the 3rd time stops the session)\n\n`;
for (const [name, i] of Object.entries(noise.interruptions)) {
  md += `**${name}**${i.everyDetection ? ' (counts every beep, so it stops within seconds)' : ''}${i.urgent ? ' (interrupts the tutor at once)' : ''}\n\n- 1st: ${i.first}\n${i.again ? `- 2nd: ${i.again}\n` : ''}- Stop: ${i.stop}\n\n`;
}
md += `### Too noisy (6 sounds in 3 minutes, or loud for over a minute)\n\n- ${noise.tooNoisy}\n`;
writeFileSync(new URL('../SCRIPTS.md', import.meta.url), md);
console.log('SCRIPTS.md written');
