#!/usr/bin/env python3
"""Prepare pinned, offline Kokoro assets. Downloads only public release artifacts, never builds an APK."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
import tempfile
import zipfile

MODEL = "kokoro-int8-en-v0_19"
RUNTIME = "1.13.8"
BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
SOURCES = {
    MODEL + ".tar.bz2": (f"{BASE}/tts-models/{MODEL}.tar.bz2", "c9f0dd393615805b0bab050c340834d5e684e732aec91c0e860cd30e982c08bd"),
    f"sherpa-onnx-static-link-onnxruntime-{RUNTIME}.aar": (f"{BASE}/v{RUNTIME}/sherpa-onnx-static-link-onnxruntime-{RUNTIME}.aar", "b22c3fc1b6a45666d28892bb2f7694beeb77a8362d7ebd77c1a5431ec9435471"),
    "espeak-LICENSE": ("https://raw.githubusercontent.com/csukuangfj/espeak-ng/ed530aa113046142eb5115cf2fc9157854d0ffe1/COPYING", "8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903"),
    "sherpa-LICENSE": (f"https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/v{RUNTIME}/LICENSE", "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
}

def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()

def obtain(cache, name, download):
    url, expected = SOURCES[name]
    path = cache / name
    if not path.exists():
        if not download:
            raise RuntimeError(f"Missing pinned public artifact: {name}")
        temp = path.with_suffix(path.suffix + ".part")
        subprocess.run(["curl", "--fail", "--location", "--retry", "2", "--max-time", "300", "--output", str(temp), url], check=True)
        if digest(temp) != expected:
            temp.unlink()
            raise RuntimeError(f"Publisher digest mismatch: {name}")
        temp.replace(path)
    if digest(path) != expected:
        raise RuntimeError(f"Publisher digest mismatch: {name}")
    return path

def unpack_model(archive, out):
    """Extract only selected model files and the verified phonemizer tree."""
    required = {"model.int8.onnx": "model.onnx", "voices.bin": "voices.bin", "tokens.txt": "tokens.txt", "LICENSE": "LICENSE", "README.md": "MODEL-README.md"}
    found = set()
    phonemes = out / "phoneme-source"
    with tarfile.open(archive, "r:bz2") as tar:
        for member in tar:
            pp = PurePosixPath(member.name)
            if pp.is_absolute() or ".." in pp.parts or not pp.parts or pp.parts[0] != MODEL:
                raise RuntimeError("Unexpected archive path")
            if member.isdir():
                continue
            if not member.isfile():
                raise RuntimeError("Unexpected archive entry type")
            relative = PurePosixPath(*pp.parts[1:])
            if str(relative) in required:
                target = out / required[str(relative)]
                found.add(str(relative))
            elif relative.parts and relative.parts[0] == "espeak-ng-data":
                target = phonemes.joinpath(*relative.parts[1:])
            else:
                continue
            if target.exists():
                raise RuntimeError("Duplicate archive entry")
            target.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(member) as source, target.open("wb") as dest:
                shutil.copyfileobj(source, dest)
    if found != set(required) or not (phonemes / "phondata").is_file():
        raise RuntimeError("Model or phonemizer files missing")
    # Deterministic, uncompressed zip keeps reproducible digests across systems;
    # the APK can compress it, and the app unpacks public data into private storage.
    with zipfile.ZipFile(out / "espeak-ng-data.zip", "w", compression=zipfile.ZIP_STORED) as zip:
        for path in sorted(phonemes.rglob("*")):
            if path.is_file():
                info = zipfile.ZipInfo(path.relative_to(phonemes).as_posix(), (1980, 1, 1, 0, 0, 0))
                info.external_attr = 0o100644 << 16
                zip.writestr(info, path.read_bytes())
    shutil.rmtree(phonemes)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path("work/voice-downloads"))
    parser.add_argument("--output", type=Path, default=Path("work/neural-voice"))
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--github-env", type=Path)
    args = parser.parse_args()
    cache, out = args.cache.resolve(), args.output.resolve()
    cache.mkdir(parents=True, exist_ok=True)
    if out.exists():
        raise RuntimeError("Output already exists; verify it or choose a fresh output directory.")
    paths = {name: obtain(cache, name, not args.offline) for name in SOURCES}
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / "pack"
        asset = stage / "assets" / "atlas-neural-voice"
        asset.mkdir(parents=True)
        unpack_model(paths[MODEL + ".tar.bz2"], asset)
        aar_name = f"sherpa-onnx-static-link-onnxruntime-{RUNTIME}.aar"
        shutil.copyfile(paths[aar_name], stage / aar_name)
        shutil.copyfile(paths["sherpa-LICENSE"], asset / "SHERPA-LICENSE")
        shutil.copyfile(paths["espeak-LICENSE"], asset / "ESPEAK-LICENSE")
        manifest = {"model": MODEL, "runtime": RUNTIME, "aar": str(out / aar_name), "assets": str(out / "assets"),
                    "sha256": {"aar": digest(stage / aar_name), **{f.name: digest(f) for f in sorted(asset.iterdir())}},
                    "upstream": {name: {"url": url, "sha256": sha} for name, (url, sha) in SOURCES.items()}}
        locked = json.loads(Path(__file__).with_name("neural-voice-lock.json").read_text())
        if any(manifest[name] != locked[name] for name in ("model", "runtime", "sha256", "upstream")):
            raise RuntimeError("Prepared assets do not match the reviewed voice lock")
        (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        stage.replace(out)
    env = {"ATLAS_NEURAL_TTS_AAR": manifest["aar"], "ATLAS_NEURAL_TTS_ASSETS": manifest["assets"],
           "ATLAS_NEURAL_TTS_MANIFEST": str(out / "manifest.json"), "ATLAS_NEURAL_TTS_REQUIRED": "1"}
    if args.github_env:
        with args.github_env.open("a") as file:
            for key, val in env.items():
                if "\n" in val:
                    raise RuntimeError("Invalid environment path")
                file.write(f"{key}={val}\n")
    print(json.dumps(env, indent=2))

if __name__ == "__main__":
    main()
