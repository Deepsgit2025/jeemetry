import asyncio
import json
import math
import os
import struct
import subprocess
import wave
import edge_tts

VOICE = "hi-IN-MadhurNeural"

SCENES = [
    {
        "id": "vo_1",
        "start_sec": 0.2,
        "target_sec": 4.2,
        "rate": "+18%",
        "tts": "रात के दो बजे... room की light अभी भी on है।",
    },
    {
        "id": "vo_2",
        "start_sec": 4.4,
        "target_sec": 7.0,
        "rate": "+14%",
        "tts": "आपका बच्चा मेहनत कर रहा है। पर क्या उसे पता है, next क्या पढ़ना है?",
    },
    {
        "id": "vo_3",
        "start_sec": 11.3,
        "target_sec": 6.8,
        "rate": "+22%",
        "tts": "Books बहुत हैं, questions हज़ारों। कमी मेहनत की नहीं, direction की है।",
    },
    {
        "id": "vo_4",
        "start_sec": 18.2,
        "target_sec": 8.0,
        "rate": "-2%",
        "tts": "Jeemetry में previous year questions, chapter-wise। साथ में short notes।",
    },
    {
        "id": "vo_5",
        "start_sec": 26.3,
        "target_sec": 6.5,
        "rate": "-4%",
        "tts": "जिस subject का चाहे, अपना test खुद बनाए।",
    },
    {
        "id": "vo_6",
        "start_sec": 32.8,
        "target_sec": 7.0,
        "rate": "-2%",
        "tts": "कितनी preparation हुई, और कहाँ gap है, सब clear।",
    },
    {
        "id": "vo_7",
        "start_sec": 39.8,
        "target_sec": 6.0,
        "rate": "-4%",
        "tts": "तो इस साल, करो एक नई शुरुआत।",
    },
    {
        "id": "vo_8",
        "start_sec": 45.8,
        "target_sec": 4.5,
        "rate": "+6%",
        "tts": "Jeemetry। 1 January से।",
    },
]


def find_ffmpeg():
    base = os.path.join(os.path.dirname(__file__), "..", "node_modules", "@remotion")
    for root, _, files in os.walk(base):
        if "ffmpeg.exe" in files:
            return os.path.join(root, "ffmpeg.exe")
    return "ffmpeg"


