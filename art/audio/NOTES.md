# G3 film audio

Keep each shot's `take.json` from `art/audio/capture.mjs`. Capture from the exact pictures so we retain the camera perspective, slow motion, light, weather, poses, replay state and subframe event times. On the same revision run `node art/audio/release.mjs cut.json release.wav`. With captured takes this is entirely CPU work. No computer playback. FFmpeg on PATH measures the mix.

Example cut, two shots, 40 s at 60 Hz. Paths are relative to the cut file. The first picture after each take's existing `trim` is number 0. The `out` picture is excluded.

```json
{
  "fps": 60,
  "frames": 2400,
  "clips": [
    { "take": "street/take.json", "seed": 1, "in": 0, "out": 1200 },
    { "take": "roof/take.json", "seed": 4, "in": 600, "out": 1800 }
  ]
}
```

For a whole continuous take use `node art/audio/release.mjs take.json release.wav --seed 1`. For an ordinary input replay with no special shots, use **the GPU queue** to run `node art/audio/release.mjs inputs.txt release.wav --seed 1 --seconds 40` on the picture revision. That path opens isolated muted Chromium and keeps `release.take.json`. The text file is the game's run-length control string. Use the original take logs for camera inserts and any forced state.

The WAV is stereo PCM, 24-bit at 48 kHz. Expect 800 sample frames per picture at 60 Hz. `release.sync.json` includes exact cue and shot offsets, the raw programme loudness and true peak, the single trim in dB and the measured result. Each different take recovers its own turbine and wall history. Music starts in the opening picture and carries across shots. An adjacent cut within a take is lossless. Between different shots only the last and first 3 ms of location audio are eased. Nothing changes speed. A 4 ms fade up and 21 ms fade down protect the two outer ends. Check any later lossy encode separately.

The film mix brings the opening music forward by 4.5 dB through 1.36 s and eases back to the normal balance by 3.32 s. The same notes run uninterrupted across shots. For a rehearsal before the pictures, `node art/audio/long.mjs --draft tools/critic/cut.json --people` uses the CPU flight simulation, the low curb lens and each take's weather and controls. Then use `node art/audio/release.mjs out/S1/G3/draft/cut.json out/S1/G3/draft/film.wav`. Those logs and the report carry `draft: true`. Confirm picture timing and deliver only from the real captures.

For S5's production cut, keep the adjacent `film.json` and each shot's `track.json` in place. The editor checks the recorded revision, seed, trim, every event and each picture's speed, altitude and clock against the audio take. The sync report stores the camera capture's end hash and original control string for each verified shot. `node art/audio/edit-check.mjs` includes intentionally mismatched examples and an exact test of an uninterrupted camera cut.

# G1 listen log

All sound in the worklet is synthesised here. I monitored short file excerpts as 24 kHz mono sums, both isolated and mixed, often at 0.35 linear gain. I used no speakers or microphone on this computer. Stereo balance, peak, timing, three-minute variation and dimensions of the browser build are measurements. I cannot judge physical speaker latency, stereo image or listening fatigue over a full shift this way.

## First pass

In `out/S1/G1/first.wav` at 12–14 s I heard the stacked drones as one wide motor. Both really are on the centre line, on different floors. Hard panning would move them off the drawn machines. In the paired truck and stage at 33–35 s the upper keys were hard to follow. In the three-second machine vignettes, the chain on the hoist kept striking every time and the hanging sign chirped.

## Changes

- Gave the two stacked aircraft different blade registers with about 230 ms between the first attacks. Panning is still computed from each posed shape relative to the drawn helmet. Compare `first.wav` with `second.wav`, same 60 s of pictures and events. Two attacks are more legible to me in mono. Sustained drones still combine at the closest point.
- Pulled effects down about a decibel, gave the upper line a little more weight and kept the score sparse in 150–500 Hz. The first mix measured −16.73 LUFS. The second measured −17.54 LUFS. `spectra.png` shows the split in the final take. The current score is an original six-eight in F Dorian called *Last Window*. Night leans on an extra late pulse. First light lifts the upper voices. The key and glass parts continue across changes of state on the beat. The hit decays in place and the next beat holds one note. `title-flight-hit.wav` tests the transition after unlock.
- Let the chain settle between creaks. Lowered the centre of the sign and restrained the pitch bend. The stage cable and chain can still sound regular over repeated passes. `approach.wav` and `approach.hazards.wav` cover hoist, gondola, pole, truck, drone, traffic light, sign, awning, steam, pigeons, then hoist and stage together. These are three-second tests of the real poses in an artificial order. The overlap matches both individual dry voices added together. The origin shift is silent.
- Heavy and Light use different chamber colour, air lag, impeller blade count and exhaust response. Compare `kit0.wav`, `kit1.wav` and `kit2.wav`. On exactly the same ten seconds of Halloran throttle, 35%, 51% and 21% of their power lies below 150 Hz.
- `drop.mix.wav` and `drop.pickups.wav` test a parcel, a missed hatch and 30 tokens, with time slowed to 72%. In that test the brass hatch landed about 3 ms from the expected time. `spray.wav` holds the road, burn and seed fixed through three short passes of wet pavement, rain and standing water. Puddles in the actual street are sampled at the downwash centre and to either side of the expanding ring.

