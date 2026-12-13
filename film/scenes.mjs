// Original motion-graphic scenes for the SwitchSignal launch film. Plain HTML + CSS, rendered by Chromium.
import { readFileSync } from 'node:fs'
const FONTS = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8')

export const LOGO = (h = 64) => `<svg height="${h}" viewBox="0 0 30 32" style="overflow:visible"><g transform="skewX(-22) translate(13 0)"><rect class="b1" x="0" y="6" width="7" height="22" rx="3" fill="#2a6fd6"/><rect class="b2" x="10" y="1" width="7" height="31" rx="3" fill="#189bff"/><rect class="b3" x="20" y="9" width="7" height="15" rx="3" fill="#73cfff"/></g></svg>`

const base = (body, css = '', bg = '#08162C', color = '#F4F8FF') => `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box;margin:0;padding:0}html,body{width:1920px;height:1080px;overflow:hidden;background:${bg};color:${color};font-family:'DM Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.disp{font-family:'Space Grotesk','DM Sans',sans-serif;letter-spacing:-.04em}
@keyframes up{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
.up{opacity:0;animation:up .9s cubic-bezier(.2,.75,.2,1) forwards}
.fade{opacity:0;animation:fade .8s ease forwards}
${css}</style></head><body>${body}</body></html>`

// 01 — the problem: an illustrative inbox fills with asks
export const inbox = () => base(`
<div class="tag">Illustrative</div>
<div class="win">
  <div class="top"><span class="dot"></span><span class="dot"></span><span class="dot"></span><b>Inbox</b><span class="count" id="count">0 unread</span></div>
  <div id="list"></div>
</div>
<script>
const msgs=[['Alex · Growth','Got 15 minutes?','Hi! Would love to grab 15 minutes this week to…'],['Sam · Sales','Can I show you a demo?','We help teams like yours 10x their…'],['Jordan · SDR','Following up.','Just bumping this to the top of your inbox…'],['Taylor · Partnerships','Quick sync?','Saw your company and thought we should talk…'],['Riley · BDR','Following up again','Did you get a chance to look at my last…']]
const list=document.getElementById('list');let n=0
msgs.forEach((m,i)=>setTimeout(()=>{const d=document.createElement('div');d.className='msg';d.innerHTML='<div class="av">'+m[0][0]+'</div><div class="tx"><div class="fr">'+m[0]+'</div><div class="sb">'+m[1]+'</div><div class="pv">'+m[2]+'</div></div><div class="tm">now</div>';list.prepend(d);requestAnimationFrame(()=>d.classList.add('in'));document.getElementById('count').textContent=(++n)+' unread'},400+i*780))
setTimeout(()=>{document.querySelectorAll('.msg').forEach((d,i)=>setTimeout(()=>d.classList.add('out'),i*110))},5300)
setTimeout(()=>{document.getElementById('count').textContent='0 read'},6200)
</script>`, `
body{display:flex;align-items:center;justify-content:center;background:radial-gradient(900px 600px at 50% 40%,#12274a 0%,#08162C 70%)}
.tag{position:absolute;top:54px;left:64px;font-size:20px;letter-spacing:.14em;text-transform:uppercase;color:#6f8db3}
.win{width:980px;height:700px;border-radius:28px;background:#0e2140;border:1px solid #1f3a63;box-shadow:0 40px 120px #0008;overflow:hidden}
.top{display:flex;align-items:center;gap:10px;padding:24px 30px;border-bottom:1px solid #1d3558;font-size:24px}
.top b{margin-left:18px}.count{margin-left:auto;color:#89a6c9;font-size:20px}
.dot{width:14px;height:14px;border-radius:50%;background:#2b4670}
#list{padding:16px}
.msg{display:flex;gap:20px;align-items:center;padding:20px 22px;border-radius:18px;background:#132a4f;margin-bottom:12px;transform:translateY(-40px) scale(.97);opacity:0;transition:all .55s cubic-bezier(.2,.8,.2,1)}
.msg.in{transform:none;opacity:1}
.msg.out{transform:translateX(160px);opacity:0;transition:all .5s ease-in}
.av{width:56px;height:56px;border-radius:50%;background:#24406b;display:grid;place-items:center;font-weight:700;font-size:24px;color:#a9d4ff}
.tx{flex:1;min-width:0}.fr{font-size:19px;color:#89a6c9}.sb{font-size:28px;font-weight:700;margin-top:2px}.pv{font-size:19px;color:#6f8db3;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tm{font-size:18px;color:#6f8db3}`)

