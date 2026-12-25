(() => {
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)], root = document.documentElement, body = document.body, base = root.dataset.base || '';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rad = d => d * Math.PI / 180;
const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255), lin = h => rgb(h).map(v => Math.pow(v, 2.2));

// no 3D here: a picture stands in for it
function flat(e) { console.warn(e); body.classList.add('flat'); }

/* header */
const lang = $('.lang'), burger = $('.burger'), head = $('header');
$$('[data-lang]').forEach(a => a.addEventListener('click', () => { try { localStorage.lang = a.dataset.lang; } catch (e) {} }));
const menu = o => { body.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); };
burger.onclick = () => { lang.open = false; menu(!body.classList.contains('open')); };
lang.addEventListener('toggle', () => { if (lang.open) menu(false); });
document.addEventListener('click', e => { if (lang.open && !lang.contains(e.target)) lang.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (lang.open) $('summary', lang).focus(); lang.open = false; menu(false); } });

const glass = () => head.classList.toggle('glass', scrollY > 12); addEventListener('scroll', glass, {passive: true}); glass();

function turnable(el, fn) {
  let last = null; const up = () => { last = null; el.classList.remove('held'); };
  el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('a')) return; last = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); el.classList.add('held'); });
  el.addEventListener('pointermove', e => { if (!last) return; fn(e.clientX - last[0], e.pointerType === 'mouse' ? e.clientY - last[1] : 0); last = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}

const WHITE = '#e4e2de', ORANGE = '#ff7a3d', mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t), blend = (a, b, t) => lin(a).map((v, i) => mix(v, lin(b)[i], t));
// draws while the canvas can be seen and step() still wants more; wake() starts it again
function runner(el, view, step) {
  let raf = 0, last = 0, seen = false;
  const frame = now => { raf = 0; const dt = Math.min(.05, (now - last) / 1000 || 0); view.pace(now - last); last = now; let more; try { more = step(dt); } catch (e) { return flat(e); } if (more && seen) raf = requestAnimationFrame(frame); };
  const wake = () => { if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(es => { seen = es[0].isIntersecting; wake(); }).observe(el); addEventListener('resize', wake); el.addEventListener('webglcontextlost', () => flat('lost'));
  return wake;
}

/* the name at the top: a flat drawing grows into letters, the wheels drop into the O and turn. Drag turns it, a click sends a wave through it */
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, out4 = t => 1 - Math.pow(1 - t, 4), spring = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.5 * t) * Math.cos(t * 9.5) * (1 - t);
// the gearbox: ring, sun and four wheels that really mesh. tall stretches them, lift raises the wheels, at moves the whole
function gearbox(add, turn, {tall = 1, ring = 1, at = [0, 0, 0], lift = () => 0, ringCol = lin('#3c3d43')} = {}) {
  const orbit = turn * 4 / 15; if (ring) add('ring', ringCol, {tall, pos: at}); if (lift(0) !== null) add('sun', lin(ORANGE), {tall: tall * 1.12, ang: turn, pos: [at[0], at[1], at[2] + lift(0)]});
  for (let n = 0; n < 4; n++) if (lift(n + 1) !== null) { const a = n * Math.PI / 2; add('p' + n, lin(WHITE), {tall, pivot: [30 * Math.round(Math.cos(a)), 30 * Math.round(Math.sin(a)), 0], pos: [at[0] + Math.cos(a + orbit) * 30, at[1] + Math.sin(a + orbit) * 30, at[2] + lift(n + 1)], ang: -turn * 4 / 7}); }
}
const LETTERS = {s: -110, l: 103, i: 163, d: 236, r: 338, y: 441}, MID = 170; // where each letter stands along the word, in millimetres
async function hero() {
  const c = $('#gl'), box = $('.hero'), view = new SolidryView(c), model = await view.load('name'); let t = 0, gear = .6, speed = 0, spin = 0, yaw = 0, aim = 0, waves = [], far = 0;
  const wave = x => { waves.push({x, t: 0}); if (waves.length > 4) waves.shift(); };
  runner(c, view, dt => {
    if (t > 9 && Math.floor((t + dt) / 9) !== Math.floor(t / 9)) wave(-150); t += dt; waves.forEach(w => w.t += dt); waves = waves.filter(w => w.t < 3);
    const lift = x => waves.reduce((s, w) => { const d = Math.abs(x - w.x) / 420 - w.t; return s + (d < 0 && d > -.8 ? Math.sin(-d / .8 * Math.PI) * .55 * (1 - w.t / 3) : 0); }, 0);
    speed += ((t > 2.2 ? .55 : 0) - speed) * (1 - Math.exp(-dt * 1.4)); gear += dt * (speed + waves.reduce((s, w) => s + 1.6 * Math.exp(-w.t * 3), 0));
    const items = [], add = (id, col, x) => items.push({id, col, ink: [0, 0, 0, 0], gloss: .4, ...x});
    for (const id in LETTERS) { const x = LETTERS[id], k = (x + 110) / 551, from = .9 + k * .9; if (t >= k * .6) add(id, blend(ORANGE, WHITE, smooth(clamp((t - from - .1) / .9))), {tall: Math.max(.05, mix(.05, 3.4, spring(clamp((t - from) / 1.5))) + lift(x) * 1.6)}); }
    gearbox(add, gear, {tall: Math.max(.05, mix(.05, 2.6, spring(clamp((t - 1.15) / 1.5))) + lift(0) * 1.2), ring: t > .12, ringCol: blend(ORANGE, '#3c3d43', smooth(clamp((t - 1.25) / .9))), lift: n => t > 1.9 + n * .13 ? (1 - out4(clamp((t - 1.9 - n * .13) / 1.1))) * 420 : null});
    yaw += (aim + spin - yaw) * (1 - Math.exp(-dt * 4)); const w = c.clientWidth, h = c.clientHeight, fov = rad(22), e = calm ? 1 : smooth(clamp(t / 3.6)), across = w > h ? Math.max(980, 640 * w / h) : 760, sway = calm ? 0 : Math.sin(t * .23) * .06 * clamp((t - 4) / 4);
    view.render({model, items, bg: [0, 0, 0], table: .5, grid: 1 - smooth(clamp((t - 1.2) / 2)), line: .01, radius: 350, mid: [MID, 0, 0], cam: {yaw: rad(-90) + mix(-.35, .09, e) + yaw + sway, pitch: rad(mix(84, 47, e)), dist: mix(.82, 1, e) * across / 2 / (w / h) / Math.tan(fov / 2), fov, at: [MID, 0, 10], sx: 0, sy: w > 860 ? .3 : .36}});
    return true;
  });
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') aim = (e.clientX / innerWidth - .5) * -.35; }); box.addEventListener('pointerdown', () => far = 0);
  turnable(box, x => { spin -= x * .005; far += Math.abs(x); }); box.addEventListener('click', e => { if (far < 6 && !e.target.closest('a')) wave(MID + (e.clientX / innerWidth - .5) * 800); });
}

