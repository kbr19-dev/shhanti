"""Makes the long video's narration with ElevenLabs, in the Monika voice the app uses.

  python3 dev/video/make-vo.py            asks for your ElevenLabs API key (typing is hidden)
  ELEVENLABS_API_KEY=… python3 dev/video/make-vo.py

Reads dev/video/vo-lines.json and writes dev/video/vo/<id>.mp3, skipping lines already made
(delete a file to make it again). The key is only sent to api.elevenlabs.io and is never saved.
About 1,300 characters in all.
"""
import getpass
import json
import os
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(HERE, 'vo')

voice = json.load(open(os.path.join(REPO, 'voice', 'monika', 'clips.json')))['voice']
lines = json.load(open(os.path.join(HERE, 'vo-lines.json')))['lines']
todo = [ln for ln in lines if not os.path.exists(os.path.join(OUT, f"{ln['id']}.mp3"))]
if not todo:
    sys.exit('All lines are already made (delete a file in dev/video/vo/ to make it again).')
print(f"{len(todo)} of {len(lines)} lines to make, {sum(len(ln['text']) for ln in todo)} characters, voice: {voice['name'].split(' - ')[0]}")

key = os.environ.get('ELEVENLABS_API_KEY') or getpass.getpass('ElevenLabs API key (hidden): ').strip()
if not key:
    sys.exit('No key given.')
os.makedirs(OUT, exist_ok=True)

for ln in todo:
    body = json.dumps({'text': ln['text'], 'model_id': voice['model'], 'voice_settings': voice['settings'], 'seed': voice.get('seed')}).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice['id']}?output_format=mp3_44100_128",
        data=body, headers={'xi-api-key': key, 'content-type': 'application/json', 'accept': 'audio/mpeg'})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            data = res.read()
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs refused line {ln['id']} ({e.code}): {e.read().decode(errors='replace')[:300]}")
    with open(os.path.join(OUT, f"{ln['id']}.mp3"), 'wb') as f:
        f.write(data)
    print(f"  {ln['id']}  {len(data) // 1024} KB")
print('Done: the narration is in dev/video/vo/.')
