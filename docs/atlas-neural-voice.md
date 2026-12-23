# Atlas offline neural voice — prepared, pre-APK
The **optional personal Atlas main app neural voice pack** uses in-process Sherpa/Kokoro speech: English Kokoro INT8 v0.19 (11 speakers, including Bella), pinned Sherpa-ONNX 1.13.8 static-ONNX Android AAR. No paid TTS, system service, external request, temporary synthesis audio file or transcript logging. A short warm engine cache is evicted after 30 seconds idle and released on pause/destroy. The public phonemizer dictionary is unpacked into app-private no-backup storage with bounded, traversal-checked extraction and an atomic directory rename. Personal utterances stay in RAM during synthesis.

## Recreate the exact reviewed pack (no APK build)
From repository root:

```bash
python scripts/prepare-neural-voice-pack.py
node scripts/verify-neural-voice-pack.mjs work/neural-voice/manifest.json
python scripts/check-neural-voice-runtime.py work/neural-voice/manifest.json
```

Python 3.12+ and curl are used; the runtime inspection needs Linux readelf. The acquisition script downloads only pinned official public assets and checks their GitHub publisher digests before extracting; use `--offline --cache <existing archives>` to prohibit new downloads. Existing output dirs are not overwritten. Both scripts and Gradle enforce the reviewed `scripts/neural-voice-lock.json`. The local pack is ~188 MiB including the multi-ABI AAR, not a prediction of final APK size. Binaries are deliberately ignored by Git, but reproducible from source and lock. The original full precision model was also downloaded for investigation; only INT8 is selected for packaging.

The preparer emits environment values for future use: `ATLAS_NEURAL_TTS_MANIFEST`, `ATLAS_NEURAL_TTS_AAR`, `ATLAS_NEURAL_TTS_ASSETS`, `ATLAS_NEURAL_TTS_REQUIRED=1`. Configure them for a **separately authorized private build**. A normal build excludes this pack and uses the installed Android offline speech engine, ranked by locale, reported latency, then quality. Even in a private build with the pack, Automatic never selects neural inference; a neural voice must be explicitly selected. No network fallback. Finance APK does not include the neural pack.

### Release source and licensing
- https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models
- https://github.com/k2-fsa/sherpa-onnx/releases/tag/v1.13.8
- https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/cmake/espeak-ng-for-piper.cmake
- https://github.com/csukuangfj/espeak-ng/tree/ed530aa113046142eb5115cf2fc9157854d0ffe1
- https://huggingface.co/hexgrad/Kokoro-82M

Model and Sherpa Apache notices and the pinned eSpeak GPLv3 license are included in the pack. The upstream 1.13.8 runtime statically links the eSpeak pronunciation frontend. The Atlas repository is public and its existing APK workflows publish releases. **Do not use a public-release workflow for this personal neural APK**; Gradle refuses it on public GitHub Actions. Public redistribution requires a separate licensing/compliance review of the compiled work and dependencies. No APK binaries were committed or released. Do not upload the model binaries to the public repository.

### Why not the newest runtime?
Sherpa 2.0 removed the old eSpeak data-dir text frontend and uses lexicon or external phoneme codepoints. Version 1.13.8 supports the actual downloaded Kokoro v0.19 model and its packed public eSpeak dictionary; there is no lexicon.txt in the publisher's v0.19 archive. The static-ONNX variant avoids colliding with the app's existing shared ONNX Runtime on arm64-v8a and x86_64. The pinned 1.13.8 AAR contains exactly the expected Sherpa JNI library for each shipped ABI and the Android ELF load segments are aligned at 16 KB; the 19 used Java signatures match the actual class files. APK ZIP alignment, device linker behavior, and other native dependencies still require their own native build checks.

## Actual verification on desktop Linux
Publisher archive, AAR, and Linux shared runtime SHA-256 values were checked against release metadata. Two real synthetic English utterances were generated in the pinned CPU runtime, two threads, no API:
- Bella, warm speed .94: 4.045 s 24 kHz PCM; no clipped samples; host elapsed 17.436 s including init.
- Bella, excited speed 1.08: 3.128 s 24 kHz PCM; no clipped samples; host elapsed 8.871 s including init.

These are model output samples, not recordings from Android. The host was slower than real time; phone performance must be measured, not assumed. There is no guarantee of human-like acted emotions: adaptive delivery selects natural pacing, punctuation and voice character. Speech generation is English; other languages can use a user-selected installed offline Android voice. System TTS engine's privacy is outside Atlas control.

## Device acceptance gates (after authorized private APK build)
On S25 FE: airplane-mode playback, audition speaker choices, latency/thermal/battery/RAM, repeated interruption and immediate follow-up, lock/background/audio-focus release, memory eviction and continuous half-duplex; verify no transcript in logcat or network traffic. Test speech fails closed rather than silently sending to a paid provider. Retest with the real signed package and accurate device OS. No payment or account changes are needed for voice.
