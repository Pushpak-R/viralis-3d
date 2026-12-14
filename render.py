"""Renders the Staircase composition, adds a self-made music bed (no licence), and keeps
2 fps frames so every render is looked at before it goes anywhere."""
import random
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
OUT.mkdir(parents=True, exist_ok=True)


def music_bed(seconds: float, out: Path, seed: int, sr: int = 44_100) -> Path:
    rng = random.Random(seed)
    root = 220 * 2 ** (rng.choice([0, 2, 3, 5, 7]) / 12)
    scale = [0, 2, 4, 7, 9, 12, 14]
    beat = 60 / 96 / 2
    n = int((seconds + 1) * sr)
    mix = np.zeros(n, dtype=np.float32)
    pattern = [rng.choice(scale) for _ in range(8)]
    t = np.arange(int(sr * beat * 3)) / sr
    for k in range(int(seconds / beat) + 1):
        f = root * 2 ** (pattern[k % 8] / 12)
        note = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 7)
        if k % 4 == 0:
            note += 0.6 * np.sin(2 * np.pi * root / 2 * t) * np.exp(-t * 3)
        i = int(k * beat * sr)
        mix[i : i + len(note)] += note[: max(0, n - i)].astype(np.float32)
    mix /= max(1e-6, float(np.abs(mix).max()))
    sf.write(str(out), mix * 0.8, sr)
    return out


def run(*cmd: str) -> str:
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stdout


silent = OUT / "silent.mp4"
subprocess.run(["npx", "remotion", "render", "src/index.ts", "Staircase", str(silent),
                "--crf=18", "--concurrency=2"], check=True)
secs = float(run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(silent)))
music = music_bed(secs, OUT / "music.wav", seed=11)
final = OUT / "staircase3d.mp4"
run("ffmpeg", "-v", "error", "-y", "-i", str(silent), "-i", str(music), "-map", "0:v", "-map", "1:a",
    "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", str(final))
silent.unlink()
(OUT / "music.wav").unlink()
run("ffmpeg", "-v", "error", "-y", "-i", str(final), "-vf", "fps=2", str(OUT / "f%03d.jpg"))
print("rendered", final, secs, "s")