/* a flat drawing the visitor pulls up with the arrow. Let go, and it stands up and a phone lands on it */
async function pull() {
  const box = $('.pull'), c = $('canvas', box), grip = $('.grip', box), out = $('output', box), next = $('.next', box), again = $('.again', box), words = $$('[data-done]', box).map(el => [el, el.textContent]), view = new SolidryView(c), model = await view.load('pull');
  let h = 0, shown = 0, t = 0, done = false, from = null, spin = 0, now = 0;
  const wake = runner(c, view, dt => {
    shown += (h - shown) * (1 - Math.exp(-dt * 22)); now += (spin - now) * (1 - Math.exp(-dt * 10)); t = done ? Math.min(3, t + dt) : Math.max(0, t - dt * 3);
    const up = smooth(clamp(t / 1.1)), land = 1 - Math.pow(1 - clamp((t - 1) / 1.3), 3), a = up * Math.PI / 2, C = Math.cos(a), S = Math.sin(a), H = Math.max(.6, shown), w = c.clientWidth, hh = c.clientHeight, fov = rad(20), tall = hh / w;
    const items = [{id: 'stand', col: blend(ORANGE, WHITE, up), ink: [0, 0, 0, 0], gloss: .35, tall: H / 100, pivot: [0, -50, 0], turn: [1, 0, 0, 0, C, S, 0, -S, C], pos: [0, mix(-50, H / 2, up), 0]}];
    if (land > 0) { const d = (1 - land) * 230, q = {turn: [0, 1, 0, -.371, 0, .928, .928, 0, .371], pos: [18.2 - .371 * d, 0, 31.5 + .928 * d]}; items.push({id: 'phone', col: lin('#2a2b30'), ink: [0, 0, 0, 0], gloss: .9, ...q}, {id: 'screen', col: lin('#08080a'), ink: [0, 0, 0, 0], gloss: 1, pic, show: smooth(clamp((t - 2.05) / .55)), frame: [-32, 2, 64, 138], ...q}); }
    const across = mix(Math.max(w > 860 ? 250 : 165, (185 + H * .62) / tall), Math.max(200, 245 / tall), up);
    view.render({model, items, bg: [0, 0, 0], table: 1, grid: 1 - up, line: .01, radius: mix(95, 145, up), mid: [0, 0, mix(20, 75, up)], cam: {yaw: rad(-42) + now, pitch: rad(mix(38, 17, up)), dist: across / 2 * tall / Math.tan(fov / 2), fov, at: [0, 0, mix(20, 82, up)], sx: 0, sy: 0}});
    const A = where(H), B = where(H + 10); grip.style.transform = `translate(${A[0]}px,${c.offsetTop + A[1]}px)`; mm = Math.max(1, (A[1] - B[1]) / 10); grip.classList.toggle('off', done);
    return Math.abs(h - shown) > .02 || Math.abs(spin - now) > .001 || (done ? t < 3 : t > 0);
  });
  // what the phone shows once it stands there: drawn here, so it speaks the language of the page
  const pic = view.picture(new OffscreenCanvas(1, 1)), logo = new Image();
  logo.onload = () => {
    const p = document.createElement('canvas'), x = p.getContext('2d'), F = '"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif', W = p.width = 640, H = p.height = 1380;
    const say = (s, y, size, col, weight = 600) => { do x.font = `${weight} ${size}px ${F}`; while (x.measureText(s).width > W - 90 && --size > 12); x.fillStyle = col; x.fillText(s, W / 2, y); };
    x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.fillStyle = '#000'; x.beginPath(); x.roundRect(W / 2 - 88, 34, 176, 48, 24); x.fill();
    x.drawImage(logo, W / 2 - 150, 250, 300, 300); say('Solidry', 690, 124, '#f5f5f7');
    const w = box.dataset.words, i = w.search(/[.。、]\s*(?=.)/); (i > 0 ? [w.slice(0, i + 1), w.slice(i + 1).trim()] : [w]).forEach((s, n) => say(s, 800 + n * 66, 50, '#b9b9bf', 400));
    x.fillStyle = ORANGE; x.beginPath(); x.roundRect(60, 1070, W - 120, 116, 58); x.fill(); say(box.dataset.free, 1143, 42, '#160800'); x.fillStyle = '#5a5a60'; x.beginPath(); x.roundRect(W / 2 - 105, H - 34, 210, 9, 5); x.fill();
    view.picture(p, pic); wake();
  };
  logo.width = logo.height = 300; logo.src = box.dataset.logo;
  let mm = 3; const where = z => { const m = view.vp, p = [-10, -47, z], o = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return [(o[0] / o[2] + 1) / 2 * c.clientWidth, (1 - o[1] / o[2]) / 2 * c.clientHeight]; };
  const set = v => { h = clamp(v, 0, 90); out.textContent = h >= 1 ? Math.round(h) + ' mm' : ''; grip.setAttribute('aria-valuenow', Math.round(h)); box.classList.add('used'); wake(); };
  const finish = () => { if (h < 20 || done) return; h = Math.round(h); done = true; next.hidden = false; words.forEach(([el]) => el.textContent = el.dataset.done.replace('{}', h)); wake(); };
  grip.addEventListener('pointerdown', e => { if (e.button || done) return; e.preventDefault(); e.stopPropagation(); grip.focus({preventScroll: true}); from = [e.clientY, h]; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => { if (from) set(from[1] + (from[0] - e.clientY) / mm); });
  for (const n of ['pointerup', 'pointercancel']) grip.addEventListener(n, () => { if (from) { from = null; finish(); } });
  grip.addEventListener('keydown', e => { const d = {ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5}[e.key]; if (d && !done) { e.preventDefault(); set(h + d); } if (e.key === 'Enter') finish(); });
  again.onclick = () => { done = false; next.hidden = true; words.forEach(([el, was]) => el.textContent = was); set(0); box.classList.remove('used'); grip.focus({preventScroll: true}); };
  turnable(c, x => { spin -= x * .008; wake(); });
}
/* a table full of finished things: the one under the mouse rises and turns round, a tap does the same */
const THINGS = [['phone', -122, 66, -62, WHITE], ['bin', 12, 92, -10, ORANGE], ['motor', 122, 78, 20, '#55565e'], ['fan', -138, -62, 12, '#55565e'], ['hinge', 118, -10, -28, ORANGE], ['knob', 88, -88, 0, WHITE], ['wingnut', 152, -72, 30, WHITE], ['bearing', -72, 6, 15, ORANGE]];
async function things() {
  const box = $('.more'), c = $('canvas', box), view = new SolidryView(c); let turn = .6, spin = 0, now = 0, over = -1, mouse = null, t = 0;
  const gears = await view.load('name'), models = await Promise.all(THINGS.map(x => view.load(x[0]))), up = THINGS.map(() => ({h: 0, a: 0})), G = [0, -48];
  const seat = models.map(m => { const p = m.parts.body; return [0, 1].map(i => (p.lo[i] + p.hi[i]) / 2); });
  runner(c, view, dt => {
    t += dt; turn += dt * .35; now += (spin - now) * (1 - Math.exp(-dt * 8)); const w = c.clientWidth, h = c.clientHeight, fov = rad(24), items = [], add = (id, col, x) => items.push({id, col, model: gears, ink: [0, 0, 0, 0], gloss: .45, ...x});
    gearbox(add, turn, {tall: 1.2, at: [...G, 0]});
    THINGS.forEach(([, x, y, a, col], i) => { const u = up[i]; u.h += ((i === over ? 1 : 0) - u.h) * (1 - Math.exp(-dt * 6)); if (i === over) u.a += dt * 1.1; else u.a += (Math.round(u.a / Math.PI / 2) * Math.PI * 2 - u.a) * (1 - Math.exp(-dt * 4)); items.push({id: 'body', model: models[i], col: lin(col), ink: [0, 0, 0, 0], gloss: .4, pivot: [...seat[i], 0], pos: [x, y, u.h * 34], ang: rad(a) + u.a}); });
    const across = w > h ? Math.max(430, 330 * w / h) : 410;
    view.render({model: gears, items, bg: [0, 0, 0], table: 1, line: .01, radius: 215, mid: [5, 0, 0], cam: {yaw: rad(-84) + now + (calm ? 0 : Math.sin(t * .2) * .1), pitch: rad(w > h ? 34 : 46), dist: across / 2 / (w / h) / Math.tan(fov / 2), fov, at: [5, 5, 20], sx: 0, sy: -.25}});
    if (mouse) over = pick(...mouse); return true;
  });
  const pick = (px, py) => { const m = view.vp; let best = Math.max(48, c.clientWidth * .062), hit = -1; THINGS.forEach(([, x, y], i) => { const p = [x, y, models[i].parts.body.hi[2] / 2], o = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]), d = Math.hypot((o[0] / o[2] + 1) / 2 * c.clientWidth - px, (1 - o[1] / o[2]) / 2 * c.clientHeight - py); if (d < best) { best = d; hit = i; } }); return hit; };
  const spot = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  box.addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' && !e.buttons ? spot(e) : null; }); box.addEventListener('pointerleave', () => { mouse = null; over = -1; });
  box.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && view.vp) over = pick(...spot(e)); });
  turnable(box, x => { spin -= x * .008; });
}
if ($('.hero')) { hero().catch(flat); pull().catch(flat); const box = $('.more'); new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); things().catch(flat); } }, {rootMargin: '900px'}).observe(box); }

