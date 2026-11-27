#!/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13
"""Render studio-grade 48 kHz foley SFX, chamber convolution IR, and post-process Lyria 3 + Gemini TTS assets into public/assets/sfx/*.m4a."""

import math
import pathlib
import subprocess
import tempfile
import wave
import numpy as np

SR = 48000
RAW_DIR = pathlib.Path("/tmp/portal3-gemini-audio")
OUT_DIR = pathlib.Path("/Users/conordart/.t3/projects/portal3/public/assets/sfx")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def write_wav(path: pathlib.Path, audio: np.ndarray, sr: int = SR):
    if audio.ndim == 1:
        audio = np.stack([audio, audio], axis=1)
    peak = np.max(np.abs(audio))
    if peak > 0.98:
        audio = audio * (0.96 / peak)
    pcm = np.clip(audio * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(audio.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def read_audio_to_float(path: pathlib.Path) -> tuple[np.ndarray, int]:
    """Decode any .mp3/.wav/.ogg via macOS afconvert to 48kHz stereo float32."""
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = pathlib.Path(tmp.name)
    try:
        subprocess.run(
            ["/usr/bin/afconvert", "-f", "WAVE", "-d", f"LEI16@{SR}", "-c", "2", str(path), str(tmp_path)],
            check=True,
            capture_output=True,
        )
        with wave.open(str(tmp_path), "rb") as wf:
            ch = wf.getnchannels()
            frames = wf.readframes(wf.getnframes())
            sr = wf.getframerate()
        arr = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        arr = arr.reshape(-1, ch)
        if ch == 1:
            arr = np.repeat(arr, 2, axis=1)
        return arr, sr
    finally:
        tmp_path.unlink(missing_ok=True)


def export_m4a(name: str, audio: np.ndarray, bitrate: int = 128000, sr: int = SR):
    out_path = OUT_DIR / f"{name}.m4a"
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = pathlib.Path(tmp.name)
    try:
        write_wav(tmp_path, audio, sr)
        subprocess.run(
            ["/usr/bin/afconvert", "-f", "m4af", "-d", "aac", "-b", str(bitrate), str(tmp_path), str(out_path)],
            check=True,
            capture_output=True,
        )
    finally:
        tmp_path.unlink(missing_ok=True)
    print(f"  -> {out_path.name} ({out_path.stat().st_size:,} bytes)", flush=True)


# --- DSP primitives ---
def biquad_fft(sig: np.ndarray, mode: str, f_low: float, f_high: float = 0.0, sr: int = SR) -> np.ndarray:
    n = sig.shape[0]
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    spec = np.fft.rfft(sig, axis=0)
    if mode == "lowpass":
        gain = 1.0 / np.sqrt(1.0 + (freqs / max(1.0, f_low)) ** 4)
    elif mode == "highpass":
        gain = 1.0 / np.sqrt(1.0 + (max(1.0, f_low) / np.maximum(freqs, 1e-3)) ** 4)
    elif mode == "bandpass":
        hp = 1.0 / np.sqrt(1.0 + (max(1.0, f_low) / np.maximum(freqs, 1e-3)) ** 4)
        lp = 1.0 / np.sqrt(1.0 + (freqs / max(f_low + 10.0, f_high)) ** 4)
        gain = hp * lp
    elif mode == "peak":
        # f_low = center, f_high = Q
        q = max(0.5, f_high)
        gain = 1.0 + 1.4 / (1.0 + ((freqs - f_low) / (f_low / q)) ** 2)
    else:
        gain = np.ones_like(freqs)
    if sig.ndim == 2:
        gain = gain[:, None]
    return np.fft.irfft(spec * gain, n=n, axis=0).astype(np.float32)


def saturate(x: np.ndarray, drive: float = 1.6) -> np.ndarray:
    return np.tanh(x * drive) / math.tanh(drive)


def exp_sweep(t: np.ndarray, f0: float, f1: float, dur: float) -> np.ndarray:
    u = np.clip(t / max(dur, 1e-4), 0.0, 1.0)
    k = math.log(max(f1, 1.0) / max(f0, 1.0)) / max(dur, 1e-4)
    if abs(k) < 1e-6:
        phase = 2.0 * math.pi * f0 * t
    else:
        phase = 2.0 * math.pi * f0 * (np.exp(k * np.minimum(t, dur)) - 1.0) / k
    return phase


def fade_edges(x: np.ndarray, fade_in_s: float = 0.002, fade_out_s: float = 0.02) -> np.ndarray:
    n = x.shape[0]
    fi = min(n // 2, max(1, int(fade_in_s * SR)))
    fo = min(n // 2, max(1, int(fade_out_s * SR)))
    env = np.ones(n, dtype=np.float32)
    env[:fi] = np.linspace(0.0, 1.0, fi)
    env[-fo:] = np.linspace(1.0, 0.0, fo) ** 1.5
    return x * (env[:, None] if x.ndim == 2 else env)


def make_seamless_loop(audio: np.ndarray, target_sec: float, crossfade_sec: float = 2.5, start_sec: float = 1.5) -> np.ndarray:
    start = min(int(start_sec * SR), max(0, audio.shape[0] - int((target_sec + crossfade_sec) * SR)))
    n_target = int(target_sec * SR)
    n_xfade = int(crossfade_sec * SR)
    avail = audio.shape[0] - start
    if avail < n_target + n_xfade:
        n_target = max(SR * 4, avail - n_xfade)
    head = audio[start : start + n_target].copy()
    tail = audio[start + n_target : start + n_target + n_xfade].copy()
    n_xfade = min(len(tail), len(head) // 2)
    if n_xfade > 100:
        w = np.linspace(0.0, 1.0, n_xfade, dtype=np.float32)[:, None]
        # Equal-power crossfade
        head[:n_xfade] = head[:n_xfade] * np.sin(w * math.pi * 0.5) + tail[:n_xfade] * np.cos(w * math.pi * 0.5)
    return head


def normalize_rms(audio: np.ndarray, target_rms: float = 0.18) -> np.ndarray:
    rms = float(np.sqrt(np.mean(audio ** 2)) + 1e-8)
    out = audio * (target_rms / rms)
    peak = float(np.max(np.abs(out)))
    if peak > 0.94:
        out *= 0.94 / peak
    return out


# --- 1. Concrete & Glass Chamber Impulse Response ---
def build_chamber_ir() -> np.ndarray:
    dur = 1.35
    n = int(dur * SR)
    rng = np.random.default_rng(42)
    ir = np.zeros((n, 2), dtype=np.float32)
    # Early reflections of an ~18x12x9m concrete/glass Aperture test chamber
    taps = [
        (0.011, 0.42, 0.34), (0.017, 0.28, 0.38), (0.024, 0.31, 0.25),
        (0.033, 0.22, 0.29), (0.045, 0.20, 0.17), (0.058, 0.15, 0.19),
        (0.074, 0.14, 0.12), (0.091, 0.11, 0.13),
    ]
    for sec, gl, gr in taps:
        idx = int(sec * SR)
        ir[idx, 0] += gl
        ir[idx, 1] += gr
    # Diffuse exponentially decaying stereo tail with progressive high-frequency damping
    t = np.arange(n, dtype=np.float32) / SR
    noise_l = rng.standard_normal(n).astype(np.float32)
    noise_r = rng.standard_normal(n).astype(np.float32)
    tail_raw = np.stack([noise_l, noise_r], axis=1)
    low_tail = biquad_fft(tail_raw, "lowpass", 1800) * np.exp(-t / 0.38)[:, None]
    mid_tail = biquad_fft(tail_raw, "bandpass", 900, 4800) * np.exp(-t / 0.22)[:, None]
    high_tail = biquad_fft(tail_raw, "highpass", 4200) * np.exp(-t / 0.10)[:, None]
    pre_delay = np.clip((t - 0.014) / 0.018, 0.0, 1.0)[:, None]
    ir += pre_delay * (0.22 * low_tail + 0.16 * mid_tail + 0.06 * high_tail)
    ir = fade_edges(ir, 0.001, 0.12)
    ir /= (np.max(np.abs(ir)) + 1e-6) * 1.6
    return ir


# --- 2. Portal Gun Shots (3 Cinematic Variations Each for Blue & Orange — Iconic Portal 2 ASHPD Sound) ---
def build_portal_shot(is_red: bool, variant: int = 0) -> np.ndarray:
    dur = 0.88
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng((101 if is_red else 202) + variant * 53)
    pj = 1.0 + (variant - 1) * 0.032

    # 1. Mechanical ASHPD trigger-latch + pneumatic claw snap transient (0–28 ms)
    latch = (
        np.sin(2 * math.pi * 1950 * pj * t) * 0.35
        + np.sin(2 * math.pi * 3420 * pj * t) * 0.22
    ) * np.exp(-t / 0.008) * 0.45
    snap_n = rng.standard_normal((n, 2)).astype(np.float32)
    snap = biquad_fft(snap_n, "bandpass", 2200, 11000) * np.exp(-t / 0.014)[:, None] * 0.72

    # 2. Iconic deep quantum sub-bass "BWOMP" punch (chest-thumping drop)
    f0, f1 = (112.0 * pj, 28.0) if is_red else (138.0 * pj, 34.0)
    sub = np.sin(exp_sweep(t, f0, f1, 0.21)) * np.exp(-t / 0.115) * 0.78
    sub_harm = np.sin(exp_sweep(t, f0 * 2.02, f1 * 1.9, 0.19)) * np.exp(-t / 0.085) * 0.28

    # 3. Dual-layer stereo FM quantum plasma discharge (signature Portal energy warble)
    cf0, cf1 = (1120.0 * pj, 165.0) if is_red else (1520.0 * pj, 235.0)
    mod_f = (290.0 * pj, 58.0) if is_red else (415.0 * pj, 86.0)
    mod_idx = (3.8 * np.exp(-t / 0.068) + 0.8 * np.exp(-t / 0.18))
    mod_l = np.sin(exp_sweep(t, mod_f[0], mod_f[1], 0.28)) * mod_idx
    mod_r = np.sin(exp_sweep(t, mod_f[0] * 1.018, mod_f[1] * 0.982, 0.28) + 0.4) * mod_idx
    chirp_l = np.sin(exp_sweep(t, cf0, cf1, 0.29) + mod_l) * np.exp(-t / 0.11)
    chirp_r = np.sin(exp_sweep(t, cf0 * 1.012, cf1 * 0.988, 0.29) + mod_r) * np.exp(-t / 0.11)
    chirp = np.stack([chirp_l, chirp_r], axis=1) * 0.44

    # 4. High-voltage plasma arc crackle (micro-sparks bursting during first 140ms)
    crackle_n = rng.standard_normal((n, 2)).astype(np.float32)
    crackle_gate = (0.45 + 0.55 * np.sin(2 * math.pi * (88.0 + variant * 13.0) * t)) * np.exp(-t / 0.075)
    crackle = biquad_fft(crackle_n, "bandpass", 3200, 12500) * crackle_gate[:, None] * 0.46

    # 5. Sweeping stereo vacuum-chamber WHOOSH tail (air rushing into the quantum barrel)
    whoosh_n = rng.standard_normal((n, 2)).astype(np.float32)
    whoosh_lo = biquad_fft(whoosh_n, "bandpass", 340 if is_red else 520, 2600 if is_red else 3800)
    whoosh_env = (np.clip(t / 0.032, 0.0, 1.0) * np.exp(-np.maximum(0.0, t - 0.028) / 0.19))[:, None]
    whoosh = whoosh_lo * whoosh_env * 0.52

    # 6. Resonant quartz-chamber harmonic ring + post-shot claw re-clamp click at ~210ms
    ring_hz = (440.0 if is_red else 587.33) * pj
    ring_l = (np.sin(2 * math.pi * ring_hz * t) * 0.5 + np.sin(2 * math.pi * ring_hz * 1.498 * t) * 0.32) * np.exp(-t / 0.20)
    ring_r = (np.sin(2 * math.pi * ring_hz * 1.006 * t) * 0.5 + np.sin(2 * math.pi * ring_hz * 1.504 * t) * 0.32) * np.exp(-t / 0.20)
    ring = np.stack([ring_l, ring_r], axis=1) * 0.16

    t_clamp = np.maximum(0.0, t - 0.19)
    m_clamp = (t >= 0.19).astype(np.float32)
    clamp = (
        np.sin(2 * math.pi * 1240 * t_clamp) * 0.28 + np.sin(2 * math.pi * 2480 * t_clamp) * 0.16
    ) * np.exp(-t_clamp / 0.016) * m_clamp * 0.22

    mix = (latch + sub + sub_harm + clamp)[:, None] + snap + chirp + crackle + whoosh + ring
    mix = saturate(mix, 1.68)
    return fade_edges(mix, 0.0005, 0.09)


def build_portal_reject() -> np.ndarray:
    dur = 0.34
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(303)
    # Hollow damped click + sputtering fizzle dud
    thud = np.sin(exp_sweep(t, 175.0, 62.0, 0.09)) * np.exp(-t / 0.042) * 0.52
    stutter = (0.5 + 0.5 * np.sin(2 * math.pi * 46.0 * t)) * np.exp(-t / 0.085)
    fizz = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1400, 6200) * stutter[:, None] * 0.55
    metal_clack = (np.sin(2 * math.pi * 890 * t) + 0.5 * np.sin(2 * math.pi * 1340 * t)) * np.exp(-t / 0.022) * 0.22
    mix = thud[:, None] + fizz + metal_clack[:, None]
    return fade_edges(saturate(mix, 1.3), 0.001, 0.04)


def build_portal_warp() -> np.ndarray:
    dur = 0.62
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(404)
    # Deep Doppler bass inversion + stereo vacuum swirl
    env = np.sin(np.clip(t / 0.18, 0.0, 1.0) * math.pi * 0.5) * np.exp(-np.maximum(0.0, t - 0.10) / 0.14)
    sub = np.sin(exp_sweep(t, 44.0, 168.0, 0.22)) * env * 0.62
    swirl_l = np.sin(exp_sweep(t, 190.0, 520.0, 0.26) + 0.8 * np.sin(2 * math.pi * 9 * t)) * env * 0.25
    swirl_r = np.sin(exp_sweep(t, 205.0, 495.0, 0.26) - 0.8 * np.sin(2 * math.pi * 9 * t)) * env * 0.25
    air = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 280, 2600) * (env ** 1.2)[:, None] * 0.58
    pop = np.sin(exp_sweep(t - 0.09, 320.0, 90.0, 0.07)) * np.exp(-np.maximum(0.0, t - 0.09) / 0.03) * (t >= 0.09) * 0.35
    mix = sub[:, None] + np.stack([swirl_l, swirl_r], axis=1) + air + pop[:, None]
    return fade_edges(saturate(mix, 1.4), 0.004, 0.08)


# --- 3. Realistic Terrazzo Footsteps (5 randomized variations) & Landing ---
def build_footstep(seed: int) -> np.ndarray:
    dur = 0.16
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)
    pitch_j = 1.0 + (rng.random() - 0.5) * 0.14
    # Soft rubber heel impact + hard terrazzo modal knock + subtle sole grit
    heel = np.sin(exp_sweep(t, 145 * pitch_j, 54 * pitch_j, 0.045)) * np.exp(-t / 0.018) * 0.48
    tile = (
        np.sin(2 * math.pi * 410 * pitch_j * t) * 0.45
        + np.sin(2 * math.pi * 790 * pitch_j * t) * 0.25
        + np.sin(2 * math.pi * 1420 * pitch_j * t) * 0.12
    ) * np.exp(-t / 0.014) * 0.24
    # Slight double transient (heel -> forefoot)
    t2 = np.maximum(0.0, t - 0.024)
    toe_mask = (t >= 0.024).astype(np.float32)
    grit = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 900, 4800)
    grit_env = (np.exp(-t / 0.012) * 0.55 + toe_mask * np.exp(-t2 / 0.019) * 0.42)[:, None]
    mix = (heel + tile)[:, None] + grit * grit_env * 0.42
    mix = biquad_fft(mix, "lowpass", 6400)
    return fade_edges(saturate(mix, 1.25), 0.0005, 0.025)


def build_landing() -> np.ndarray:
    dur = 0.42
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(505)
    # Heavy boot thump + Aperture Long-Fall Boot spring compression click
    thump = np.sin(exp_sweep(t, 132.0, 32.0, 0.14)) * np.exp(-t / 0.075) * 0.78
    t2 = np.maximum(0.0, t - 0.028)
    m2 = (t >= 0.028).astype(np.float32)
    second_boot = np.sin(exp_sweep(t2, 110.0, 38.0, 0.11)) * np.exp(-t2 / 0.05) * m2 * 0.45
    spring = (
        np.sin(2 * math.pi * 920 * t2) * 0.35 + np.sin(2 * math.pi * 1680 * t2) * 0.25
    ) * np.exp(-t2 / 0.028) * m2 * 0.22
    grit = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 350, 3600) * np.exp(-t / 0.045)[:, None] * 0.55
    mix = (thump + second_boot + spring)[:, None] + grit
    return fade_edges(saturate(mix, 1.45), 0.0008, 0.05)


