#!/usr/bin/env python3
"""
Deterministic generator for 4 warm, mellow, seamlessly loopable romantic
background tracks stored in client/public/audio/*.wav.

Uses only Python 3 standard library (math, struct, wave, array, os).
"""

import array
import math
import os
import wave

SAMPLE_RATE = 22050
TWO_PI = 2.0 * math.pi

NOTE_OFFSETS = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3,
    "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8,
    "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11,
}


def midi_to_hz(midi_note: float) -> float:
    return 440.0 * (2.0 ** ((midi_note - 69.0) / 12.0))


def note_hz(name: str) -> float:
    if len(name) >= 2 and name[1] in ("#", "b"):
        pitch, octave = name[:2], int(name[2:])
    else:
        pitch, octave = name[:1], int(name[1:])
    midi = (octave + 1) * 12 + NOTE_OFFSETS[pitch]
    return midi_to_hz(midi)


def add_note_circular(
    buf: list[float],
    start_sec: float,
    dur_sec: float,
    freq: float,
    amp: float,
    attack: float,
    release: float,
    harmonics: list[tuple[float, float]],
    vibrato_hz: float = 0.0,
    vibrato_depth: float = 0.0,
    decay_rate: float = 0.0,
) -> None:
    """Render a warm tone with smooth envelope into a circular buffer for seamless looping."""
    n_total = len(buf)
    start_idx = int(start_sec * SAMPLE_RATE)
    total_sec = dur_sec + release
    n_samples = int(total_sec * SAMPLE_RATE)
    attack_s = max(1, int(attack * SAMPLE_RATE))
    dur_s = max(1, int(dur_sec * SAMPLE_RATE))
    rel_s = max(1, int(release * SAMPLE_RATE))

    for i in range(n_samples):
        t = i / SAMPLE_RATE
        # Smooth cosine-shaped attack and release
        if i < attack_s:
            env = 0.5 * (1.0 - math.cos(math.pi * i / attack_s))
        elif i < dur_s:
            env = 1.0
        else:
            rel_pos = min(1.0, (i - dur_s) / rel_s)
            env = 0.5 * (1.0 + math.cos(math.pi * rel_pos))

        if decay_rate > 0.0:
            env *= math.exp(-decay_rate * t)

        vib = 1.0
        if vibrato_hz > 0.0 and vibrato_depth > 0.0:
            vib = 1.0 + vibrato_depth * math.sin(TWO_PI * vibrato_hz * t)

        val = 0.0
        for mult, h_amp in harmonics:
            # Higher harmonics decay gently faster for an organic acoustic feel
            h_decay = math.exp(-0.25 * (mult - 1.0) * t)
            val += h_amp * h_decay * math.sin(TWO_PI * freq * mult * vib * t)

        buf[(start_idx + i) % n_total] += amp * env * val


def apply_circular_reverb(buf: list[float], wet: float = 0.28) -> list[float]:
    """Apply multi-tap circular delay reverb so the tail wraps seamlessly across the loop."""
    n = len(buf)
    taps = [
        (int(0.083 * SAMPLE_RATE), 0.36),
        (int(0.149 * SAMPLE_RATE), 0.27),
        (int(0.241 * SAMPLE_RATE), 0.20),
        (int(0.373 * SAMPLE_RATE), 0.14),
        (int(0.521 * SAMPLE_RATE), 0.09),
    ]
    out = [0.0] * n
    for i in range(n):
        rev = 0.0
        for delay, gain in taps:
            rev += gain * buf[(i - delay) % n]
        out[i] = (1.0 - wet) * buf[i] + wet * rev

    # Gentle single-pole low-pass filter to keep highs silky warm
    alpha = 0.32
    y = out[-1]
    for i in range(n):
        y = y + alpha * (out[i] - y)
        out[i] = y
    return out


def save_wav(path: str, buf: list[float], target_peak: float = 0.72) -> None:
    peak = max((abs(x) for x in buf), default=1.0)
    scale = (target_peak / peak) if peak > 1e-6 else 1.0
    pcm = array.array("h")
    for x in buf:
        s = math.tanh(x * scale * 1.15) / math.tanh(1.15)
        s = max(-0.98, min(0.98, s))
        pcm.append(int(s * 32767))

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


