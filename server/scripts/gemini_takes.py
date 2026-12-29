"""Records TOEFL Listening with Gemini voices, a whole script in one take.

Usage: GEMINI_API_KEY=... python gemini_takes.py <command> <takes.json> <work_dir> <out_dir> [file ...]
  now      record the named takes at once (samples, a few repairs; 100 requests a day at most)
  submit   send every take not recorded yet as batch jobs (half the price, no daily limit)
  recheck  listen to the refused takes again with a stronger model (the light one mishears short lines)
  collect  fetch the finished jobs, check them, write the MP3s; run again until nothing is left
takes.json comes from list-toefl-takes.js. PAID: Gemini charges per second of sound.

Every take is transcribed back; one whose words don't match its text is not written to
out_dir but listed, and the next `submit` records it again. Raw sound and the job list
stay in work_dir, so nothing is paid for twice. Needs numpy and imageio-ffmpeg.
"""
import base64
import difflib
import json
import os
import re
import ssl
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import join_lines

MODEL = "gemini-3.8-flash-tts"
CHECK_MODEL = "gemini-flash-lite-latest"
STRONG_MODEL = "gemini-flash-latest"
API = "https://generativelanguage.googleapis.com/v1beta/"
RATE = 24000
GOOD = 0.93
LONGEST = {"academic-talk": 0.65, "announcement": 0.55}  # pauses are cut to this; dialogues 0.4
KEY = os.environ["GEMINI_API_KEY"]
CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)


def api(path, body=None, timeout=300):
    data = json.dumps(body).encode() if body is not None else None
    for attempt in range(5):
        try:
            req = urllib.request.Request(API + path, data=data, headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
            return json.load(urllib.request.urlopen(req, timeout=timeout, context=CTX))
        except urllib.error.HTTPError as err:
            msg = err.read().decode(errors="replace")[:400]
            if err.code < 500 and err.code != 429:
                raise SystemExit(f"{path}: HTTP {err.code}: {msg}")
        except OSError as err:
            msg = str(err)
        # A paid request is never blindly repeated: only checks and polling are.
        if "TTS" in path.upper() and body is not None:
            raise SystemExit(f"{path}: {msg}")
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"{path}: gave up ({msg})")


def request(take):
    voices = {t["speaker"]: t["voice"] for t in take["turns"]}
    if len(voices) > 1:
        speech = {"multiSpeakerVoiceConfig": {"speakerVoiceConfigs": [{"speaker": s, "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": v}}} for s, v in voices.items()]}}
        parts = [{"text": t["text"], "speechMetadata": {"speaker": t["speaker"], "style": t["style"]}} for t in take["turns"]]
    else:
        speech = {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": take["turns"][0]["voice"]}}}
        parts = [{"text": "\n\n".join(t["text"] for t in take["turns"]), "speechMetadata": {"style": take["turns"][0]["style"]}}]
    return {"contents": [{"role": "user", "parts": parts}], "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": speech}}


def samples(answer):
    pcm = b""
    for part in answer["candidates"][0]["content"]["parts"]:
        audio = base64.b64decode(part["inlineData"]["data"])
        if audio[:4] == b"RIFF":
            start = audio.index(b"data") + 8
            size = struct.unpack("<I", audio[start - 4:start])[0]
            audio = audio[start:start + size] if 0 < size <= len(audio) - start else audio[start:]
        # Gemini appends a C2PA chunk (~7.7 KB) after the samples: read as sound, a loud burst.
        i = audio.find(b"C2PA", max(0, len(audio) - 200000))
        pcm += audio[:i - i % 2] if i >= 0 else audio
    return pcm


def wav(path, pcm):
    with open(path, "wb") as f:
        f.write(b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, RATE, RATE * 2, 2, 16) + b"data" + struct.pack("<I", len(pcm)) + pcm)


NUMBERS = {w: str(i) for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}


SHORT = [(r"won't", "will not"), (r"can't", "can not"), (r"n't\b", " not"), (r"'re\b", " are"), (r"'ve\b", " have"), (r"'ll\b", " will"), (r"'m\b", " am"), (r"'d\b", " would"), (r"\b(it|that|there|he|she|what|where|why|how|who|here|machine|chapter|heater|projector|brother)'s\b", r"\1 is")]


def words(text):
    text = text.lower().replace("’", "'").replace("cancell", "cancel")
    for short, full in SHORT:  # "why's" and "why is" sound the same to a recogniser
        text = re.sub(short, full, text)
    return [NUMBERS.get(w, w) for w in re.findall(r"[a-z0-9']+", text)]