# --- 4. Mechanical Super Button, Chamberlock Door, Cube Impacts, Gravity Beam ---
def build_button(press: bool) -> np.ndarray:
    dur = 0.38 if press else 0.26
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(601 if press else 602)
    if press:
        clunk = np.sin(exp_sweep(t, 145.0, 44.0, 0.09)) * np.exp(-t / 0.045) * 0.65
        latch = (np.sin(2 * math.pi * 610 * t) + 0.5 * np.sin(2 * math.pi * 1190 * t)) * np.exp(-t / 0.026) * 0.26
        # Warm subtle electronic confirmation blip at +45ms
        t2 = np.maximum(0.0, t - 0.045)
        m2 = (t >= 0.045).astype(np.float32)
        chime = (np.sin(2 * math.pi * 523.25 * t2) + 0.45 * np.sin(2 * math.pi * 783.99 * t2)) * np.exp(-t2 / 0.11) * m2 * 0.22
        air = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 800, 3800) * np.exp(-t / 0.035)[:, None] * 0.38
        mix = (clunk + latch + chime)[:, None] + air
    else:
        spring = np.sin(exp_sweep(t, 82.0, 142.0, 0.07)) * np.exp(-t / 0.04) * 0.48
        click = (np.sin(2 * math.pi * 760 * t) + 0.4 * np.sin(2 * math.pi * 1450 * t)) * np.exp(-t / 0.02) * 0.22
        air = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1100, 4200) * np.exp(-t / 0.03)[:, None] * 0.28
        mix = (spring + click)[:, None] + air
    return fade_edges(saturate(mix, 1.35), 0.001, 0.04)