def generate_piano_reverie(out_path: str) -> None:
    """20s seamless felt-piano arpeggio & warm bass progression in F major (I - vi - IV - V)."""
    duration = 20.0
    buf = [0.0] * int(duration * SAMPLE_RATE)

    felt_piano = [(1.0, 1.0), (2.0, 0.26), (3.0, 0.08), (4.0, 0.02)]
    warm_pad = [(1.0, 1.0), (1.002, 0.55), (2.0, 0.12)]

    # 4 bars x 5.0s = 20.0s
    chords = [
        ("F2", ["F3", "A3", "C4", "E4", "A4", "G4", "E4", "C4"]),  # Fmaj7
        ("D2", ["D3", "A3", "C4", "F4", "A4", "F4", "E4", "C4"]),  # Dm9
        ("Bb1", ["Bb2", "F3", "A3", "D4", "F4", "D4", "C4", "A3"]),  # Bbmaj7
        ("C2", ["C3", "G3", "C4", "D4", "E4", "G4", "E4", "D4"]),  # C6/9
    ]

    for bar_idx, (bass, arp) in enumerate(chords):
        bar_start = bar_idx * 5.0
        # Soft sustained bass + pad
        add_note_circular(buf, bar_start, 4.4, note_hz(bass), 0.22, 0.12, 1.2, felt_piano, decay_rate=0.25)
        add_note_circular(buf, bar_start, 4.2, note_hz(arp[0]), 0.10, 0.8, 1.4, warm_pad)
        add_note_circular(buf, bar_start, 4.2, note_hz(arp[2]), 0.08, 0.9, 1.4, warm_pad)

        # Flowing eighth-note felt-piano arpeggio
        step = 5.0 / len(arp)
        for i, n in enumerate(arp):
            vel = 0.18 if i in (0, 4) else 0.13
            add_note_circular(
                buf,
                bar_start + i * step,
                1.4,
                note_hz(n),
                vel,
                0.025,
                1.1,
                felt_piano,
                decay_rate=0.65,
            )

    buf = apply_circular_reverb(buf, wet=0.34)
    save_wav(out_path, buf)


def generate_golden_strings(out_path: str) -> None:
    """24s lush chamber string swells in G major (I - V - vi - IV)."""
    duration = 24.0
    buf = [0.0] * int(duration * SAMPLE_RATE)

    # Detuned chorus string ensemble
    strings_harm = [
        (1.0, 0.85),
        (1.003, 0.55),
        (0.997, 0.55),
        (2.0, 0.24),
        (2.004, 0.14),
        (3.0, 0.07),
    ]

    # 4 bars x 6.0s = 24.0s
    chords = [
        (["G2", "D3", "G3", "B3", "D4"], "F#4"),  # Gmaj7
        (["D2", "A2", "D3", "F#3", "A3"], "E4"),  # Dadd9
        (["E2", "B2", "E3", "G3", "B3"], "D4"),   # Em7
        (["C2", "G2", "C3", "E3", "G3"], "B3"),   # Cmaj7
    ]

    for bar_idx, (voicing, melody) in enumerate(chords):
        bar_start = bar_idx * 6.0
        for v_idx, n in enumerate(voicing):
            amp = 0.16 if v_idx == 0 else 0.11
            add_note_circular(
                buf,
                bar_start,
                4.6,
                note_hz(n),
                amp,
                1.5,
                2.2,
                strings_harm,
                vibrato_hz=4.4,
                vibrato_depth=0.0022,
            )
        # Gentle high cello/violin counter-melody swell
        add_note_circular(
            buf,
            bar_start + 1.4,
            3.6,
            note_hz(melody),
            0.12,
            1.1,
            1.8,
            strings_harm,
            vibrato_hz=4.8,
            vibrato_depth=0.003,
        )

    buf = apply_circular_reverb(buf, wet=0.38)
    save_wav(out_path, buf)


