"""Post-production: narration placement, original score, sound effects, captions, lockup, final mix.
Usage: python3 post.py   (expects picture.mp4, marks.json, vo/sNN.wav from film.mjs)"""
import json, math, subprocess, textwrap

M = json.load(open('marks.json'))
END = M['end']
SR = 48000
VO_TEXT = {
    's01': "Another cold email. Another request for fifteen minutes. But nothing that shows why you should care.",
    's02': "What if we did the work… before asking for the meeting?",
    's03': "Meet SwitchSignal. Built with Olostep, to turn real web data into real reasons to start a conversation.",
    's04': "First, it finds companies that might need Olostep, or problems people are having with competing products.",
    's05': "Take Rezora. They build AI receptionists. To answer customer questions, those receptionists need reliable information about each business.",
    's06': "Using Olostep, SwitchSignal explored a public real estate website, and selected the pages containing useful business information.",
    's07': "It turned five pages into forty-nine verified knowledge sections, checking the information against its original source.",
    's08': "Five questions answered, with sources. But the sixth? The website never mentions the commission rate. So the agent… refuses to guess.",
    's09': "The same approach supports job listings for recruitment companies, product pricing for e-commerce businesses, and knowledge for AI assistants.",
    's10': "Only then does SwitchSignal write the pitch. A personalized email, LinkedIn message, and follow-ups, built around the work it has already done.",
    's11': "You review the evidence. You decide what gets sent.",
    's12': "Don't ask for fifteen minutes to prove your value. Prove your value… before asking for fifteen minutes.",
}
OFFSET = {'s02': 1.1, 's03': 0.6, 's12': 0.4}
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
vo = []
for k in VO_TEXT:
    st = M[k] + OFFSET.get(k, 0.35)
    vo.append((k, st, dur(f'vo/{k}.wav')))

# ---------- narration track ----------
inputs, filt = [], []
for i, (k, st, d) in enumerate(vo):
    inputs += ['-i', f'vo/{k}.wav']
    filt.append(f'[{i}]aresample={SR},aformat=channel_layouts=mono,adelay={int(st*1000)}[v{i}]')
filt.append(''.join(f'[v{i}]' for i in range(len(vo))) + f'amix=inputs={len(vo)}:normalize=0,apad,atrim=0:{END:.3f},loudnorm=I=-16:TP=-2:LRA=7[out]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(filt), '-map', '[out]', '-ar', str(SR), 'narration.wav'], check=True)

# ---------- original score ----------
s = M
def env(a, b, fi=0.8, fo=0.8):  # trapezoid gain between a and b
    return f"(clip((t-{a})/{fi},0,1)*clip(({b}-t)/{fo},0,1))"
Am = "(sin(2*PI*110*t)+0.6*sin(2*PI*164.81*t)+0.5*sin(2*PI*220*t)+0.35*sin(2*PI*261.63*t))"
Cmaj = "(sin(2*PI*130.81*t)+0.6*sin(2*PI*196*t)+0.5*sin(2*PI*261.63*t)+0.4*sin(2*PI*329.63*t)+0.25*sin(2*PI*392*t))"
Fmaj = "(sin(2*PI*87.31*t)+0.6*sin(2*PI*174.61*t)+0.5*sin(2*PI*261.63*t)+0.4*sin(2*PI*349.23*t))"
pulse = "(sin(2*PI*55*t)*exp(-9*mod(t,0.5)))"
tick = "(sin(2*PI*880*t)*exp(-40*mod(t,0.5))*0.15)"
swell = "(0.8+0.2*sin(2*PI*0.15*t))"
parts = [
    f"0.10*{Am}*{swell}*{env(0, s['s02']+0.3, 1.5, 0.4)}",
    f"0.30*{pulse}*{env(0.5, s['s02']+0.2, 1.0, 0.3)}",
    f"0.10*{Cmaj}*{swell}*{env(s['s03']-0.4, s['s04']+0.5, 2.0, 1.0)}",
    # research & build: purposeful momentum
    f"0.085*{Cmaj}*{swell}*{env(s['s04'], s['s06'], 1.0, 1.0)}",
    f"0.085*{Fmaj}*{swell}*{env(s['s06']-0.5, s['s07']+0.5, 1.0, 1.0)}",
    f"0.085*{Cmaj}*{swell}*{env(s['s07'], s['s08']+4.5, 1.0, 1.5)}",
    f"0.22*{pulse}*{env(s['s04']+0.5, s['s08']+3.5, 1.5, 1.5)}",
    f"0.5*{tick}*{env(s['s06']+0.5, s['s07']+3, 1, 1)}",
    # after the refusal: return, then resolve
    f"0.085*{Fmaj}*{swell}*{env(s['s09'], s['s10']+0.5, 2.0, 1.0)}",
    f"0.085*{Cmaj}*{swell}*{env(s['s10'], s['s12']+0.5, 1.0, 1.0)}",
    f"0.18*{pulse}*{env(s['s09']+0.5, s['s11'], 1.5, 1.5)}",
    f"0.12*{Cmaj}*{env(s['s12'], END+2, 1.5, 3.5)}",
]
expr = '+'.join(parts)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f"aevalsrc='{expr}':s={SR}:d={END:.3f}",
                '-af', 'lowpass=f=2400,aecho=0.8:0.6:420:0.3,highpass=f=40,loudnorm=I=-30:TP=-6', 'score.wav'], check=True)