def build_door() -> np.ndarray:
    dur = 0.92
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(707)
    # Pneumatic hiss release + deep heavy servo rail slide + steel stop lock at 0.58s
    hiss_env = (np.clip(t / 0.04, 0.0, 1.0) * np.exp(-t / 0.18))[:, None]
    hiss = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1600, 7200) * hiss_env * 0.42
    slide_env = np.clip(t / 0.08, 0.0, 1.0) * np.clip((0.64 - t) / 0.14, 0.0, 1.0)
    rumble = (
        np.sin(2 * math.pi * 62 * t) * 0.45
        + np.sin(2 * math.pi * 93 * t + 0.4 * np.sin(2 * math.pi * 11 * t)) * 0.32
    ) * slide_env * 0.38
    rail = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 220, 1200) * slide_env[:, None] * 0.44
    t2 = np.maximum(0.0, t - 0.56)
    m2 = (t >= 0.56).astype(np.float32)
    stop_thud = np.sin(exp_sweep(t2, 125.0, 38.0, 0.12)) * np.exp(-t2 / 0.06) * m2 * 0.68
    stop_clank = (
        np.sin(2 * math.pi * 485 * t2) * 0.4 + np.sin(2 * math.pi * 965 * t2) * 0.25
    ) * np.exp(-t2 / 0.05) * m2 * 0.24
    mix = hiss + rumble[:, None] + rail + (stop_thud + stop_clank)[:, None]
    return fade_edges(saturate(mix, 1.4), 0.002, 0.08)