// 02 — reverse the order
export const reverse = () => base(`
<div class="stage" id="s">
  <div class="chip" id="a">Pitch</div><div class="arr" id="x1">→</div><div class="chip" id="b">Meeting</div><div class="arr" id="x2">→</div><div class="chip" id="c">Proof</div>
</div>
<script>
const pos=(id,x)=>document.getElementById(id).style.left=x+'px'
const L=[300,760,1220]
pos('a',L[0]);pos('b',L[1]);pos('c',L[2])
setTimeout(()=>{document.getElementById('s').classList.add('freeze')},900)
setTimeout(()=>{pos('c',L[0]);pos('a',L[1]);pos('b',L[2]);document.getElementById('c').classList.add('hero')},2300)
setTimeout(()=>{const b=document.getElementById('b');b.classList.add('swap');setTimeout(()=>{b.textContent='Conversation';b.classList.remove('swap')},280)},3300)
</script>`, `
body{background:#08162C}
.stage{position:absolute;inset:0}
.chip{position:absolute;top:470px;width:400px;height:140px;border-radius:28px;border:2px solid #2b4a75;background:#0f2445;display:grid;place-items:center;font-size:52px;font-weight:700;letter-spacing:-.02em;transition:left 1.1s cubic-bezier(.65,0,.25,1),background .6s,color .6s,border-color .6s,opacity .28s,transform .6s}
.chip.hero{background:#A9D4FF;color:#08162C;border-color:#A9D4FF;transform:scale(1.05)}
.chip.swap{opacity:0}
.arr{position:absolute;top:500px;font-size:60px;color:#4f6f99}#x1{left:712px}#x2{left:1172px}
.freeze .chip{box-shadow:0 0 0 1px #3a5c8a}`)

// 03 — logo reveal, light
export const reveal = () => base(`
<div class="c">
  <div class="mark">${LOGO(120)}<span class="disp word">SwitchSignal</span></div>
  <div class="tag up" style="animation-delay:1.2s">Prove it before you pitch it.</div>
  <div class="pow fade" style="animation-delay:2.4s">Powered by <b>Olostep</b></div>
</div>`, `
body{background:radial-gradient(1400px 800px at 50% 115%,#cfe8ff 0%,#eef6ff 45%,#F4F8FF 75%);display:flex;align-items:center;justify-content:center;color:#08162C}
.c{text-align:center}.mark{display:flex;align-items:center;gap:26px;justify-content:center}
.word{font-size:128px;font-weight:700;opacity:0;animation:up .9s .45s cubic-bezier(.2,.75,.2,1) forwards}
.b1,.b2,.b3{transform-box:fill-box;transform-origin:bottom;animation:grow .7s cubic-bezier(.2,.8,.2,1) both}.b1{animation-delay:.05s}.b2{animation-delay:.15s}.b3{animation-delay:.25s}
@keyframes grow{from{transform:scaleY(0);opacity:0}to{transform:none;opacity:1}}
.tag{font-size:52px;font-weight:600;margin-top:26px;color:#16365B}
.pow{font-size:30px;margin-top:40px;color:#4b6587}.pow b{color:#08162C}`, '#F4F8FF', '#08162C')

