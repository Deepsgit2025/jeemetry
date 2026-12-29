import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from generate_audio import find_ffmpeg, get_duration_sec, synth_soft_piano_and_sfx

AUDIO_PLAN = [
    {"id": "vo_1", "start_sec": 0.15, "atempo": 1.24},
    {"id": "vo_2", "start_sec": 4.45, "atempo": 1.20},
    {"id": "vo_3", "start_sec": 11.35, "atempo": 1.40},
    {"id": "vo_4", "start_sec": 18.20, "atempo": 1.00},
    {"id": "vo_5", "start_sec": 26.25, "atempo": 1.00},
    {"id": "vo_6", "start_sec": 33.25, "atempo": 1.00},
    {"id": "vo_7", "start_sec": 40.25, "atempo": 1.00},
    {"id": "vo_8", "start_sec": 46.15, "atempo": 1.08},
]


def main():
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "audio"))
    ffmpeg_path = find_ffmpeg()

    timings = []
    voice_windows = []

    for item in AUDIO_PLAN:
        src = os.path.join(out_dir, f"{item['id']}.mp3")
        dst = os.path.join(out_dir, f"{item['id']}_sync.mp3")
        if item["atempo"] != 1.0:
            subprocess.run(
                [
                    ffmpeg_path,
                    "-y",
                    "-i",
                    src,
                    "-filter:a",
                    f"atempo={item['atempo']}",
                    dst,
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            subprocess.run(
                [ffmpeg_path, "-y", "-i", src, "-c", "copy", dst],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        dur = get_duration_sec(ffmpeg_path, dst)
        timings.append({
            "id": item["id"],
            "file": f"{item['id']}_sync.mp3",
            "start_sec": item["start_sec"],
            "end_sec": round(item["start_sec"] + dur, 3),
            "dur_sec": round(dur, 3),
        })
        voice_windows.append((item["start_sec"], item["start_sec"] + dur))

    synth_soft_piano_and_sfx(out_dir, voice_windows)

    with open(os.path.join(out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(timings, f, indent=2)

    print(json.dumps(timings, indent=2))


if __name__ == "__main__":
    main()