def build_cube_impact(seed: int) -> np.ndarray:
    dur = 0.42
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)
    pj = 1.0 + (rng.random() - 0.5) * 0.08
    # Rubber corner bumper thud + hollow Aperture titanium/composite modal body ring
    thud = np.sin(exp_sweep(t, 138 * pj, 46 * pj, 0.085)) * np.exp(-t / 0.045) * 0.62
    modes = [(312, 0.11, 0.24), (587, 0.085, 0.16), (945, 0.06, 0.11), (1530, 0.04, 0.07), (2290, 0.025, 0.04)]
    body = np.zeros(n, dtype=np.float32)
    for hz, dec, amp in modes:
        body += np.sin(2 * math.pi * hz * pj * t) * np.exp(-t / dec) * amp
    transient = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 700, 4800) * np.exp(-t / 0.015)[:, None] * 0.48
    mix = (thud + body)[:, None] + transient
    return fade_edges(saturate(mix, 1.35), 0.0005, 0.04)


def build_pickup_drop(is_pickup: bool) -> np.ndarray:
    dur = 0.28
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(801 if is_pickup else 802)
    f0, f1 = (260.0, 560.0) if is_pickup else (460.0, 190.0)
    tone1 = np.sin(exp_sweep(t, f0, f1, 0.14)) * np.exp(-t / 0.08) * 0.38
    tone2 = np.sin(exp_sweep(t, f0 * 1.5, f1 * 1.5, 0.14)) * np.exp(-t / 0.065) * 0.22
    air = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1200, 4800) * np.exp(-t / 0.05)[:, None] * 0.26
    mix = (tone1 + tone2)[:, None] + air
    return fade_edges(saturate(mix, 1.2), 0.002, 0.04)