# G0 listen log

Seed 135, identical ten-second bench fixture in `bench.mjs`. Hold 1.62 to 4.78, blip at 5.37, hold 6.37 to 8.38. Turbine stem only. Compared to 108–118 seconds of schneidi67's [Bell 206](https://freesound.org/people/schneidi67/sounds/425480/), CC0. The reference is a helicopter in a different space, with the main rotor especially audible near the end. Compare the bands and changing shaft orders. Do not try to copy the rotor beats. Public preview under `out/downloads/S1-425480/` for analysis only. No clip from this source in game or film.

## Before

Inspected `out/S1/G0/before-compare.png` and monitored a mono 24 kHz downmix directly from the files, with no output to the user's speakers.

1. The hiss swallows the shaft on opening. The 1.8–3.6 kHz band is −13.8 dB of total power, versus −28.2 dB for the late part of the reference. Bass below 90 Hz is thin.
2. The idle and dying shaft have one conspicuous glide. The field recording has moving bands near 450–700, 950–1300 and 1300–1900 Hz that change relative strength and pass over one another.
3. The long press stays too flat and smooth. Compare the straight top and abrupt cutoff on all three energy curves with the shifting pressure of the recording. 50 ms RMS spread during steady burn is 2.4 dB.

## Revisions

- In `pass2.wav` the valve and air had different time constants. I added a moving casing resonance, split the rotor and blade orders, filtered the hot section twice, and fed it slow pressure fluctuations. I heard a more definite turning sound inside the roar. The first in-game `rough.wav` exposed three other problems. The pilot could toggle 120 times per second, making the valve sound like gunfire. Every foot was a hard, similar knock. The crossing was broad rushing noise with little sense of direction.
- In `pass3mix.wav` the valve only strikes with the pressure that can build between taps. This stopped the rapid chatter while leaving a deliberate press and release audible. The heel is softer and the toe, water and release have different timings. More work remained on separating the traffic and wake. In `pass3.wav` the shaft still made a very clear slide on the way down, the crackle largely vanished in the hiss, and the higher bands shut together.
- In `after.wav` the lagging vane continues through a change of thrust. A lower order follows load, while the casing pressure, hot spits and intake decay separately. In `run.wav` a crossing vehicle now travels between the two sides with a falling exhaust pitch. I inspected `after-compare.png` and reviewed mono downmixes of the final bench and both halves of the run. The close jets, softer running cadence, four heavier landings and the exposed traffic around 11–13 s stand out. Remaining reservations are the smooth last part of the turbine glide and the modest variation of the simulated running soles. There is no loop or bank of repeated sounds.
- Measurement on the final ten seconds, with exactly the same input as before. Power in 1.8–3.6 kHz during sustained load was −28.0 dB of total, against −28.2 dB in the late part of the reference. For 24–90 Hz the figures were −7.2 and −5.9. The 50 ms spread rose from 2.4 to 2.7 dB, still under the reference's 3.1. The 500–1800 Hz peak above local median went from 11.1 to 17.7 dB. The recording has the stronger line at 26.2 dB. These figures are measurements. Stereo impression, hardware delay and how the mix holds up on a phone are untested.

## Reproduction

All names above are in `out/S1/G0/`. `node art/audio/bench.mjs out/S1/G0/after` prints the current ten seconds. With the local CC0 reference present, `python art/audio/compare.py before after` prints the bands and draws both. Run `node art/audio/verify.mjs` for the minified processor, variable-rate tests, exact trim and overlapping-collision stress test. `python art/audio/measure.py` reads the already printed full run and stems. Node 23.9, Vite, ffmpeg, NumPy, SciPy, matplotlib and soundfile. No uploads, video jobs or speaker playback.