# ---------- sound effects ----------
fx = []
for i in range(5): fx.append((0.4 + i * 0.78 + 0.1, 'ping'))
fx += [(s['s02'] + 2.35, 'swoosh'), (s['s03'] + 0.2, 'rise'), (s['s07'] + 1.6, 'confirm'), (s['s08'] + 3.6, 'confirm'), (s['s12'] + 2.95, 'sign')]
SND = {
    'ping': "0.25*sin(2*PI*1318*t)*exp(-14*t)+0.12*sin(2*PI*1976*t)*exp(-18*t)",
    'swoosh': "0.12*sin(2*PI*(300+500*t)*t)*exp(-4*t)",
    'rise': "0.10*sin(2*PI*(220+260*t)*t)*exp(-2.5*t)",
    'confirm': "0.18*sin(2*PI*784*t)*exp(-10*t)+0.15*sin(2*PI*1175*t)*exp(-9*(t-0.09))*gt(t,0.09)",
    'sign': "0.2*(sin(2*PI*523.25*t)+0.7*sin(2*PI*659.25*t)+0.5*sin(2*PI*783.99*t)+0.3*sin(2*PI*1046.5*t))*exp(-1.6*t)",
}
inputs, filt = [], []
for i, (t, kind) in enumerate(fx):
    inputs += ['-f', 'lavfi', '-i', f"aevalsrc='{SND[kind]}':s={SR}:d=2.5"]
    filt.append(f'[{i}]adelay={int(t*1000)}[f{i}]')
filt.append(''.join(f'[f{i}]' for i in range(len(fx))) + f'amix=inputs={len(fx)}:normalize=0,apad,atrim=0:{END:.3f}[out]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(filt), '-map', '[out]', 'sfx.wav'], check=True)

# ---------- captions ----------
def groups(text):
    sents = [x.strip() for x in text.replace('… ', '…|').replace('. ', '.|').replace('? ', '?|').split('|') if x.strip()]
    out = []
    for sn in sents:
        lines = textwrap.wrap(sn, 44)
        for j in range(0, len(lines), 2): out.append('\\N'.join(lines[j:j + 2]))
    return out
def ts(t, ms_sep='.'):
    h, r = divmod(t, 3600); m, sec = divmod(r, 60)
    return f"{int(h)}:{int(m):02d}:{sec:05.2f}" if ms_sep == '.' else f"{int(h):02d}:{int(m):02d}:{int(sec):02d},{int(round((sec % 1) * 1000)):03d}"
cues = []
for k, st, d in vo:
    gs = groups(VO_TEXT[k]); total = sum(len(g) for g in gs); t = st
    for g in gs:
        gd = d * len(g) / total; cues.append((t, t + gd - 0.05, g)); t += gd
ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 2", "", "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: C,DejaVu Sans,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H3A2C1608,1,0,0,0,100,100,0,0,3,16,0,2,360,360,62,1", "", "[Events]",
       "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
srt = []
for i, (a, b, g) in enumerate(cues, 1):
    ass.append(f"Dialogue: 0,{ts(a)},{ts(b)},C,,0,0,0,,{{\\fad(120,120)}}{g}")
    srt.append(f"{i}\n{ts(a, ',')} --> {ts(b, ',')}\n{g.replace(chr(92) + 'N', chr(10))}\n")
open('captions.ass', 'w').write('\n'.join(ass) + '\n'); open('SwitchSignal-launch-film.srt', 'w').write('\n'.join(srt))

# ---------- picture: captions + Olostep lockup + fades ----------
hide = f"between(t,{s['s03']},{s['s04']})+gte(t,{s['s12']})"
lock = ("drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='Powered by Olostep':fontsize=28:fontcolor=0x08162C:"
        f"box=1:boxcolor=0xF4F8FF@0.92:boxborderw=16:x=w-tw-72:y=h-th-60:enable='not({hide})'")
vf = f"ass=captions.ass,{lock},fade=t=in:d=0.5,fade=t=out:st={END-0.8:.2f}:d=0.8,format=yuv420p"
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'picture.mp4', '-i', 'narration.wav', '-i', 'score.wav', '-i', 'sfx.wav',
                '-filter_complex', f"[0:v]{vf}[v];[1]volume=1.0[n];[2]volume=1.0[m];[3]volume=0.9[x];[n][m][x]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,volume=2.5dB,alimiter=limit=0.84:level=false,afade=t=out:st={END-1.2:.2f}:d=1.2[a]",
                '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30',
                '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), '-movflags', '+faststart', '-t', f'{END:.3f}', 'tmp_final.mp4'], check=True)
import os; os.replace('tmp_final.mp4', 'SwitchSignal-launch-film.mp4')
print('ok', END, len(cues), 'captions')
