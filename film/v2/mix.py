"""Picture assembly + original 124 BPM score + SFX + narration mix for the SwitchSignal launch film."""
import json, subprocess
R = json.load(open('remap.json')); OLD, NEW = R['old'], R['new']
def M(t):
    i = 0
    while i < len(OLD) - 2 and t >= OLD[i + 1]: i += 1
    return NEW[i] + (t - OLD[i]) * (NEW[i + 1] - NEW[i]) / (OLD[i + 1] - OLD[i])
END = round(NEW[-1], 3)
SR = 48000
run = lambda *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)

# ---- picture
d = json.load(open('timeline.json')); t0 = d['t0']; fr = d['frames']
pre = [f for f in fr if f['ts'] <= t0 + 0.02]
seq = ([pre[-1]] if pre else []) + [f for f in fr if t0 + 0.02 < f['ts'] < t0 + END]
lines = []
for i, f in enumerate(seq):
    a = max(f['ts'], t0); b = seq[i + 1]['ts'] if i + 1 < len(seq) else t0 + END
    lines.append(f"file '{f['file']}'\nduration {max(b - a, 0.0005):.4f}")
lines.append(f"file '{seq[-1]['file']}'")
open('frames.txt', 'w').write('\n'.join(lines) + '\n')
run('-f', 'concat', '-safe', '0', '-i', 'frames.txt', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-r', '30', 'picture.mp4')

# ---- score: 124 BPM, C – G – Am – F
B = 60 / 124; BAR = 4 * B
m = f"mod(floor(t/{BAR}),4)"
root = f"if(eq({m},0),65.41,if(eq({m},1),49.0,if(eq({m},2),55.0,43.65)))"
c1 = f"if(eq({m},0),261.63,if(eq({m},1),246.94,if(eq({m},2),220.0,220.0)))"
c2 = f"if(eq({m},0),329.63,if(eq({m},1),293.66,if(eq({m},2),261.63,261.63)))"
c3 = f"if(eq({m},0),392.0,if(eq({m},1),392.0,if(eq({m},2),329.63,349.23)))"
tb = f"mod(t,{B})"
kick = f"sin(2*PI*(48+110*exp(-32*{tb}))*{tb})*exp(-6.5*{tb})"
bass_env = f"exp(-5*mod(t,{B/2}))"
bass = f"(sin(2*PI*{root}*2*t)+0.45*sin(2*PI*{root}*4*t)+0.2*sin(2*PI*{root}*6*t))*{bass_env}"
step = f"floor(mod(t,{B})/({B}/2))"   # 8th position
arp_n = f"mod(floor(t/({B}/2)),4)"
arp_f = f"if(eq({arp_n},0),{c1}*2,if(eq({arp_n},1),{c2}*2,if(eq({arp_n},2),{c3}*2,{c2}*2)))"
arp = f"(sin(2*PI*{arp_f}*t)+0.3*sin(2*PI*{arp_f}*2*t))*exp(-9*mod(t,{B/2}))"
pad = f"(sin(2*PI*{c1}*t)+sin(2*PI*{c2}*t)+sin(2*PI*{c3}*t)+0.5*sin(2*PI*{c1}*1.005*t))*(0.6+0.4*sin(2*PI*t/{BAR}))"
# arrangement gains
intro = f"lt(t,{M(4.2):.3f})"; full = f"gte(t,{M(4.2):.3f})*lt(t,{M(75.2):.3f})"; dip = f"(1-0.55*between(t,{M(42.6):.3f},{M(45.0):.3f}))"
mus = (f"{full}*{dip}*0.55*{kick} + (0.35*{intro}+{full}*0.5)*0.22*{bass} + 0.07*{arp} + 0.035*{pad}*(1-0.6*{intro})"
       f" + gte(t,{M(75.2):.3f})*0.06*(sin(2*PI*130.81*t)+sin(2*PI*261.63*t)+sin(2*PI*329.63*t)+sin(2*PI*392*t))*exp(-0.9*(t-{M(75.2):.3f}))")
run('-f', 'lavfi', '-i', f"aevalsrc='{mus}':s={SR}:d={END}", '-af', 'highpass=f=30,lowpass=f=9000,acompressor=threshold=0.4:ratio=3:attack=5:release=80', 'drums_synth.wav')
# hats + claps from filtered noise
hat = f"(random(0)*2-1)*exp(-70*mod(t-{B/2},{B}))*gte(t,{M(4.2):.3f})*lt(t,{M(75.2):.3f})"
clap = f"(random(1)*2-1)*exp(-22*mod(t-{B},{2*B}))*gte(t,{M(9.2):.3f})*lt(t,{M(75.2):.3f})*(1-0.7*between(t,{M(42.6):.3f},{M(45):.3f}))"
run('-f', 'lavfi', '-i', f"aevalsrc='0.10*{hat}':s={SR}:d={END}", '-af', 'highpass=f=7000', 'hats.wav')
run('-f', 'lavfi', '-i', f"aevalsrc='0.16*{clap}':s={SR}:d={END}", '-af', 'bandpass=f=1800:w=1400', 'claps.wav')
run('-i', 'drums_synth.wav', '-i', 'hats.wav', '-i', 'claps.wav', '-filter_complex', '[0][1][2]amix=inputs=3:normalize=0,loudnorm=I=-20:TP=-3[o]', '-map', '[o]', 'score.wav')

# ---- sfx
whoosh = "0.16*(random(0)*2-1)*sin(PI*min(t/0.35,1))*exp(-3*t)"
pop = "0.22*sin(2*PI*(600+900*exp(-25*t))*t)*exp(-16*t)"
ok = "0.16*sin(2*PI*1046.5*t)*exp(-11*t)+0.14*sin(2*PI*1568*t)*exp(-10*(t-0.08))*gt(t,0.08)"
low = "0.18*sin(2*PI*220*t)*exp(-7*t)"
chime = "0.16*(sin(2*PI*523.25*t)+0.8*sin(2*PI*659.25*t)+0.6*sin(2*PI*783.99*t)+0.4*sin(2*PI*1046.5*t))*exp(-1.4*t)"
FX = [(1.0, whoosh), (1.6, pop), (2.3, ok), (4.2, whoosh), (6.0, whoosh), (9.2, whoosh), (11.35, whoosh), (12.95, pop), (14.6, whoosh), (15.6, ok),
      (17.05, whoosh), (19.3, pop), (19.7, pop), (20.1, pop), (21.7, whoosh), (24.05, whoosh), (26.3, pop), (29.0, whoosh), (31.4, ok), (33.4, pop),
      (36.55, whoosh), (37.4, ok), (39.2, whoosh), (39.5, ok), (42.8, low), (47.6, whoosh), (49.6, whoosh), (51.6, whoosh), (55.05, whoosh),
      (58.7, whoosh), (61.2, whoosh), (63.2, whoosh), (65.2, whoosh), (67.0, pop), (68.55, whoosh), (69.0, ok), (72.55, pop), (72.95, pop), (73.35, pop), (75.2, chime)]
inputs, filt = [], []
FX = [(M(t), e) for t, e in FX]
for i, (t, e) in enumerate(FX):
    inputs += ['-f', 'lavfi', '-i', f"aevalsrc='{e}':s={SR}:d=2"]
    filt.append(f'[{i}]adelay={int(t * 1000)}|{int(t * 1000)}[f{i}]')
filt.append(''.join(f'[f{i}]' for i in range(len(FX))) + f'amix=inputs={len(FX)}:normalize=0,highpass=f=80,apad,atrim=0:{END}[o]')
run(*inputs, '-filter_complex', ';'.join(filt), '-map', '[o]', 'sfx.wav')

# ---- narration
VO = json.load(open('vo_starts.json'))
inputs, filt = [], []
for i, (k, st) in enumerate(VO.items()):
    inputs += ['-i', f'vo/{k}.wav']
    filt.append(f'[{i}]aresample={SR},aformat=channel_layouts=mono,adelay={int(st * 1000)}[v{i}]')
filt.append(''.join(f'[v{i}]' for i in range(len(VO))) + f'amix=inputs={len(VO)}:normalize=0,apad,atrim=0:{END},loudnorm=I=-15:TP=-2[o]')
run(*inputs, '-filter_complex', ';'.join(filt), '-map', '[o]', '-ar', str(SR), 'narration.wav')

# ---- final: duck score under voice, mix, export
run('-i', 'picture.mp4', '-i', 'narration.wav', '-i', 'score.wav', '-i', 'sfx.wav', '-filter_complex',
    '[1]asplit=2[vo][sc];[2][sc]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=250[duck];'
    '[vo][duck][3]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.89:level=false[a]',
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), '-t', str(END), '-movflags', '+faststart', 'tmp.mp4')
import os; os.replace('tmp.mp4', 'SwitchSignal-launch-film-final.mp4')
print('done')