// 06 — Olostep: map → select → read
export const olostep = (pages) => base(`
<div class="hdr up"><span class="pill">Olostep</span> powers the research</div>
<canvas id="cv" width="1920" height="1080"></canvas>
<div class="counter" id="ctr"><span class="disp" id="num">0</span><small>URLs mapped on a public real estate website</small></div>
<div class="pages" id="pages">${pages.map((p, i) => `<div class="pg" style="transition-delay:${i * 0.12}s"><b>${i + 1}</b><span>${p}</span></div>`).join('')}</div>
<div class="sel" id="sel"><span class="disp">5</span> pages with useful business information</div>
<div class="caps" id="caps"><div><b>Map</b> Find the pages</div><div><b>Scrape</b> Read the pages</div><div class="dim"><b>Batch</b> Process many pages together · used earlier in development</div></div>
<div class="disc">thegoodhartgroup.com is an independent public example, not a confirmed Rezora customer. Saved Olostep capture.</div>
<script>
const cv=document.getElementById('cv'),x=cv.getContext('2d');const N=2439,cols=69,dots=[]
for(let i=0;i<N;i++){const c=i%cols,r=Math.floor(i/cols);dots.push({x:300+c*16.5,y:235+r*13.5})}
const picks=[37,410,903,1500,2100];let t0=performance.now()
function draw(){const t=(performance.now()-t0)/1000;x.clearRect(0,0,1920,1080);const shown=Math.min(N,Math.floor(N*Math.min(1,t/2.2)));
document.getElementById('num').textContent=shown.toLocaleString('en-US')
for(let i=0;i<shown;i++){const d=dots[i];const pk=picks.includes(i);const sel=t>3.2;const a=sel?(pk?1:.12):.55;x.fillStyle=pk&&sel?'#A9D4FF':'rgba(120,160,210,'+a+')';const s=pk&&sel?9:4.5;x.beginPath();x.arc(d.x,d.y,s,0,7);x.fill()}
if(t>3.2)for(const i of picks){const d=dots[i];x.strokeStyle='rgba(169,212,255,.35)';x.lineWidth=1.5;x.beginPath();x.moveTo(d.x,d.y);x.lineTo(1500,336+picks.indexOf(i)*92);x.stroke()}
if(t<12)requestAnimationFrame(draw)}
draw()
setTimeout(()=>{document.getElementById('pages').classList.add('on');document.getElementById('sel').classList.add('on');document.getElementById('ctr').classList.add('dim')},3300)
setTimeout(()=>document.getElementById('caps').classList.add('on'),5600)
</script>`, `
body{background:radial-gradient(1200px 700px at 30% 40%,#16365B 0%,#08162C 70%)}
canvas{position:absolute;inset:0}
.hdr{position:absolute;top:80px;left:300px;font-size:44px;font-weight:700}
.pill{display:inline-block;padding:6px 22px;border-radius:999px;background:#F4F8FF;color:#08162C;margin-right:10px}
.counter{position:absolute;left:300px;top:745px;transition:opacity .6s}.counter.dim{opacity:.45}
.counter span{font-size:76px;font-weight:700}.counter small{display:block;font-size:24px;color:#9fb8d6}
.pages{position:absolute;left:1500px;top:300px;width:380px}
.pg{display:flex;gap:14px;align-items:center;height:72px;margin-bottom:20px;padding:0 20px;border-radius:16px;background:#F4F8FF;color:#08162C;font-size:21px;opacity:0;transform:translateX(40px);transition:all .6s cubic-bezier(.2,.8,.2,1)}
.pg b{display:grid;place-items:center;min-width:34px;height:34px;border-radius:50%;background:#A9D4FF}
.pages.on .pg{opacity:1;transform:none}
.sel{position:absolute;left:1500px;top:770px;width:400px;font-size:24px;color:#cfe3fa;opacity:0;transition:opacity .6s .6s}.sel.on{opacity:1}.sel span{font-size:56px;font-weight:700;color:#A9D4FF;margin-right:8px}
.caps{position:absolute;left:300px;top:150px;display:flex;gap:30px;font-size:25px;color:#cfe3fa;opacity:0;transition:opacity .7s}.caps.on{opacity:1}.caps b{color:#A9D4FF;margin-right:8px}.caps .dim{color:#7f99bb}
.disc{position:absolute;left:1500px;top:870px;width:380px;font-size:18px;line-height:1.4;color:#8fa9cb}`)

