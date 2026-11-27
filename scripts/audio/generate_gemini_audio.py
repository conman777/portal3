#!/usr/bin/env python3
"""Generate Aperture Science music/ambience via Lyria 3 Clip and PA voice lines via Gemini 3.8 Flash TTS."""

from __future__ import annotations
import base64
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

OUT_DIR = pathlib.Path("/Users/conordart/.t3/projects/portal3/public/assets/sfx")
RAW_DIR = pathlib.Path("/tmp/portal3-gemini-audio")
OUT_DIR.mkdir(parents=True, exist_ok=True)
RAW_DIR.mkdir(parents=True, exist_ok=True)

API_KEY = os.environ["GEMINI_API_KEY"].strip()


def api_request(method: str, url: str, body: dict | None = None, timeout: int = 90):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": API_KEY,
        },
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        msg = e.read().decode("utf-8", "replace")[:800].replace(API_KEY, "[REDACTED]")
        raise RuntimeError(f"HTTP {e.code} from {url}: {msg}") from None


def find_audio_blob(obj) -> tuple[str, bytes] | None:
    """Recursively locate an audio base64 blob inside a Gemini/Interactions JSON payload."""
    if isinstance(obj, dict):
        # Interactions output format: {"type": "audio", "mime_type": "...", "data": "..."}
        if obj.get("type") == "audio" and isinstance(obj.get("data"), str):
            mime = obj.get("mime_type") or obj.get("mimeType") or "audio/mpeg"
            return mime, base64.b64decode(obj["data"])
        # inlineData format: {"mimeType": "audio/...", "data": "..."}
        mime = obj.get("mimeType") or obj.get("mime_type")
        if isinstance(mime, str) and mime.startswith("audio/") and isinstance(obj.get("data"), str):
            return mime, base64.b64decode(obj["data"])
        for v in obj.values():
            found = find_audio_blob(v)
            if found:
                return found
    elif isinstance(obj, list):
        for item in obj:
            found = find_audio_blob(item)
            if found:
                return found
    return None


def generate_lyria(name: str, prompt: str) -> pathlib.Path:
    print(f"[Lyria 3 Clip] Generating {name}...", flush=True)
    res = api_request(
        "POST",
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {"model": "lyria-3-clip-preview", "input": prompt},
        timeout=120,
    )
    found = find_audio_blob(res)
    interaction_id = res.get("id")
    if not found and interaction_id:
        for _ in range(30):
            if res.get("status") in ("completed", "failed", "cancelled"):
                break
            time.sleep(2)
            res = api_request(
                "GET",
                f"https://generativelanguage.googleapis.com/v1beta/interactions/{interaction_id}",
                timeout=30,
            )
            found = find_audio_blob(res)
            if found:
                break
    if not found:
        # Print redacted skeleton for diagnostics
        def skeleton(x, depth=0):
            if depth > 4:
                return type(x).__name__
            if isinstance(x, dict):
                return {k: (f"<str len={len(v)}>" if isinstance(v, str) and len(v) > 80 else skeleton(v, depth + 1)) for k, v in x.items()}
            if isinstance(x, list):
                return [skeleton(i, depth + 1) for i in x[:4]]
            return x
        raise RuntimeError(f"No audio blob in Lyria response for {name}: {json.dumps(skeleton(res), indent=2)}")
    mime, raw = found
    ext = ".wav" if "wav" in mime else ".mp3" if "mpeg" in mime or "mp3" in mime else ".ogg"
    raw_path = RAW_DIR / f"{name}{ext}"
    raw_path.write_bytes(raw)
    print(f"  -> saved {raw_path.name} ({mime}, {len(raw):,} bytes)", flush=True)
    return raw_path


def generate_tts(name: str, prompt: str, voice: str = "Kore") -> pathlib.Path:
    print(f"[Gemini 3.8 Flash TTS] Generating {name}...", flush=True)
    res = api_request(
        "POST",
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent",
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {"voiceName": voice}
                    }
                },
            },
        },
        timeout=90,
    )
    found = find_audio_blob(res)
    if not found:
        raise RuntimeError(f"No audio blob in TTS response for {name}")
    mime, raw = found
    ext = ".wav" if "wav" in mime else ".pcm"
    raw_path = RAW_DIR / f"{name}{ext}"
    raw_path.write_bytes(raw)
    print(f"  -> saved {raw_path.name} ({mime}, {len(raw):,} bytes)", flush=True)
    return raw_path


LYRIA_TRACKS = {
    "ambience-lab": (
        "Dark minimalist futuristic science laboratory ambient soundscape, subtle cold analog synthesizer drone, "
        "distant cavernous air conditioning resonance, sterile sci-fi testing chamber atmosphere inspired by Portal 2, "
        "slow evolving harmonic texture, completely instrumental, no drums, no percussion, no vocals, steady volume for looping."
    ),
    "bridge-hum": (
        "Ethereal shimmering futuristic sci-fi energy bridge pad, luminous crystalline glassy harmonic chord, "
        "steady radiant cyan light synthesizer sustain inspired by Portal 2 hard light bridge, "
        "completely instrumental, no drums, no rhythm, no vocals, smooth continuous sustain for looping."
    ),
    "transit-chime": (
        "Clean futuristic laboratory elevator arrival chime, warm bell-like crystalline sci-fi three-note harmonic chord "
        "with gentle metallic shimmer and lush cavernous hall decay, minimalist Portal 2 aperture aesthetic, instrumental, no drums, no vocals."
    ),
    "course-complete": (
        "Uplifting retro-futuristic scientific laboratory completion fanfare, crisp warm analog synthesizer arpeggio "
        "resolving into a triumphant crystalline major chord, Portal 2 testing chamber victory stinger, instrumental, no vocals."
    ),
}

TTS_LINES = {
    "vo-chamber01": "Welcome to Test Chamber zero one. Retrieve the Weighted Storage Cube, and please refrain from damaging the observation glass. It is surprisingly expensive.",
    "vo-chamber02": "Test Chamber zero two. Momentum is conserved between portals. In layman's terms: speedy thing goes in, speedy thing comes out.",
    "vo-chamber03": "Test Chamber zero three introduces the Thermal Discouragement Beam. Please avoid looking directly into the beam, or standing inside it.",
    "vo-chamber04": "Test Chamber zero four features a Hard Light Bridge. Do not be alarmed by the abyss below; the bridge is mostly solid.",
    "vo-chamber05": "Test Chamber zero five. Please step calmly onto the Aerial Faith Plate. Aperture Science is not liable for sudden altitude.",
    "vo-complete": "Testing course complete. Your performance has been logged as... unexpectedly adequate. Thank you for participating in Aperture Science enrichment.",
}


def main():
    for name, prompt in LYRIA_TRACKS.items():
        generate_lyria(name, prompt)
    for name, prompt in TTS_LINES.items():
        generate_tts(name, prompt)
    print("ALL GEMINI AUDIO GENERATED!", flush=True)


if __name__ == "__main__":
    main()
