"""Joins the voiced lines of a TOEFL script into one MP3 without the dead air.

Usage: python join_lines.py <joins.json> <dir>
joins.json: [{"file": "<out>.mp3", "lines": [{"file": "<line>.mp3", "speaker": "Woman"}]}]

Every edge-tts file carries ~0.2 s of silence before the voice and up to 0.9 s
after it; played one by one (plus loading) that made 1.5-2 s holes between the
speakers. Called by generate-toefl-audio.js; needs `pip install numpy imageio-ffmpeg`.
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import imageio_ffmpeg
import numpy as np

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
RATE = 24000
THRESHOLD = 10 ** (-45 / 20)
TURN = (0.18, 0.34)  # another speaker answers: quick, not always the same
PARAGRAPH = 0.6  # the same speaker goes on: a breath
LONGEST = 0.45  # the voice itself stops for ~0.8 s after every sentence: too slow for speech
KEEP = 0.04  # left around the voice so soft consonants are not cut


def read(path, longest=LONGEST):
    raw = subprocess.run([FFMPEG, "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"], check=True, capture_output=True).stdout
    audio = np.frombuffer(raw, np.float32)
    step = RATE // 100
    loud = [i for i in range(0, len(audio), step) if np.abs(audio[i:i + step]).max() > THRESHOLD]
    if not loud:
        raise ValueError(f"{path} is silent")
    pad = int(KEEP * RATE)
    half = int(longest / 2 * RATE)
    parts = []
    start = max(0, loud[0] - pad)
    for before, after in zip(loud, loud[1:]):
        if after - before - step > 2 * half:
            parts.append(audio[start:before + step + half])
            start = after - half
    parts.append(audio[start:loud[-1] + step + pad])
    return np.concatenate(parts)


def join(item, folder):
    parts = []
    for i, line in enumerate(item["lines"]):
        if i:
            same = line["speaker"] == item["lines"][i - 1]["speaker"]
            # From the file name, so a re-run gives the same pauses.
            spread = int(line["file"][:4], 16) / 0xFFFF
            gap = PARAGRAPH if same else TURN[0] + (TURN[1] - TURN[0]) * spread
            parts.append(np.zeros(int(gap * RATE), np.float32))
        parts.append(read(os.path.join(folder, line["file"])))
    out = os.path.join(folder, item["file"])
    subprocess.run([FFMPEG, "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-b:a", "64k", "-f", "mp3", out + ".part"], input=np.concatenate(parts).tobytes(), check=True)
    os.replace(out + ".part", out)


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as f:
        items = json.load(f)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda it: join(it, sys.argv[2]), items))
    print(f"joined {len(items)} scripts")