def build_hold_hum() -> np.ndarray:
    dur = 4.0
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Smooth seamless stereo zero-point tractor hum (exact integer cycles for click-free looping!)
    lfo = 0.5 + 0.5 * np.sin(2 * math.pi * 1.5 * t)
    base_l = (
        np.sin(2 * math.pi * 110.0 * t) * 0.42
        + np.sin(2 * math.pi * 165.0 * t + 0.3 * np.sin(2 * math.pi * 2.0 * t)) * 0.28
        + np.sin(2 * math.pi * 330.0 * t) * (0.12 + 0.06 * lfo)
    )
    base_r = (
        np.sin(2 * math.pi * 110.0 * t + 0.4) * 0.42
        + np.sin(2 * math.pi * 165.0 * t - 0.3 * np.sin(2 * math.pi * 2.0 * t)) * 0.28
        + np.sin(2 * math.pi * 330.0 * t + 0.8) * (0.12 + 0.06 * (1.0 - lfo))
    )
    mix = np.stack([base_l, base_r], axis=1) * 0.35
    return mix


def build_laser_lock() -> np.ndarray:
    dur = 0.55
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Crisp Aperture laser receptacle power-up triad + mechanical relay lock
    relay = np.sin(exp_sweep(t, 340.0, 120.0, 0.03)) * np.exp(-t / 0.015) * 0.45
    t2 = np.maximum(0.0, t - 0.025)
    m2 = (t >= 0.025).astype(np.float32)
    env = np.clip(t2 / 0.02, 0.0, 1.0) * np.exp(-t2 / 0.17) * m2
    chord_l = (np.sin(2 * math.pi * 440.0 * t2) * 0.42 + np.sin(2 * math.pi * 659.25 * t2) * 0.34 + np.sin(2 * math.pi * 880.0 * t2) * 0.24) * env
    chord_r = (np.sin(2 * math.pi * 442.0 * t2) * 0.42 + np.sin(2 * math.pi * 657.0 * t2) * 0.34 + np.sin(2 * math.pi * 883.0 * t2) * 0.24) * env
    mix = relay[:, None] + np.stack([chord_l, chord_r], axis=1) * 0.55
    return fade_edges(saturate(mix, 1.2), 0.001, 0.06)