// 12 — closing
export const closing = (url) => {
  const icons = [
    ['Discover', '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>'],
    ['Research', '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>'],
    ['Build', '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'],
    ['Verify', '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>'],
    ['Test', '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9 10h.01M12 10h.01M15 10h.01"/>'],
    ['Write', '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'],
  ]
  return base(`
<div class="row" id="row">${icons.map(([l, p], i) => `<div class="ic" style="animation-delay:${0.15 + i * 0.18}s"><svg viewBox="0 0 24 24" width="54" height="54" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg><span>${l}</span></div>`).join('')}</div>
<div class="end" id="end">
  <div class="mark">${LOGO(104)}<span class="disp word">SwitchSignal</span></div>
  <div class="tag">Prove it before you pitch it.</div>
  <div class="pow">Powered by <b>Olostep</b></div>
  <div class="meta">Built for Agents at Work · ${url}</div>
</div>
<script>setTimeout(()=>document.getElementById('row').classList.add('go'),2300);setTimeout(()=>document.getElementById('end').classList.add('on'),2900)</script>`, `
body{background:radial-gradient(1400px 800px at 50% 115%,#cfe8ff 0%,#eef6ff 45%,#F4F8FF 75%);color:#08162C}
.row{position:absolute;top:440px;left:0;right:0;display:flex;justify-content:center;gap:56px;transition:all .8s cubic-bezier(.6,0,.3,1)}
.row.go{gap:0;opacity:0;transform:scale(.4)}
.ic{display:flex;flex-direction:column;align-items:center;gap:14px;color:#16365B;font-size:26px;font-weight:600;opacity:0;animation:up .7s cubic-bezier(.2,.75,.2,1) forwards}
.ic svg{padding:22px;width:100px;height:100px;border-radius:28px;background:#fff;box-shadow:0 12px 34px #1743801a;color:#189bff}
.end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transform:scale(.96);transition:all .9s cubic-bezier(.2,.8,.2,1)}.end.on{opacity:1;transform:none}
.mark{display:flex;align-items:center;gap:24px}.word{font-size:116px;font-weight:700}
.tag{font-size:50px;font-weight:600;color:#16365B;margin-top:22px}
.pow{font-size:40px;margin-top:44px;color:#4b6587}.pow b{color:#08162C}
.meta{font-size:28px;margin-top:40px;color:#4b6587}`, '#F4F8FF', '#08162C')
}

// Overlay card injected into real app screens
export const overlayCss = `
#ssov{position:fixed;z-index:2147483600;pointer-events:none;font-family:'DM Sans',system-ui,sans-serif}
#ssov .card{background:rgba(8,22,44,.92);color:#F4F8FF;border-radius:22px;padding:22px 28px;box-shadow:0 24px 60px #0004;opacity:0;transform:translateY(16px);transition:all .6s cubic-bezier(.2,.8,.2,1)}
#ssov .card.on{opacity:1;transform:none}
#ssov .t{font-size:30px;font-weight:700;letter-spacing:-.02em}#ssov .s{font-size:19px;color:#b9cfea;margin-top:6px}
#ssreplay{position:fixed;z-index:2147483601;left:28px;bottom:26px;pointer-events:none;font:600 15px 'DM Sans',system-ui,sans-serif;color:#16365B;background:#e6f1ffee;border:1px solid #b9d6f5;border-radius:999px;padding:7px 14px}`
