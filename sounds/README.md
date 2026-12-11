# Bundled background sounds

Rain, ocean waves, brown noise and singing bowl were made for Shhanti by `dev/make-ambient.py`.
They are generated from noise and sine waves, not recorded, so there are no third-party rights in them.
They may be used freely with Shhanti.

Each file loops with no seam. The script builds every signal to repeat exactly over its loop length.

To change a sound, edit `dev/make-ambient.py` and run:

```
python3 dev/make-ambient.py
```

This needs numpy and ffmpeg. The files are Ogg Vorbis, about 1 MB each.

Each sound was played to the sound model to see what Shhanti would mistake it for without headphones:

| Sound | What the model hears | What Shhanti ignores while it plays |
|---|---|---|
| Rain | rain, raindrops, rain on a surface | rain |
| Ocean waves | ocean, waves, wind | wind |
| Brown noise | noise, waves, a little wind | wind |
| Singing bowl | singing bowl, music, bell | music and bells |

A Forest sound was removed in 1.2.0: the model heard its birds, so real birds outside couldn't be
mentioned while it played. Anyone who had chosen it now gets Ocean waves.
