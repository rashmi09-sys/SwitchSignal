# Launch film (final, 69.7 s)

Bright motion edit, re-timed on a 124 BPM grid (`remap.json`), built from real UI crops of the production build (`img/`, captured with Playwright at 2x), original motion graphics in `film.html`, narration in `vo/` (Inworld TTS-2 "Alex" via Speko), and an original 124 BPM score and sound effects generated in `mix.py`.

```sh
cp ../../node_modules/geist/dist/fonts/geist-sans/Geist-{Light,Regular,Medium,SemiBold}.woff2 .
# edit DIR in record.mjs to this folder, then from web/: node ../film/v2/record.mjs
python3 mix.py   # picture + score + sfx + narration -> SwitchSignal-launch-film-final.mp4
```

Product numbers shown are the saved Olostep results replayed (labelled on screen). The Olostep name is set as text: the official logo file could not be downloaded from the build environment.
