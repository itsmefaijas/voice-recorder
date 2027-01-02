# Voice Recorder

Record voice notes and voiceovers for reels, podcasts and WhatsApp in the browser. See the waveform, cut the silence at the start and end, even out the volume, and save a clean WAV. Nothing is uploaded.

**Live demo:** https://itsmefaijas.github.io/voice-recorder/

## Features

- One-tap recording with live level meter and timer
- Browser noise and echo reduction (can be turned off for music)
- Waveform with start and end trim, plus one-click "cut silence at ends"
- Shorten long pauses in the middle of a voiceover (gaps over 0.6, 0.8 or 1.2 s become 0.4 s) and see how many seconds it saved
- Remove low rumble from fans, AC and traffic
- Volume: even voice level (−18 dB), loud for reels (−14 dB), peak normalise, or leave as recorded; peaks are held back so it never distorts
- Pause and resume while recording, optional 3-second countdown, and several takes to choose from
- Short fades to avoid clicks, mono or stereo
- Download as 16-bit WAV or keep the original recording
- Open an existing audio file to trim it too

## Use the audio helpers

```js
const Wav = require('./wav.js');
const bytes = Wav.encode([float32Samples], 48000); // WAV file bytes
Wav.soundBounds(float32Samples, 48000);            // { start, end } in seconds
```

## Run locally

The microphone needs `https` or `localhost`: run `npx serve .` and open the address it prints. Tests: `node --test`.

## License

MIT © Faijas · AutoTechServe