def generate_acoustic_waltz(out_path: str) -> None:
    """24s gentle 3/4 acoustic nylon-string waltz in C major."""
    duration = 24.0
    buf = [0.0] * int(duration * SAMPLE_RATE)

    nylon = [(1.0, 1.0), (2.0, 0.34), (3.0, 0.14), (4.0, 0.04)]
    warm_bass = [(1.0, 1.0), (2.0, 0.20)]

    # 8 waltz bars x 3.0s (1.0s per beat) = 24.0s
    bars = [
        ("C3", "G3", "E4", "C4", "G4"),
        ("C3", "G3", "E4", "D4", "E4"),
        ("A2", "E3", "C4", "A3", "E4"),
        ("A2", "E3", "C4", "B3", "C4"),
        ("F2", "C3", "A3", "F3", "C4"),
        ("F2", "C3", "A3", "G3", "A3"),
        ("G2", "D3", "B3", "G3", "D4"),
        ("G2", "D3", "B3", "A3", "B3"),
    ]

    for bar_idx, (b1, p1, p2, p3, top) in enumerate(bars):
        t0 = bar_idx * 3.0
        # Beat 1: warm thumb bass
        add_note_circular(buf, t0, 2.2, note_hz(b1), 0.24, 0.015, 0.8, warm_bass, decay_rate=0.75)
        # Gentle arpeggiated beats 1.5, 2, 2.5, 3
        add_note_circular(buf, t0 + 0.5, 1.2, note_hz(p1), 0.13, 0.012, 0.6, nylon, decay_rate=1.1)
        add_note_circular(buf, t0 + 1.0, 1.4, note_hz(p2), 0.16, 0.012, 0.7, nylon, decay_rate=1.0)
        add_note_circular(buf, t0 + 1.5, 1.2, note_hz(p3), 0.12, 0.012, 0.6, nylon, decay_rate=1.1)
        add_note_circular(buf, t0 + 2.0, 1.5, note_hz(top), 0.15, 0.012, 0.8, nylon, decay_rate=0.95)
        add_note_circular(buf, t0 + 2.5, 1.1, note_hz(p1), 0.11, 0.012, 0.6, nylon, decay_rate=1.1)

    buf = apply_circular_reverb(buf, wet=0.26)
    save_wav(out_path, buf)


def generate_starlight_harp(out_path: str) -> None:
    """20s dreamy celestial harp & soft pad in D major."""
    duration = 20.0
    buf = [0.0] * int(duration * SAMPLE_RATE)

    harp = [(1.0, 1.0), (2.0, 0.28), (3.0, 0.09)]
    pad = [(1.0, 1.0), (1.0025, 0.6), (0.9975, 0.6), (2.0, 0.10)]

    # 4 bars x 5.0s = 20.0s
    bars = [
        ("D3", "A3", ["D4", "F#4", "A4", "C#5", "E5", "A4", "F#4", "E4", "D4", "A3"]),  # Dmaj9
        ("B2", "F#3", ["B3", "D4", "F#4", "A4", "D5", "A4", "F#4", "D4", "B3", "F#3"]),  # Bm7
        ("G2", "D3", ["G3", "B3", "D4", "F#4", "B4", "F#4", "D4", "B3", "G3", "D3"]),   # Gmaj7
        ("A2", "E3", ["A3", "C#4", "E4", "G4", "B4", "G4", "E4", "C#4", "A3", "E3"]),   # A9
    ]

    for bar_idx, (root, fifth, gliss) in enumerate(bars):
        t0 = bar_idx * 5.0
        add_note_circular(buf, t0, 4.2, note_hz(root), 0.14, 1.0, 1.6, pad)
        add_note_circular(buf, t0, 4.2, note_hz(fifth), 0.10, 1.1, 1.6, pad)

        step = 5.0 / len(gliss)
        for i, n in enumerate(gliss):
            vel = 0.16 if i in (0, 4) else 0.12
            add_note_circular(
                buf,
                t0 + i * step,
                1.6,
                note_hz(n),
                vel,
                0.014,
                1.2,
                harp,
                decay_rate=0.75,
            )

    buf = apply_circular_reverb(buf, wet=0.40)
    save_wav(out_path, buf)


def main() -> None:
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    audio_dir = os.path.join(repo_root, "client", "public", "audio")
    os.makedirs(audio_dir, exist_ok=True)

    tracks = [
        ("piano-reverie.wav", generate_piano_reverie),
        ("golden-strings.wav", generate_golden_strings),
        ("acoustic-waltz.wav", generate_acoustic_waltz),
        ("starlight-harp.wav", generate_starlight_harp),
    ]

    for filename, fn in tracks:
        out_path = os.path.join(audio_dir, filename)
        fn(out_path)
        size_kb = os.path.getsize(out_path) / 1024.0
        print(f"Generated {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