/* short pieces of the videos next to the words: only the one in the middle of the screen runs, a click stops it */
{
  const go = (b, on) => { const v = $('video', b); on ? v.play().catch(() => {}) : v.pause(); };
  const eye = new IntersectionObserver(es => es.forEach(({target: b, isIntersecting: on}) => { if (!b.dataset.held) go(b, on); }), {rootMargin: '-30% 0px -30% 0px'});
  $$('.clip').forEach(b => {
    const v = $('video', b), from = +v.dataset.from, to = +v.dataset.to;
    v.addEventListener('timeupdate', () => { if (v.currentTime >= to || v.currentTime < from - .5) v.currentTime = from; });
    for (const n of ['play', 'pause']) v.addEventListener(n, () => b.setAttribute('aria-pressed', !v.paused));
    b.addEventListener('click', () => { const on = v.paused; b.dataset.held = on ? '' : '1'; go(b, on); }); eye.observe(b);
  });
}

/* long videos: a click on a step goes there, and the step that is running is marked */
$$('.make').forEach(m => {
  const v = $('video', m), steps = $$('[data-at]', m), at = steps.map(b => +b.dataset.at);
  steps.forEach((b, i) => b.addEventListener('click', () => { const go = () => { v.currentTime = at[i] + .05; v.play().catch(() => {}); }; if (v.readyState) go(); else { v.addEventListener('loadedmetadata', go, {once: true}); v.preload = 'auto'; v.load(); } if (innerWidth < 861) v.scrollIntoView({block: 'start'}); }));
  v.addEventListener('timeupdate', () => { let now = -1; at.forEach((t, i) => { if (v.currentTime >= t) now = i; }); steps.forEach((b, i) => { if (i === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); });
  v.addEventListener('play', () => $$('.make video').forEach(o => { if (o !== v) o.pause(); }));
});

/* recordings */
const clip = $('#clip'), tools = $$('[data-clip]');
tools.forEach(t => t.addEventListener('click', () => { tools.forEach(x => x.setAttribute('aria-pressed', x === t)); clip.src = base + 'media/' + t.dataset.clip + '.webp'; if (innerWidth < 861) clip.scrollIntoView({block: 'nearest'}); }));
// the screw film further down starts when it is reached; the one next to the tools waits for a click
$$('img[data-clipsrc]').forEach(i => { if (i !== clip) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); i.src = i.dataset.clipsrc; } }).observe(i); });
})();