def get_duration_sec(ffmpeg_path: str, file_path: str) -> float:
    proc = subprocess.run(
        [ffmpeg_path, "-i", file_path],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    for line in proc.stderr.splitlines():
        if "Duration:" in line:
            part = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = part.split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    return 0.0


async def generate_voices(out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    for sc in SCENES:
        out_path = os.path.join(out_dir, f"{sc['id']}.mp3")
        comm = edge_tts.Communicate(sc["tts"], VOICE, rate=sc["rate"])
        await comm.save(out_path)


def synth_soft_piano_and_sfx(out_dir: str, voice_windows: list[tuple[float, float]]):
    """Synthesizes a warm 50s soft-piano + subtle SFX WAV track at 44100Hz.
    - Music builds gently from 0s to 46s, resolves softly 46-50s.
    - Ducked low during voiceover windows.
    - Complete beat silence at 17.0s - 18.0s.
    """
    sr = 44100
    total_sec = 50.0
    n_samples = int(sr * total_sec)
    buf = [0.0] * n_samples

    # Warm Cmaj9 / Am7 / Fmaj7 / G6 progression (Hz)
    chords = [
        (0.0, [261.63, 329.63, 392.00, 493.88]),   # Cmaj7
        (4.0, [220.00, 261.63, 329.63, 392.00]),   # Am7
        (8.0, [174.61, 261.63, 329.63, 440.00]),   # Fmaj7
        (12.0, [196.00, 293.66, 329.63, 392.00]),  # G6
        (18.0, [261.63, 329.63, 392.00, 587.33]),  # Cmaj9
        (22.0, [220.00, 329.63, 392.00, 493.88]),  # Am9
        (26.0, [174.61, 261.63, 349.23, 440.00]),  # Fmaj7
        (30.0, [196.00, 293.66, 392.00, 493.88]),  # G6
        (33.0, [261.63, 329.63, 392.00, 587.33]),  # Cmaj9
        (37.0, [174.61, 261.63, 329.63, 440.00]),  # Fmaj7
        (40.0, [261.63, 329.63, 392.00, 523.25]),  # C major warm lift
        (46.0, [261.63, 329.63, 392.00]),          # Final warm C chord
    ]

    def add_piano_note(t_start: float, freq: float, dur: float, amp: float):
        start_i = int(t_start * sr)
        end_i = min(n_samples, int((t_start + dur) * sr))
        for i in range(start_i, end_i):
            t = (i - start_i) / sr
            # Soft felt-piano envelope: gentle 25ms attack, exponential warm decay
            env = min(1.0, t / 0.025) * math.exp(-t * 1.45)
            sig = (
                0.70 * math.sin(2 * math.pi * freq * t)
                + 0.22 * math.sin(2 * math.pi * freq * 2.0 * t) * math.exp(-t * 2.5)
                + 0.08 * math.sin(2 * math.pi * freq * 3.0 * t) * math.exp(-t * 4.0)
            )
            buf[i] += sig * env * amp

    for idx, (c_start, notes) in enumerate(chords):
        build_gain = 0.055 + 0.045 * min(1.0, c_start / 40.0)
        # Gentle arpeggiated felt piano notes
        for n_i, freq in enumerate(notes):
            note_t = c_start + n_i * 0.45
            if 16.9 <= note_t <= 18.0:
                continue
            add_piano_note(note_t, freq, 3.8, build_gain)

    # Subtle clock ticks in Scene 1 (0.5s, 1.5s, 2.5s, 3.5s)
    for t_tick in [0.5, 1.5, 2.5, 3.5]:
        s_i = int(t_tick * sr)
        for i in range(s_i, min(n_samples, s_i + int(0.03 * sr))):
            t = (i - s_i) / sr
            buf[i] += math.sin(2 * math.pi * 1200 * t) * math.exp(-t * 140) * 0.045

    # Subtle paper rustle / book drop thuds in Scene 3 (11.2s .. 15.5s)
    for b_i in range(7):
        t_drop = 11.2 + b_i * 0.6
        s_i = int(t_drop * sr)
        for i in range(s_i, min(n_samples, s_i + int(0.08 * sr))):
            t = (i - s_i) / sr
            buf[i] += math.sin(2 * math.pi * 110 * t) * math.exp(-t * 45) * 0.05

    # Subtle whoosh into Scene 4 (18.0s) & soft UI ticks in Scene 5/6
    for t_ui in [26.8, 27.6, 28.4, 34.2, 35.0, 35.8, 36.6]:
        s_i = int(t_ui * sr)
        for i in range(s_i, min(n_samples, s_i + int(0.025 * sr))):
            t = (i - s_i) / sr
            buf[i] += math.sin(2 * math.pi * 880 * t) * math.exp(-t * 160) * 0.03

    # Apply ducking during voiceover + strict 17.0s - 18.0s beat silence
    for i in range(n_samples):
        t = i / sr
        if 17.0 <= t < 18.0:
            buf[i] = 0.0
            continue
        # Smooth fade out around 16.9-17.0 and fade in 18.0-18.1
        if 16.85 <= t < 17.0:
            buf[i] *= (17.0 - t) / 0.15
        elif 18.0 <= t < 18.15:
            buf[i] *= (t - 18.0) / 0.15

        # Duck music by 55% during voiceover
        in_vo = any(vs <= t <= ve for vs, ve in voice_windows)
        if in_vo:
            buf[i] *= 0.45

        # Fade out at 49.0-50.0s
        if t > 49.0:
            buf[i] *= max(0.0, (50.0 - t) / 1.0)

    wav_path = os.path.join(out_dir, "bgm_piano.wav")
    with wave.open(wav_path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        pcm = bytearray()
        for sample in buf:
            clamped = max(-0.95, min(0.95, sample))
            pcm.extend(struct.pack("<h", int(clamped * 32767)))
        wf.writeframes(bytes(pcm))


async def main():
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "audio"))
    await generate_voices(out_dir)

    ffmpeg_path = find_ffmpeg()
    timings = []
    voice_windows = []
    for sc in SCENES:
        mp3_path = os.path.join(out_dir, f"{sc['id']}.mp3")
        dur = get_duration_sec(ffmpeg_path, mp3_path)
        timings.append({
            "id": sc["id"],
            "start_sec": sc["start_sec"],
            "audio_dur_sec": round(dur, 3),
            "target_sec": sc["target_sec"],
        })
        voice_windows.append((sc["start_sec"], sc["start_sec"] + dur))

    synth_soft_piano_and_sfx(out_dir, voice_windows)

    with open(os.path.join(out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(timings, f, indent=2)

    print(json.dumps(timings, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
