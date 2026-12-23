#!/usr/bin/env python3
"""Check the exact reflection contract and Android ELF alignment without an APK build."""
import argparse
import io
import json
from pathlib import Path
import subprocess
import tempfile
import zipfile

PREFIX = "com/k2fsa/sherpa/onnx/"
REQUIRED = {
    "OfflineTts": {"<init>": f"(Landroid/content/res/AssetManager;L{PREFIX}OfflineTtsConfig;)V",
                   "numSpeakers": "()I", "generate": f"(Ljava/lang/String;IF)L{PREFIX}GeneratedAudio;", "free": "()V"},
    "OfflineTtsConfig": {"<init>": "()V", "setModel": f"(L{PREFIX}OfflineTtsModelConfig;)V", "setMaxNumSentences": "(I)V"},
    "OfflineTtsModelConfig": {"<init>": "()V", "setKokoro": f"(L{PREFIX}OfflineTtsKokoroModelConfig;)V",
                              "setNumThreads": "(I)V", "setDebug": "(Z)V", "setProvider": "(Ljava/lang/String;)V"},
    "OfflineTtsKokoroModelConfig": {"<init>": "()V", **{name: "(Ljava/lang/String;)V" for name in ("setModel", "setTokens", "setVoices", "setDataDir")}},
    "GeneratedAudio": {"getSamples": "()[F", "getSampleRate": "()I"},
}

def public_methods(data):
    buf = io.BytesIO(data)
    def u(n):
        raw = buf.read(n)
        if len(raw) != n:
            raise ValueError("Truncated class file")
        return int.from_bytes(raw, "big")
    if u(4) != 0xCAFEBABE:
        raise ValueError("Invalid class file")
    buf.read(4)
    cp = [None] * u(2)
    i = 1
    while i < len(cp):
        tag = u(1)
        if tag == 1:
            cp[i] = buf.read(u(2)).decode("utf8", "replace")
        elif tag in (3, 4, 9, 10, 11, 12, 17, 18): buf.read(4)
        elif tag in (5, 6): buf.read(8); i += 1
        elif tag in (7, 8, 16, 19, 20): buf.read(2)
        elif tag == 15: buf.read(3)
        else: raise ValueError("Unsupported class constant")
        i += 1
    buf.read(6)
    buf.read(2 * u(2))
    def members():
        for _ in range(u(2)):
            flags, name, desc = u(2), cp[u(2)], cp[u(2)]
            for _ in range(u(2)):
                buf.read(2)
                buf.read(u(4))
            yield flags, name, desc
    list(members())  # fields
    return {(name, desc) for flags, name, desc in members() if flags & 1}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    m = json.loads(args.manifest.read_text())
    with zipfile.ZipFile(m["aar"]) as aar, tempfile.TemporaryDirectory() as temp:
        with zipfile.ZipFile(io.BytesIO(aar.read("classes.jar"))) as jar:
            for name, wanted in REQUIRED.items():
                methods = public_methods(jar.read(PREFIX + name + ".class"))
                if not set(wanted.items()).issubset(methods):
                    raise RuntimeError(f"Reflection contract mismatch: {name}")
        print("All 19 reflected constructor/method signatures match the AAR")
        for abi in ("arm64-v8a", "x86_64"):
            entries = [p for p in aar.namelist() if p.startswith(f"jni/{abi}/") and p.endswith(".so")]
            if entries != [f"jni/{abi}/libsherpa-onnx-jni.so"]:
                raise RuntimeError(f"Unexpected native library set: {abi}")
            lib = Path(temp) / f"{abi}.so"
            lib.write_bytes(aar.read(entries[0]))
            elf = subprocess.check_output(["readelf", "-lW", str(lib)], text=True)
            loads = [line.split() for line in elf.splitlines() if line.strip().startswith("LOAD ")]
            if not loads or any(int(line[-1], 16) < 16384 or (int(line[1],16)-int(line[2],16))%16384 for line in loads):
                raise RuntimeError(f"Native 16 KB alignment failed: {abi}")
            dyn = subprocess.check_output(["readelf", "-dW", str(lib)], text=True)
            if "libonnxruntime.so" in dyn:
                raise RuntimeError(f"Shared ONNX Runtime collision: {abi}")
            symbols = subprocess.check_output(["readelf", "-Ws", str(lib)], text=True)
            if any(line.split()[-1] == "OrtGetApiBase" and "GLOBAL" in line for line in symbols.splitlines() if line.strip()):
                raise RuntimeError(f"Exported ONNX runtime API collision: {abi}")
            print(f"{abi}: native 16 KB alignment and independent runtime passed")
if __name__ == "__main__":
    main()