def build_fizzle() -> np.ndarray:
    dur = 0.65
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(909)
    # Iconic Material Emancipation Grill wash + shimmering plasma crackle
    wash = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 750, 7500)
    wash *= (np.clip(t / 0.02, 0.0, 1.0) * np.exp(-t / 0.16))[:, None] * 0.62
    crackle = np.sin(exp_sweep(t, 2800.0, 320.0, 0.42) + 3.5 * np.sin(2 * math.pi * 65 * t)) * np.exp(-t / 0.14) * 0.32
    sub = np.sin(exp_sweep(t, 160.0, 48.0, 0.22)) * np.exp(-t / 0.09) * 0.34
    mix = wash + crackle[:, None] + sub[:, None]
    return fade_edges(saturate(mix, 1.45), 0.001, 0.07)


def build_catapult() -> np.ndarray:
    dur = 0.78
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(1010)
    # Heavy spring-loaded Faith Plate CLANG-THWACK + pressurized pneumatic air blast + upward whoosh
    thwack = np.sin(exp_sweep(t, 215.0, 44.0, 0.13)) * np.exp(-t / 0.065) * 0.78
    plate_ring = (
        np.sin(2 * math.pi * 490 * t) * 0.38
        + np.sin(2 * math.pi * 870 * t) * 0.24
        + np.sin(2 * math.pi * 1490 * t) * 0.14
    ) * np.exp(-t / 0.055) * 0.42
    piston = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 950, 6800)
    piston_env = (np.clip(t / 0.015, 0.0, 1.0) * np.exp(-t / 0.14))[:, None]
    t2 = np.maximum(0.0, t - 0.04)
    whoosh = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 320, 2600)
    whoosh_env = (np.clip(t2 / 0.07, 0.0, 1.0) * np.exp(-t2 / 0.22) * (t >= 0.04))[:, None]
    mix = (thwack + plate_ring)[:, None] + piston * piston_env * 0.58 + whoosh * whoosh_env * 0.48
    return fade_edges(saturate(mix, 1.5), 0.0005, 0.08)


def build_water_splash() -> np.ndarray:
    dur = 1.15
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(1111)
    # Heavy plunge thump + liquid splash burst + bubbling toxic-coolant sizzle tail
    plunge = np.sin(exp_sweep(t, 165.0, 42.0, 0.14)) * np.exp(-t / 0.065) * 0.62
    splash_n = rng.standard_normal((n, 2)).astype(np.float32)
    splash = biquad_fft(splash_n, "bandpass", 420, 3200) * (np.clip(t / 0.015, 0.0, 1.0) * np.exp(-t / 0.19))[:, None] * 0.72
    # Bubbling droplets (chirping water bubbles at random offsets)
    bubbles = np.zeros((n, 2), dtype=np.float32)
    for _ in range(18):
        start = int((0.05 + rng.random() * 0.65) * SR)
        bdur = 0.035 + rng.random() * 0.05
        bn = min(int(bdur * SR), n - start)
        if bn <= 16:
            continue
        bt = np.arange(bn, dtype=np.float32) / SR
        f0 = 320.0 + rng.random() * 680.0
        b = np.sin(exp_sweep(bt, f0, f0 * 1.9, bdur)) * np.sin(math.pi * bt / bdur) * (0.08 + rng.random() * 0.12)
        pan = rng.random()
        bubbles[start : start + bn, 0] += b * (1.0 - pan * 0.5)
        bubbles[start : start + bn, 1] += b * (0.5 + pan * 0.5)
    # Acidic coolant steam sizzle
    sizzle = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "highpass", 2800)
    sizzle *= (np.clip((t - 0.08) / 0.12, 0.0, 1.0) * np.exp(-np.maximum(0.0, t - 0.12) / 0.34))[:, None] * 0.34
    mix = plunge[:, None] + splash + bubbles + sizzle
    return fade_edges(saturate(mix, 1.35), 0.001, 0.12)


def build_laser_burn() -> np.ndarray:
    dur = 0.52
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(1212)
    # High-voltage thermal scorch sizzle + warning low pulse
    buzz = (np.sin(2 * math.pi * 142 * t) * 0.35 + np.sin(2 * math.pi * 284 * t + 1.8 * np.sin(2 * math.pi * 38 * t)) * 0.28)
    sizzle = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1800, 8200) * 0.45
    env = np.clip(t / 0.025, 0.0, 1.0) * np.exp(-t / 0.22)
    mix = (buzz[:, None] + sizzle) * env[:, None]
    return fade_edges(saturate(mix, 1.5), 0.002, 0.06)