def tighten(sound, longest):
    """Cuts every pause to `longest` seconds. Breaths and tiny clicks count as pause:
    judged by peaks alone, as in join_lines, some holes of 1-1.7 s stayed."""
    step = RATE // 100
    level = np.sqrt((sound[:len(sound) // step * step].reshape(-1, step) ** 2).mean(1))
    voiced = level > np.sqrt((level[level > level.max() * 0.1] ** 2).mean()) * 0.07
    edges = np.flatnonzero(np.diff(np.r_[0, voiced.astype(int), 0]))
    runs = [(a, b) for a, b in zip(edges[::2], edges[1::2]) if b - a >= 5]
    half, fade = int(longest * 50), int(0.01 * RATE)
    pieces, start = [], max(0, runs[0][0] - 4)
    for (_, end), (begin, _) in zip(runs, runs[1:]):
        if begin - end > 2 * half:
            pieces.append((start, end + half))
            start = begin - half
    pieces.append((start, runs[-1][1] + 15))
    out = []
    for a, b in pieces:
        part = sound[a * step:b * step].copy()
        ramp = np.linspace(0, 1, fade, dtype=np.float32)
        part[:fade] *= ramp
        part[-fade:] *= ramp[::-1]
        out.append(part)
    return np.concatenate(out)


def finish(take, pcm, work, out):
    """Raw sound -> tight, level MP3 in out_dir if the words are right. Returns (score, seconds, transcript)."""
    raw = os.path.join(work, take["file"].replace(".mp3", ".wav"))
    wav(raw, pcm)
    sound = tighten(join_lines.read(raw, 1), LONGEST.get(take["task"], 0.4))
    ready = os.path.join(work, take["file"])
    subprocess.run([join_lines.FFMPEG, "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-af", "loudnorm=I=-18:TP=-1.5", "-ar", str(RATE), "-b:a", "64k", ready], input=sound.astype(np.float32).tobytes(), check=True)
    said = heard(ready, CHECK_MODEL)
    seconds = len(sound) / RATE
    score = score_of(take, said, seconds)
    if score >= GOOD:
        os.replace(ready, os.path.join(out, take["file"]))
    return score, seconds, said


def heard(path, model):
    with open(path, "rb") as f:
        body = {"contents": [{"parts": [{"inlineData": {"mimeType": "audio/mp3", "data": base64.b64encode(f.read()).decode()}}, {"text": "Transcribe this audio word for word. Plain text only: no timestamps, no speaker names."}]}]}
    answer = api(f"models/{model}:generateContent", body, 120)
    try:
        return answer["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError):
        return ""


def score_of(take, said, seconds):
    text = " ".join(t["text"] for t in take["turns"])
    diff = difflib.SequenceMatcher(None, words(text), words(said), autojunk=False)
    score = diff.ratio()
    # Seen once: the last paragraph of a lecture read twice.
    if any(abs((j - i) - (q - p)) >= 5 for _, i, j, p, q in diff.get_opcodes()):
        score = min(score, 0.5)
    if not 0.035 < seconds / (len(text) + 8) < 0.12:  # skipped a part, or added something
        score = min(score, 0.5)
    return score


def main(command, takes_file, work, out, *names):
    os.makedirs(work, exist_ok=True)
    with open(takes_file, encoding="utf-8") as f:
        takes = {t["file"]: t for t in json.load(f)}
    todo = {k: t for k, t in takes.items() if not os.path.exists(os.path.join(out, k))}
    log = os.path.join(work, "jobs.json")
    state = json.load(open(log)) if os.path.exists(log) else {"jobs": [], "tokens": 0, "checks": {}}

    def save():
        with open(log + ".part", "w") as f:
            json.dump(state, f)
        os.replace(log + ".part", log)

    def take_in(item):
        key, answer = item
        try:
            state["tokens"] += answer.get("usageMetadata", {}).get("candidatesTokenCount", 0)
            score, seconds, said = finish(takes[key], samples(answer), work, out)
        except (KeyError, IndexError, ValueError, subprocess.CalledProcessError) as err:
            score, seconds, said = 0, 0, f"unreadable: {err!r}"
        state["checks"][key] = {"score": round(score, 3), "seconds": round(seconds, 1), "said": said}
        if score < GOOD:
            print(f"  REDO {key} {score:.2f}: {takes[key]['turns'][0]['text'][:60]} | {said[:90]}", flush=True)

    if command == "recheck":
        def again(key):
            path = os.path.join(work, key)
            if not os.path.exists(path):
                return
            old = state["checks"].get(key, {})
            said = heard(path, STRONG_MODEL)
            score = score_of(takes[key], said, old.get("seconds", 0))
            state["checks"][key] = {**old, "score": round(score, 3), "said": said}
            print(f"  {'kept' if score >= GOOD else 'REDO'} {key} {score:.2f} {old.get('seconds')} s: {takes[key]['turns'][0]['text'][:70]} | {said[:90]}", flush=True)
            if score >= GOOD:
                os.replace(path, os.path.join(out, key))

        with ThreadPoolExecutor(4) as pool:
            list(pool.map(again, todo))
    elif command == "now":
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(take_in, [(n, api(f"models/{MODEL}:generateContent", request(takes[n]))) for n in names]))
    elif command == "submit":
        busy = {k for job in state["jobs"] for k in job["keys"]}
        new = [k for k in todo if k not in busy]
        for n in range(0, len(new), 60):
            chunk = new[n:n + 60]
            job = api(f"models/{MODEL}:batchGenerateContent", {"batch": {"display_name": f"toefl-{time.strftime('%m%d-%H%M')}-{n // 60}", "input_config": {"requests": {"requests": [{"request": request(takes[k]), "metadata": {"key": k}} for k in chunk]}}}})
            state["jobs"].append({"name": job["name"], "keys": chunk})
            save()
        print(f"sent {len(new)} takes")
    elif command == "collect":
        for job in list(state["jobs"]):
            info = api(job["name"], timeout=600)
            status = info.get("metadata", {}).get("state")
            if not info.get("done") and not str(status).endswith(("SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED")):
                print(f"  {job['name']}: {status}")
                continue
            answers = info.get("response", {}).get("inlinedResponses", {}).get("inlinedResponses", [])
            print(f"  {job['name']}: {status}, {len(answers)} answers", flush=True)
            with ThreadPoolExecutor(6) as pool:
                list(pool.map(take_in, [(a["metadata"]["key"], a["response"]) for a in answers if "response" in a]))
            for a in answers:
                if "response" not in a:
                    print("  no sound:", a.get("metadata"), a.get("error"))
            state["jobs"].remove(job)
            save()
    save()
    left = [k for k in takes if not os.path.exists(os.path.join(out, k))]
    print(f"{len(takes) - len(left)} of {len(takes)} ready, {len(state['jobs'])} jobs waiting, {state['tokens']} audio tokens so far")


if __name__ == "__main__":
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
