"""音效第 2 步的轉檔（照第 1 步的做法）：裁頭尾靜音、太長的截短並淡出、響度統一、單聲道 96 kbps MP3。

  python3 -I tools/freesound-convert.py <raw 資料夾> <plan.json> <輸出資料夾>

plan.json：{ "voice-cat": [412017, 362652], ... }，依順序輸出 voice-cat-0.mp3、voice-cat-1.mp3……
raw 資料夾要有 freesound.mjs fetch 下載的 <id>.mp3 與 meta.json；輸出資料夾會寫 License.txt。
響度：有聲部分（高於峰值 -30 dB 的 20 ms 區塊）RMS 拉到約 -16 dBFS，峰值不超過 -1 dBFS。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44100
# 各類最長幾秒（超過的截短、最後 0.15 秒淡出）
MAX_SEC = {'engine': 4.5, 'siren': 5.0, 'clap': 3.0, 'cheer': 2.6, 'snore': 3.5, 'yawn': 2.6, 'voice-cow': 2.4, 'voice-rooster': 2.4,
           'voice-elephant': 2.2, 'voice-owl': 2.0, 'laugh': 2.4, 'cry': 2.2}
DEFAULT_MAX = 2.0
# 個別的增益（dB）：有些聲音本來就該比較小聲
GAIN_DB = {'sigh': -3, 'yawn': -3, 'snore': -4, 'hmm': -2, 'voice-bee': -3, 'voice-snake': -3}


def load(path):
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).copy()


def blocks_db(x, n=int(RATE * 0.02)):
    m = len(x) // n
    r = np.sqrt(np.mean(x[: m * n].reshape(m, n) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(r), n


def process(x, kind):
    db, n = blocks_db(x)
    top = db.max()
    on = np.where(db > top - 35)[0]
    a, b = max(0, on[0] * n - int(0.01 * RATE)), min(len(x), (on[-1] + 1) * n + int(0.08 * RATE))
    y = x[a:b]
    mx = int(MAX_SEC.get(kind, DEFAULT_MAX) * RATE)
    if len(y) > mx:
        y = y[:mx].copy()
        f = int(0.15 * RATE)
        y[-f:] *= np.linspace(1, 0, f)
    # 開頭 5 ms 淡入，避免爆音
    f = int(0.005 * RATE)
    y[:f] *= np.linspace(0, 1, f)
    db, n = blocks_db(y)
    act = y[: len(db) * n].reshape(len(db), n)[db > db.max() - 30]
    rms = np.sqrt(np.mean(act ** 2))
    g = 10 ** ((-16 + GAIN_DB.get(kind, 0)) / 20) / max(rms, 1e-9)
    g = min(g, 10 ** (-1 / 20) / max(np.abs(y).max(), 1e-9))
    return (y * g).astype(np.float32)


def save(y, path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', str(path)],
                   input=y.tobytes(), check=True)


def main(raw, plan_file, out):
    raw, out = Path(raw), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    meta = {s['id']: s for v in json.loads((raw / 'meta.json').read_text()).values() for s in v}
    plan = json.loads(Path(plan_file).read_text())
    lines = []
    for kind, ids in plan.items():
        for i, sid in enumerate(ids):
            y = process(load(raw / f'{sid}.mp3'), kind)
            save(y, out / f'{kind}-{i}.mp3')
            s = meta[sid]
            lines.append(f'{kind}-{i}.mp3'.ljust(22) + f'#{s["id"]}「{s["name"]}」 by {s["username"]}  {s["url"]}')
            print(f'{kind}-{i}  {len(y) / RATE:.2f}s  #{sid}')
    head = ['錄音音效（第三批）：全部來自 Freesound.org，授權都是 CC0 1.0（公眾領域，可商用、不需標示）。',
            'https://creativecommons.org/publicdomain/zero/1.0/',
            '用 Freesound 官方 API 搜尋（filter license:"Creative Commons 0"，依下載次數排序），下載前再用 /apiv2/sounds/<id>/ 確認授權，',
            '下載的是 preview-hq-mp3（tools/freesound.mjs；轉檔 tools/freesound-convert.py）。',
            '轉成單聲道 96 kbps MP3，裁掉頭尾靜音，太長的截短並淡出，有聲部分的響度統一到約 -16 dBFS RMS（峰值不超過 -1 dBFS）。',
            '', '檔名                  Freesound 編號「名稱」 by 作者  網址']
    (out / 'License.txt').write_text('\n'.join(head + lines) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main(*sys.argv[1:4])