def build_dropper_release() -> np.ndarray:
    dur = 0.64
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(1313)
    # Pneumatic chute depressurization + iris petal clack + descending vacuum whoosh
    clack = (np.sin(2 * math.pi * 540 * t) + 0.5 * np.sin(2 * math.pi * 1080 * t)) * np.exp(-t / 0.024) * 0.36
    hiss = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1100, 5600)
    hiss *= (np.clip(t / 0.03, 0.0, 1.0) * np.exp(-t / 0.18))[:, None] * 0.46
    t2 = np.maximum(0.0, t - 0.09)
    chute = np.sin(exp_sweep(t2, 260.0, 95.0, 0.28)) * np.exp(-t2 / 0.14) * (t >= 0.09) * 0.34
    mix = (clack + chute)[:, None] + hiss
    return fade_edges(saturate(mix, 1.3), 0.001, 0.06)


def build_pedestal_press() -> np.ndarray:
    dur = 0.34
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(1414)
    # Crisp Aperture dome-button mechanical snap + warm ascending electronic activation ding
    click = np.sin(exp_sweep(t, 380.0, 95.0, 0.04)) * np.exp(-t / 0.018) * 0.55
    t2 = np.maximum(0.0, t - 0.028)
    m2 = (t >= 0.028).astype(np.float32)
    ding = (np.sin(2 * math.pi * 659.25 * t2) * 0.34 + np.sin(2 * math.pi * 987.77 * t2) * 0.22) * np.exp(-t2 / 0.095) * m2
    snap = biquad_fft(rng.standard_normal((n, 2)).astype(np.float32), "bandpass", 1600, 6800) * np.exp(-t / 0.014)[:, None] * 0.38
    return fade_edges(saturate((click + ding)[:, None] + snap, 1.25), 0.0005, 0.03)


def build_timer_tick() -> np.ndarray:
    dur = 0.14
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Classic Portal 2 clean high-tech countdown metronome tick
    tick = (np.sin(2 * math.pi * 1174.66 * t) * 0.36 + np.sin(2 * math.pi * 2349.32 * t) * 0.16) * np.exp(-t / 0.022)
    body = np.sin(exp_sweep(t, 420.0, 210.0, 0.025)) * np.exp(-t / 0.012) * 0.25
    return fade_edges(saturate((tick + body)[:, None], 1.15), 0.0005, 0.02)


def build_relay_chime() -> np.ndarray:
    dur = 0.68
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Shimmering crystalline glass Laser Relay harmonic swell (distinct from heavy wall Receptacle)
    env = np.clip(t / 0.025, 0.0, 1.0) * np.exp(-t / 0.22)
    ch_l = (np.sin(2 * math.pi * 587.33 * t) * 0.36 + np.sin(2 * math.pi * 880.0 * t) * 0.30 + np.sin(2 * math.pi * 1318.5 * t) * 0.20) * env
    ch_r = (np.sin(2 * math.pi * 589.5 * t) * 0.36 + np.sin(2 * math.pi * 877.5 * t) * 0.30 + np.sin(2 * math.pi * 1322.0 * t) * 0.20) * env
    return fade_edges(saturate(np.stack([ch_l, ch_r], axis=1) * 0.62, 1.2), 0.002, 0.08)


def build_funnel_hum() -> np.ndarray:
    dur = 6.0
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # Seamless zero-gravity Excursion Funnel liquid-synth swirl (exact integer cycles over 6.0s!)
    w1 = 0.5 + 0.5 * np.sin(2 * math.pi * (2.0 / 6.0) * t)
    w2 = 0.5 + 0.5 * np.sin(2 * math.pi * (5.0 / 6.0) * t + 1.1)
    l = (
        np.sin(2 * math.pi * 98.0 * t) * 0.34
        + np.sin(2 * math.pi * 196.0 * t + 0.45 * np.sin(2 * math.pi * 1.0 * t)) * 0.28
        + np.sin(2 * math.pi * 294.0 * t) * (0.14 + 0.08 * w1)
        + np.sin(2 * math.pi * 441.0 * t) * (0.07 + 0.06 * w2)
    )
    r = (
        np.sin(2 * math.pi * 98.0 * t + 0.5) * 0.34
        + np.sin(2 * math.pi * 196.0 * t - 0.45 * np.sin(2 * math.pi * 1.0 * t)) * 0.28
        + np.sin(2 * math.pi * 294.0 * t + 0.9) * (0.14 + 0.08 * (1.0 - w1))
        + np.sin(2 * math.pi * 441.0 * t + 1.4) * (0.07 + 0.06 * (1.0 - w2))
    )
    return saturate(np.stack([l, r], axis=1) * 0.38, 1.15)


