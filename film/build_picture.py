"""Turn recorded screencast frames into a 30 fps picture track aligned to the scene marks."""
import json, os, subprocess
d = json.load(open('timeline.json')); t0 = d['t0']; end = d['marks'][-1]['t']
fr = sorted(({'file': f['file'], 'ts': os.stat(f['file']).st_mtime_ns / 1e9} for f in d['frames']), key=lambda f: f['file'])
pre = [f for f in fr if f['ts'] <= t0]
seq = ([pre[-1]] if pre else []) + [f for f in fr if t0 < f['ts'] < end]
lines = []
for i, f in enumerate(seq):
    a = max(f['ts'], t0); b = seq[i + 1]['ts'] if i + 1 < len(seq) else end
    lines.append(f"file '{f['file']}'\nduration {max(b - a, 0.0005):.4f}")
lines.append(f"file '{seq[-1]['file']}'")
open('frames.txt', 'w').write('\n'.join(lines) + '\n')
json.dump({m['id']: round(m['t'] - t0, 3) for m in d['marks']}, open('marks.json', 'w'))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'frames.txt', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-r', '30', 'picture.mp4'], check=True)