# --- 5. Post-process Lyria 3 & Gemini 3.8 Flash TTS into clean Aperture assets ---
def process_pa_voice(raw_wav: pathlib.Path) -> np.ndarray:
    """Apply subtle Aperture overhead PA speaker EQ + gentle compression so TTS sits naturally inside the test chamber."""
    audio, _ = read_audio_to_float(raw_wav)
    # Trim leading/trailing silence cleanly
    mono_abs = np.max(np.abs(audio), axis=1)
    idx = np.where(mono_abs > 0.008)[0]
    if len(idx) > 0:
        a = max(0, idx[0] - int(0.04 * SR))
        b = min(len(audio), idx[-1] + int(0.18 * SR))
        audio = audio[a:b]
    # Crisp Aperture intercom bandpass (clean speech clarity with subtle PA resonance, never muddy or harsh)
    pa = biquad_fft(audio, "bandpass", 240.0, 6400.0)
    pa = biquad_fft(pa, "peak", 2150.0, 2.2)
    # Subtle soft compression + tiny PA pre-chime ding (classic Aperture overhead speaker click-tone)
    pa = saturate(pa * 1.15, 1.25)
    pa = normalize_rms(pa, 0.16)
    # Add a super subtle 140ms two-tone Aperture intercom pre-chime before the voice!
    pad_n = int(0.24 * SR)
    t_ch = np.arange(pad_n, dtype=np.float32) / SR
    ding = (
        np.sin(2 * math.pi * 880.0 * t_ch) * np.exp(-t_ch / 0.055) * 0.11
        + np.sin(2 * math.pi * 1174.66 * np.maximum(0.0, t_ch - 0.08)) * np.exp(-np.maximum(0.0, t_ch - 0.08) / 0.07) * (t_ch >= 0.08) * 0.10
    )
    out = np.zeros((pad_n + len(pa), 2), dtype=np.float32)
    out[:pad_n, 0] += ding
    out[:pad_n, 1] += ding
    out[pad_n:] = pa
    return fade_edges(out, 0.002, 0.06)


def main():
    print("Building 48 kHz studio foley + convolution IR...", flush=True)
    export_m4a("chamber-ir", build_chamber_ir(), bitrate=128000)
    for v in range(3):
        export_m4a(f"portal-blue-{v}", build_portal_shot(False, v))
        export_m4a(f"portal-red-{v}", build_portal_shot(True, v))
    export_m4a("portal-reject", build_portal_reject())
    export_m4a("portal-warp", build_portal_warp())
    for i in range(5):
        export_m4a(f"step-{i}", build_footstep(1200 + i * 37))
    export_m4a("land", build_landing())
    export_m4a("button-press", build_button(True))
    export_m4a("button-release", build_button(False))
    export_m4a("door-open", build_door())
    export_m4a("impact-0", build_cube_impact(1401))
    export_m4a("impact-1", build_cube_impact(1402))
    export_m4a("pickup", build_pickup_drop(True))
    export_m4a("drop", build_pickup_drop(False))
    export_m4a("hold-hum", build_hold_hum())
    export_m4a("laser-lock", build_laser_lock())
    export_m4a("fizzle", build_fizzle())
    export_m4a("catapult", build_catapult())
    export_m4a("water-splash", build_water_splash())
    export_m4a("laser-burn", build_laser_burn())
    export_m4a("dropper-release", build_dropper_release())
    export_m4a("pedestal-press", build_pedestal_press())
    export_m4a("timer-tick", build_timer_tick())
    export_m4a("relay-chime", build_relay_chime())

    print("Post-processing Lyria 3 Clip assets...", flush=True)
    for name, cfg in {
        "ambience-lab": ("loop", 20.0, 2.5, 0.11),
        "bridge-hum": ("loop", 12.0, 2.0, 0.14),
        "transit-chime": ("stinger", 3.0, 0.0, 0.18),
        "course-complete": ("stinger", 4.8, 0.0, 0.19),
    }.items():
        matches = list(RAW_DIR.glob(f"{name}.*"))
        if not matches:
            print(f"  WARN: missing raw Lyria asset {name}", flush=True)
            continue
        audio, _ = read_audio_to_float(matches[0])
        kind, sec, xfade, rms = cfg
        if kind == "loop":
            audio = make_seamless_loop(audio, sec, xfade, start_sec=2.0)
            audio = normalize_rms(audio, rms)
        else:
            # Trim to crisp stinger length with smooth tail fade
            mono_abs = np.max(np.abs(audio), axis=1)
            idx = np.where(mono_abs > 0.015)[0]
            start = max(0, idx[0] - int(0.02 * SR)) if len(idx) else 0
            audio = audio[start : start + int(sec * SR)]
            audio = fade_edges(normalize_rms(audio, rms), 0.008, 0.65)
        export_m4a(name, audio, bitrate=128000)

    print("Post-processing Gemini 3.8 Flash TTS Aperture Announcer voice lines...", flush=True)
    for raw in sorted(RAW_DIR.glob("vo-*.wav")):
        export_m4a(raw.stem, process_pa_voice(raw), bitrate=96000)

    print("ALL AUDIO ASSETS BUILT!", flush=True)


if __name__ == "__main__":
    main()
