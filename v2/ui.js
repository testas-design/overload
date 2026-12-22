'use strict';
/* Interface: four tabs (Today, Plan, Moves, Body), one live figure, sheets, drag and drop. */
const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const S = { tab: 'today', stack: [], sheet: null, fns: [], day: todayS(), month: todayS().slice(0, 7), open: null, edit: null, pend: {}, q: '', g: null, m: null, sel: null, metric: 'top', scroll: {}, ghost: false, timer: null };
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = { back: svg('<path d="M15 5l-7 7 7 7"/>'), more: svg('<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), left: svg('<path d="M15 6l-6 6 6 6"/>'), right: svg('<path d="M9 6l6 6-6 6"/>'), gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'), rep: svg('<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>'),
  grip: '<svg viewBox="0 0 12 20" aria-hidden="true"><circle cx="3" cy="4" r="1.4"/><circle cx="9" cy="4" r="1.4"/><circle cx="3" cy="10" r="1.4"/><circle cx="9" cy="10" r="1.4"/><circle cx="3" cy="16" r="1.4"/><circle cx="9" cy="16" r="1.4"/></svg>' };
const gc = ex => G[M[ex.muscle].g].c, led = c => `<i class="led" style="--c:${c}"></i>`;
const seg = (a, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="${a}" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
const dLabel = d => { const n = daysAgo(d); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n === -1 ? 'Tomorrow' : fmtDate(d); };
const ago = d => { const n = daysAgo(d); return n === 0 ? 'today' : n === 1 ? '1d ago' : n < 14 ? n + 'd ago' : n < 70 ? Math.round(n / 7) + 'w ago' : fmtShort(d); };

/* ---------- toast, undo ---------- */
function toast(msg, undo) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`; if (undo) $('button', t).onclick = () => { t.classList.remove('on'); undo(); };
  t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), undo ? 6000 : 2600);
}
function doIt(msg, fn) { // run a change; offer to undo it instead of asking first
  const snap = JSON.stringify(db); fn(); save(); render(); if (msg) toast(msg, () => { db = JSON.parse(snap); save(); render(); });
}

/* ---------- the live figure ---------- */
const stage = (() => {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.setAttribute('role', 'img');
  let cfg = null, yaw = 0, pit = 0, t0 = performance.now(), last = 0, res = null, ok = true, drag = null, fitc = null, moved = false;
  const cols = new Float32Array(92);
  const setCols = f => { cols.fill(0); for (const m of MUSCLES) { const c = f(m); if (c) cols.set(c, m.n * 4); } };
  function moveCols(ex) { const sec = secOf(ex); setCols(m => m.id === ex.muscle ? [1, .42, .08, 1] : sec.includes(m.id) ? [1, 1, .96, .42] : null); }
  function set(c) {
    if (!cfg || cfg.key !== c.key) { yaw = c.yaw || 0; pit = 0; t0 = performance.now(); } cfg = c; c.cols(); fitc = null; cv.setAttribute('aria-label', c.label || 'Animated figure');
    const host = $('[data-stage]'); if (host && cv.parentNode !== host) host.prepend(cv); draw(performance.now());
  }
  function phase(mv, t) {
    if (mv.k.length === 1) return 0; const T = mv.k.length > 2 && !mv.neg ? 4.4 : 3.6; let u = (t / T) % 1;
    if (mv.neg) return u < .74 ? u / .74 * .5 : .5 + (u - .74) / .26 * .5; return u;
  }
  function frame(now) {
    requestAnimationFrame(frame); if (now - last >= 30) draw(now);
  }
  function draw(now) {
    if (!cfg || !cv.isConnected || document.hidden) return; last = now;
    const r = cv.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || !r.width) return;
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; fitc = null; }
    const t = (now - t0) / 1000; cx.clearRect(0, 0, w, h); if (!Figure.ready) { fallback(w, h, d); return; }
    if (cfg.kind === 'move') {
      const mv = cfg.mv, gh = cfg.ghost, ph = reduce ? (t % 4 < 2 ? 0 : .5) : phase(mv, t); fitc ||= Figure.fit(mv, gh ? [gh] : []);
      const cam = { yaw: fitc.yaw + yaw + (mv.idle ? (reduce ? 0 : t * 16) : drag || reduce ? 0 : Math.sin(t * .35) * 5), pitch: clamp(fitc.pitch + pit, -10, 60), at: fitc.at, r: Figure.fitR(fitc, w, h * (cfg.pad || .86)) / (cfg.pad || .86) };
      res = Figure.render({ w, h, lw: d, pose: Figure.poseAt(mv, ph), mv: { ...mv, cx: fitc.at[0] }, cam, cols, t, xray: .55, ghost: gh ? Figure.poseAt(gh, gh.neg !== mv.neg ? phase(gh, t) : ph) : null });
      if (res) { cx.drawImage(res.canvas, 0, 0); hud(w, h, d, ph, res.sol.J, mv); }
    } else {
      const pose = MV.REST.k[0], cam = { yaw: 78 + yaw + (drag || reduce || cfg.still ? 0 : Math.sin(t * .28) * 9), pitch: clamp(3 + pit, -20, 45), at: [0, .90, 0], r: Math.max(.99, .54 / (w / h)) };
      res = Figure.render({ w, h, lw: d, pose, cam, cols, t }); if (res) { cx.drawImage(res.canvas, 0, 0); callouts(w, h, d, t); }
    }
  }
  const F = (d, s, wt = 400) => `${wt} ${s * d}px Mono, monospace`;
  // live joint angles, read from the pose itself
  const JT = [['ELBOW', 'sh', 'el', 'wr'], ['SHOULDER', 'hip', 'sh', 'el'], ['HIP', 'sh', 'hip', 'kn'], ['KNEE', 'hip', 'kn', 'an']];
  function hud(w, h, d, ph, J, mv) {
    if (cfg.quiet) return; const an = JT.map(([n, a, b, c]) => [n, Figure.angle(J[a + 'R'], J[b + 'R'], J[c + 'R'])]);
    mv._rng ||= JT.map(([, a, b, c]) => { const v = [0, .25, .5].map(p => { const q = MV.J(Figure.poseAt(mv, p)); return Figure.angle(q[a + 'R'], q[b + 'R'], q[c + 'R']); }); return Math.max(...v) - Math.min(...v); });
    const pick = an.map((a, i) => [...a, mv._rng[i]]).sort((a, b) => b[2] - a[2]).slice(0, 2); cx.textBaseline = 'alphabetic'; let y = h - 12 * d;
    pick.forEach(([n, v], i) => { const yy = y - (1 - i) * 13 * d; cx.font = F(d, 8.5); cx.fillStyle = 'rgba(255,255,255,.6)'; cx.fillText(n, 12 * d, yy); cx.fillStyle = '#fff'; cx.font = F(d, 8.5, 600); cx.fillText(String(Math.round(v)).padStart(3, '0') + '°', 74 * d, yy); cx.fillStyle = 'rgba(255,255,255,.22)'; cx.fillRect(108 * d, yy - 6 * d, 46 * d, 6 * d); cx.fillStyle = '#fff'; cx.fillRect(108 * d, yy - 6 * d, 46 * d * v / 180, 6 * d); });
    if (mv.k.length > 1) { const u = ph < .5 ? ph * 2 : 2 - ph * 2, x0 = w - 12 * d; for (let i = 0; i < 24; i++) { const on = i / 24 <= u; cx.fillStyle = on ? '#fff' : 'rgba(255,255,255,.2)'; cx.fillRect(x0 - (on ? 14 : 8) * d, h - 12 * d - i * 4 * d, (on ? 14 : 8) * d, 1.4 * d); } }
    else { cx.font = F(d, 8.5); cx.textAlign = 'right'; cx.fillStyle = 'rgba(255,255,255,.7)'; cx.fillText('HOLD', w - 12 * d, h - 12 * d); cx.textAlign = 'left'; }
  }
  function callouts(w, h, d) {
    const list = (cfg.calls || []).map(c => ({ ...c, p: Figure.centroid(res.sol, res.cam, c.n) })).filter(c => c.p && c.p[3] > -.22); cx.lineWidth = d;
    const L = list.filter(c => c.p[0] < w / 2).sort((a, b) => a.p[1] - b.p[1]), R = list.filter(c => c.p[0] >= w / 2).sort((a, b) => a.p[1] - b.p[1]);
    for (const [side, arr] of [[0, L], [1, R]]) { let prev = -99; for (const c of arr) { const y = Math.max(c.p[1], prev + 34 * d); prev = y; const x = side ? w - 12 * d : 12 * d, xe = side ? w - 74 * d : 74 * d; cx.strokeStyle = c.col; cx.fillStyle = c.col; cx.beginPath(); cx.moveTo(c.p[0], c.p[1]); cx.lineTo(xe, y); cx.lineTo(x, y); cx.stroke(); cx.fillRect(c.p[0] - 2 * d, c.p[1] - 2 * d, 4 * d, 4 * d); cx.textAlign = side ? 'right' : 'left'; cx.font = F(d, 8.5, 600); cx.fillText(c.t.toUpperCase(), x, y - 5 * d); cx.font = F(d, 8.5); cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillText(c.s, x, y + 11 * d); cx.textAlign = 'left'; } }
  }
  function fallback(w, h, d) { cx.font = F(d, 9); cx.fillStyle = 'rgba(255,255,255,.6)'; cx.textAlign = 'center'; cx.fillText(ok ? 'LOADING FIGURE' : '3D FIGURE NOT AVAILABLE ON THIS PHONE', w / 2, h / 2); cx.textAlign = 'left'; }
  cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pit]; moved = false; });
  addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (Math.hypot(dx, dy) > 6) moved = true; yaw = drag[2] - dx * .6; if (e.pointerType === 'mouse') pit = clamp(drag[3] + dy * .3, -30, 50); });
  addEventListener('pointerup', e => { if (!drag) return; drag = null; if (moved || !cfg) return; if (cfg.kind === 'body' && res && e.target === cv) { const r = cv.getBoundingClientRect(), k = cv.width / r.width, n = Figure.pick(res.sol, res.cam, (e.clientX - r.left) * k, (e.clientY - r.top) * k, 16 * k); cfg.tap(BYN[n]); } else if (cfg.tap && e.target === cv) cfg.tap(); });
  addEventListener('pointercancel', () => drag = null);
  Figure.init('v2/body.bin').then(v => { ok = v; draw(performance.now()); if (v) thumbs.run(); }); requestAnimationFrame(frame);
  return { set, moveCols, setCols, cols, turn: () => { yaw += 180; } , get cfg() { return cfg; } };
})();
const thumbs = (() => { // still pictures of each move, drawn once when they scroll into view
  const cache = {}, io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); q.push(e.target); } run(); }, { rootMargin: '200px' }); let q = [], busy = false;
  function draw(el) {
    const id = el.dataset.th, ex = exOf(id); if (!ex) return; let c = cache[id];
    if (!c) { const mv = moveOf(ex) || MV.REST, f = Figure.fit(mv), w = 160, h = 145, cols = new Float32Array(92), sec = secOf(ex); for (const m of MUSCLES) cols.set(m.id === ex.muscle ? [1, .42, .08, 1] : sec.includes(m.id) ? [1, 1, .96, .4] : [1, 1, 1, 0], m.n * 4);
      const r = Figure.render({ w, h, lw: 2, pose: Figure.poseAt(mv, mv.neg ? .25 : mv.k.length > 1 ? .36 : 0), mv: { ...mv, floor: 0 }, cam: { yaw: f.yaw, pitch: f.pitch, at: f.at, r: Figure.fitR(f, w, h) }, cols, xray: .5 }); if (!r) return; c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(r.canvas, 0, 0); cache[id] = c; }
    const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); el.replaceChildren(k);
  }
  function run() { if (busy || !Figure.ready || !q.length) return; busy = true; requestAnimationFrame(() => { const s = performance.now(); while (q.length && performance.now() - s < 9) { const el = q.shift(); if (el.isConnected) draw(el); } busy = false; run(); }); }
  return { run, scan: r => { for (const el of r.querySelectorAll('[data-th]')) if (cache[el.dataset.th]) draw(el); else io.observe(el); } };
})();
const th = id => `<span class="th" data-th="${id}"></span>`;

/* ---------- small charts ---------- */
function lineChart(pts, fmt) { // pts: [{x: date, y, pr, s}]
  const W = 340, H = 150, l = 8, r = 42, t = 12, b = 20; if (pts.length < 2) return '';
  const x0 = +parseD(pts[0].x), x1 = +parseD(pts[pts.length - 1].x); let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)); if (hi === lo) { hi += 1; lo -= 1; }
  const X = p => l + (x1 === x0 ? .5 : (+parseD(p.x) - x0) / (x1 - x0)) * (W - l - r), Y = v => t + (1 - (v - lo) / (hi - lo)) * (H - t - b);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" data-chart role="img" aria-label="Progress over time">${pts.map(p => `<line x1="${X(p)}" x2="${X(p)}" y1="${Y(p.y)}" y2="${H - b}" stroke="var(--line)" stroke-width="1"/>`).join('')}
  ${[hi, lo].map(v => `<text class="tick" x="${W}" y="${Y(v) + 3}" text-anchor="end">${fmt(v)}</text>`).join('')}<path d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('')}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
  ${pts.map(p => `<rect x="${X(p) - 2.5}" y="${Y(p.y) - 2.5}" width="5" height="5" fill="${p.pr ? 'var(--acc)' : 'var(--ink)'}"/><rect data-tip="${esc(p.s)}" x="${X(p) - 12}" y="0" width="24" height="${H}" fill="transparent"/>`).join('')}
  <text class="tick" x="${l}" y="${H - 4}">${fmtShort(pts[0].x)}</text><text class="tick" x="${W - r}" y="${H - 4}" text-anchor="end">${fmtShort(pts[pts.length - 1].x)}</text></svg>`;
}
function radar(axes, now, then) {
  const W = 360, H = 270, cx = 180, cy = 138, R = 84, n = axes.length, P = (i, v) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  const poly = f => axes.map((_, i) => P(i, f(i)).map(v => v.toFixed(1)).join(',')).join(' '); const ha = then.some(v => v != null);
  // labels: spaced down each side so neighbours never touch
  const L = axes.map((_, i) => { const p = P(i, 1.13), c = Math.cos(-Math.PI / 2 + i / n * 2 * Math.PI), mid = Math.abs(c) < .02; return { i, x: p[0], y: p[1] + (mid ? (i ? 6 : -9) : 0), k: mid ? 'middle' : c > 0 ? 'start' : 'end' }; });
  for (const k of ['start', 'end']) { const g = L.filter(l => l.k === k).sort((a, b) => a.y - b.y), m = g.findIndex(l => l.y >= cy); for (let j = Math.max(1, m); j < g.length; j++) g[j].y = Math.max(g[j].y, g[j - 1].y + 13); for (let j = m - 2; j >= 0; j--) g[j].y = Math.min(g[j].y, g[j + 1].y - 13); }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength by muscle"><defs><pattern id="hx" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 2.5h5" stroke="var(--acc)" stroke-width="1.3"/></pattern></defs>
  ${[.2, .4, .6, .8, 1].map(k => `<polygon points="${poly(() => k)}" fill="none" stroke="var(--line)"/>`).join('')}${axes.map((_, i) => { const p = P(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${p[0]}" y2="${p[1]}" stroke="var(--line)"/>`; }).join('')}
  ${ha ? `<polygon points="${poly(i => (then[i] || 0) / 100)}" fill="none" stroke="var(--ink-3)" stroke-dasharray="2 3"/>` : ''}<polygon points="${poly(i => Math.max(.015, (now[i] || 0) / 100))}" fill="url(#hx)" stroke="var(--acc)" stroke-width="1.5"/>
  ${L.map(l => `<text class="tick" x="${l.x.toFixed(1)}" y="${(l.y + 3).toFixed(1)}" text-anchor="${l.k}" style="fill:var(--ink)">${esc(axes[l.i].name.replace('Hamstrings', 'Hams'))}<tspan style="fill:var(--ink-3)"> ${now[l.i] == null ? '–' : Math.round(now[l.i])}</tspan></text>`).join('')}</svg>`;
}

/* ---------- session (Today and any other day) ---------- */
function bars(ex, w, e) { // one bar per set: height = reps, solid = done, outline = what you did last time
  const pr = prOf(ex.id, w.id), last = lastSession(ex.id, w.id, w.date), done = e.sets, ref = last ? last.work : [], st = stepInfo(ex.step), mx = Math.max(ex.repMax, ...done.map(s => s.reps), ...ref.map(s => s.reps));
  const n = Math.max(done.length, ref.length || (st ? st.goal.sets : 0)); let o = '';
  for (let i = 0; i < Math.min(n, 9); i++) { const s = done[i], r = s ? s.reps : ref[i] ? ref[i].reps : st ? st.goal.reps : 8; o += `<i class="${s ? (s.warm ? 'w' : pr && beats(s, pr) ? 'pr' : '') : 't'}" style="height:${Math.round(6 + 20 * Math.min(1, r / mx))}px"></i>`; }
  return `<span class="bars" aria-hidden="true">${o}</span>`;
}
const stepper = (lab, id, val, ds = '') => `<div class="stp"><div class="lab">${lab}</div><div class="r"><button data-stp="-1" aria-label="Less">−</button><input data-in="${id}" ${ds} value="${esc(val)}" inputmode="decimal" autocomplete="off" aria-label="${esc(lab.replace(/<[^>]+>/g, ''))}"><button data-stp="1" aria-label="More">+</button></div></div>`;
const pkey = (w, ex) => w.id + '|' + ex.id;
const pendOf = (w, ex, e) => S.pend[pkey(w, ex)] ||= pendingDefault(ex, w, e);
function setEditor(ex, s, u, full) {
  const eff = db.settings.effort; const uBtn = `<button data-a="unit" data-ex="${ex.id}">${u}</button>`;
  return `<div class="edit">${full ? `<div class="steps">${stepper((ex.kind === 'bw' ? 'Added ' : 'Weight ') + uBtn, 'skg', num(toU(s.kg, u)), `data-s="${s.id}"`)}${stepper(isHold(ex) ? 'Seconds' : 'Reps', 'sreps', s.reps, `data-s="${s.id}"`)}</div>` : ''}
  ${eff !== 'off' ? `<div class="row"><span class="lab">${eff === 'RPE' ? 'RPE' : 'Reps left'}</span><div class="row sp" style="gap:5px;justify-content:flex-end">${effVals().map(v => `<button class="chip ${s.eff === v ? 'on' : ''}" style="min-width:38px;justify-content:center;padding:0 8px" data-a="eff" data-s="${s.id}" data-v="${v}">${eff !== 'RPE' && v >= 4 ? '4+' : v}</button>`).join('')}</div></div>` : ''}
  ${s.partials ? stepper('Partial reps', 'spart', s.partials, `data-s="${s.id}"`) : ''}
  ${(s.drops || []).map((d, i) => `<div class="steps">${stepper(`Drop ${i + 1} ${uBtn}`, 'dkg', num(toU(d.kg, u)), `data-s="${s.id}" data-i="${i}"`)}${stepper('Reps', 'dreps', d.reps, `data-s="${s.id}" data-i="${i}"`)}</div>`).join('')}
  <div class="row wrap" style="gap:6px">${isHold(ex) ? '' : `${s.partials ? '' : `<button class="chip" data-a="partials" data-s="${s.id}">+ Partials</button>`}<button class="chip" data-a="drop" data-s="${s.id}">+ Drop set</button>`}<button class="chip ${s.warm ? 'on' : ''}" data-a="warm" data-s="${s.id}">Warm-up</button><span class="sp"></span><button class="chip" style="color:var(--alert)" aria-label="Delete set" data-a="delset" data-s="${s.id}">✕</button></div></div>`;
}
function logPanel(w, e, ex) {
  const u = unitFor(ex), p = pendOf(w, ex, e), sug = suggestion(ex, w), pr = prOf(ex.id, w.id), st = stepInfo(ex.step), hold = isHold(ex); let k = 0;
  const work = e.sets.filter(s => !s.warm).length, last = lastSession(ex.id, w.id, w.date), want = last ? last.work.length : st ? st.goal.sets : 3, nx = w.entries.find((x, i) => i > w.entries.indexOf(e) && !x.sets.length) || w.entries.find(x => x !== e && !x.sets.length);
  const met = st && st.next && goalMet(ex, e.sets), up = met ? st.next : sug && sug.level && !e.sets.length ? sug.level : null;
  return `<div class="log"><div class="stage" data-stage style="height:${innerHeight < 700 ? 130 : 168}px"></div>
  ${up ? `<div class="lvl"><div class="sp"><span class="lab" style="color:inherit;opacity:.7">Goal met</span><br>Next step: ${esc(stepInfo(up).name)}</div><button class="btn acc sm" data-a="lvlup" data-ex="${ex.id}" data-v="${up}">Level up</button></div>` : sug ? `<p class="sug">${sug.text}</p>` : ''}
  ${last || pr ? `<div class="mono">${last ? `LAST ${esc(shortSets(ex, last.work, u))}<br>` : ''}${pr ? `BEST ${esc(fmtSet(ex, { kg: pr.kg, reps: pr.reps }, u))}` : ''}</div>` : ''}
  ${ex.notes ? `<p class="sug" style="font-style:italic">${esc(ex.notes)}</p>` : ''}
  <div class="steps ${ex.kind === 'bw' && !p.kg && !p.add ? 'one' : ''}">${ex.kind === 'bw' && !p.kg && !p.add ? '' : stepper(`${ex.kind === 'bw' ? 'Added' : 'Weight'} <button data-a="unit" data-ex="${ex.id}" aria-label="Switch between kg and lb">${u}</button>`, 'pkg', p.kg == null ? '' : num(toU(p.kg, u)))}${stepper(hold ? 'Seconds' : 'Reps', 'preps', p.reps == null ? '' : p.reps)}</div>
  <div class="row">${hold ? `<button class="btn" data-a="timer" style="min-width:104px"><span id="hold">${S.timer ? 'Stop' : 'Time it'}</span></button>` : ''}<button class="btn acc sp" data-a="log" style="min-height:50px;font-size:16px">Log ${p.warm ? 'warm-up' : `set ${work + 1}`}</button></div>
  ${e.sets.length ? `<div>${e.sets.map((s, i) => { const lab = s.warm ? 'W' : ++k, isPr = !s.warm && pr && beats(s, pr), sel = S.edit === s.id; return `<button class="set" data-a="edit" data-s="${s.id}" aria-expanded="${sel}"><span class="n">${lab}</span><span class="v sp">${esc(fmtSet(ex, s, u))}</span>${s.eff != null ? `<span class="tag">${effLabel(s.eff)}</span>` : ''}${isPr ? '<span class="tag pr">BEST</span>' : ''}</button>${sel ? setEditor(ex, s, u, S.editFull) : ''}`; }).reverse().join('')}</div>` : ''}
  <div class="row wrap" style="gap:6px"><button class="chip ${p.warm ? 'on' : ''}" data-a="pwarm">Warm-up</button>${ex.kind === 'bw' && !p.kg && !p.add ? '<button class="chip" data-a="addkg">+ Weight</button>' : ''}<button class="chip" data-a="exmenu" data-ex="${ex.id}">More</button><span class="sp"></span>${work >= want && nx ? `<button class="chip on" data-a="open" data-ex="${nx.ex}">Next: ${esc(db.exercises[nx.ex].name)}</button>` : ''}</div></div>`;
}
function suggested(w) { // exercises you did recently for this kind of day
  const ok = typeMuscles(w.type), have = new Set(w.entries.map(e => e.ex)), seen = new Map();
  for (const id in idx()) { const ex = db.exercises[id]; if (ex && ok.has(ex.muscle) && !have.has(id) && upTo(id) === id) { const s = idx()[id]; seen.set(id, s[s.length - 1].date); } }
  return [...seen].sort((a, b) => a[1] < b[1] ? 1 : -1).map(x => x[0]);
}
function sessionHtml(w, top = '') {
  const t = T[w.type], sm = wSummary(w), R = w.recId && db.recs[w.recId], sg = w.entries.length < 3 ? suggested(w).slice(0, 4) : [];
  return `${top}<div class="row" style="align-items:flex-start"><div class="sp"><div class="lab">${esc(dLabel(w.date))}${R ? ` · every ${DAYS_LONG[R.weekday]}` : ''}</div><h1 style="margin-top:7px">${t.name}</h1></div><button class="ib" data-a="wmenu" data-w="${w.id}" aria-label="Session options">${IC.more}</button></div>
  ${sm.sets ? `<div class="row mono" style="gap:14px"><span>${sm.sets} SET${sm.sets > 1 ? 'S' : ''}</span><span>${fmtVol(sm.vol).toUpperCase()}</span><span>${fmtDur(sm.dur).toUpperCase()}</span><span class="sp" style="text-align:right" id="since"></span></div>` : ''}
  <div class="xlist" data-w="${w.id}">${w.entries.map(e => { const ex = db.exercises[e.ex]; if (!ex) return ''; const op = S.open === ex.id, last = lastSession(ex.id, w.id, w.date), u = unitFor(ex), st = stepInfo(ex.step);
    return `<div class="xc ${op ? 'open' : ''}" data-ex="${ex.id}"><div class="xh"><span class="grip" data-grip role="button" aria-label="Drag to reorder ${esc(ex.name)}">${IC.grip}</span><button class="sp" data-a="open" data-ex="${ex.id}" aria-expanded="${op}" style="padding:10px 8px 10px 0"><div class="nm">${led(gc(ex))}<span>${esc(ex.name)}</span></div><div class="mono">${e.sets.length ? esc(shortSets(ex, e.sets, u)) : op ? M[ex.muscle].name.toUpperCase() : last ? 'LAST ' + esc(shortSets(ex, last.work, u)) : st ? `GOAL ${st.goal.sets} × ${st.goal.reps}${st.goal.hold ? 's' : ''}` : 'FIRST TIME'}</div></button><button data-a="open" data-ex="${ex.id}" tabindex="-1" aria-hidden="true" style="padding:12px 8px">${bars(ex, w, e)}</button></div>${op ? logPanel(w, e, ex) : ''}</div>`; }).join('')}</div>
  ${sg.length ? `<div class="lab" style="margin-top:4px">${w.entries.length ? 'You usually also do' : 'From your last sessions'}</div>${sg.map(id => { const ex = db.exercises[id], l = lastSession(id); return `<button class="ghost" data-a="addex" data-w="${w.id}" data-ex="${id}">${led(gc(ex))}<span class="sp">${esc(ex.name)}</span><span class="mono">${ago(l.date)}</span><span style="font-size:20px">+</span></button>`; }).join('')}` : ''}
  <div class="row"><button class="btn sp" data-a="pick" data-w="${w.id}">${IC.plus}Add exercise</button>${sm.sets && w.date === todayS() ? `<button class="btn ink sp" data-a="finish" data-w="${w.id}">${w.finishedAt ? 'Summary' : 'Finish'}</button>` : ''}</div>`;
}
function curW() { const v = S.stack[S.stack.length - 1]; if (v && v.v === 'w') return db.workouts[v.id]; if (!v && S.tab === 'today') return db.workouts[S.todayId]; return null; }
const curE = () => { const w = curW(); return w && w.entries.find(e => e.ex === S.open); };
const findSet = id => { const e = curE(); return e && e.sets.find(s => s.id === id); };
function stageForSession(w) {
  const ex = S.open && db.exercises[S.open]; if (!ex || !w || !w.entries.some(e => e.ex === ex.id)) return;
  stage.set({ key: 's' + ex.id, kind: 'move', mv: moveOf(ex) || MV.REST, cols: () => stage.moveCols(ex), label: 'How to do ' + ex.name, tap: () => push({ v: 'ex', id: ex.id }) });
}
// after reopening the app: the exercise in progress, else the next one without sets
function whereAmI(w) {
  const lt = e => Math.max(0, ...e.sets.map(s => s.t || 0)), cur = w.entries.filter(e => e.sets.length).sort((a, b) => lt(b) - lt(a))[0];
  if (cur && db.exercises[cur.ex]) { const l = lastSession(cur.ex, w.id, w.date), st = stepInfo(db.exercises[cur.ex].step); if (cur.sets.filter(x => !x.warm).length < (l ? l.work.length : st ? st.goal.sets : 3)) return cur; }
  return w.entries.find(e => !e.sets.length) || w.entries[0];
}
function viewToday() {
  const t = todayS(), items = (itemsBetween(t, t)[t] || []).filter(i => status(i) !== 'skipped'); const ids = items.map(i => { const w = materialize(i); refreshPlan(w); return w.id; });
  if (!ids.includes(S.todayId)) S.todayId = ids[0] || null; const w = db.workouts[S.todayId];
  const nudge = nudgeHtml();
  if (w) { if (S.open === null && !w.finishedAt && w.entries.length && !S.closed) { S.open = whereAmI(w).ex; } S.after = () => stageForSession(w);
    return nudge + sessionHtml(w, ids.length > 1 ? seg('todayw', w.id, ids.map(i => [i, T[db.workouts[i].type].name])) : ''); }
  S.after = () => stage.set({ key: 'rest', kind: 'move', mv: MV.REST, cols: () => stage.setCols(() => null), quiet: 1, label: 'Resting figure', pad: .94 });
  const up = nextItems(1)[0];
  return `${nudge}<div class="lab">${esc(fmtDate(t))}</div><h1>${Object.keys(idx()).length ? 'Rest day' : 'Ready'}</h1><div class="stage" data-stage style="height:min(46vh,400px)">${up ? `<div class="ov" style="left:12px;top:12px"><div class="lab">Next session</div><div class="lab" style="margin-top:4px"><b>${T[itType(up)].name} · ${dLabel(itDate(up))}</b></div></div>` : ''}</div>
  <div class="lab" style="margin-top:4px">Start a session</div><div class="row wrap">${TYPES.map(x => `<button class="chip" data-a="start" data-v="${x.id}">${led(x.c)}${x.name}</button>`).join('')}</div>`;
}
function nudgeHtml() {
  if (justUpgraded) return `<div class="lvl"><div class="sp">Your log moved to version 2. Nothing was deleted; the old copy is still on this phone.</div><button class="btn acc sm" data-a="okup">OK</button></div>`;
  const cw = db.workouts[S.todayId]; if (cw && hasSets(cw) && !cw.finishedAt) return ''; const n = Object.values(db.workouts).filter(hasSets).length, lb = db.settings.lastBackup; if (n >= 8 && (!lb || Date.now() - lb > 30 * 864e5) && !S.nob) return `<div class="panel row"><div class="sp" style="font-size:13.5px">${lb ? 'Your last backup is over a month old.' : 'You have no backup yet.'} Your log lives only on this phone.</div><button class="btn sm" data-a="export">Back up</button><button class="ib" style="width:30px" data-a="nob" aria-label="Not now">${IC.x}</button></div>`; return '';
}
function nextItems(n) { const t = todayS(), m = itemsBetween(addDays(t, 1), addDays(t, 28)); return Object.keys(m).sort().flatMap(d => m[d]).filter(i => status(i) !== 'skipped').slice(0, n); }

/* ---------- plan ---------- */
const itAttr = it => it.w ? `data-w="${it.w.id}"` : `data-r="${it.recId}" data-d="${it.date}"`;
const itemFrom = ds => ds.w ? { w: db.workouts[ds.w] } : { v: true, recId: ds.r, date: ds.d, type: db.recs[ds.r].type };
function wCard(it) { const t = T[itType(it)], st = status(it), n = planCount(it), sm = it.w ? wSummary(it.w) : null;
  return `<div class="wc" ${itAttr(it)}><span class="grip" data-pgrip role="button" aria-label="Drag to another day">${IC.grip}</span><button class="sp" data-a="openit" ${itAttr(it)} style="padding:11px 0"><div class="nm row" style="gap:7px">${led(t.c)}${t.name}</div><div class="mono" style="margin-top:3px">${st === 'done' ? `DONE · ${sm.sets} SETS · ${fmtVol(sm.vol).toUpperCase()}` : st === 'skipped' ? 'SKIPPED' : st === 'missed' ? 'NOT LOGGED' : n ? n + ' EXERCISES' : 'EMPTY'}${itRec(it) ? ' · WEEKLY' : ''}</div></button><button class="ib" data-a="itmenu" ${itAttr(it)} aria-label="Session options">${IC.more}</button></div>`; }
function viewPlan() {
  const [y, m] = S.month.split('-').map(Number), first = `${S.month}-01`, a = weekStartOf(first), rowsN = Math.ceil(((parseD(first) - parseD(a)) / 864e5 + new Date(y, m, 0).getDate()) / 7 - .01), b = addDays(a, rowsN * 7 - 1), its = itemsBetween(a, b), t = todayS(); let cells = '';
  for (let i = 0; i < 7; i++) cells += `<div class="lab">${DAYS[(db.settings.weekStart + i) % 7][0]}</div>`;
  for (let d = a; d <= b; d = addDays(d, 1)) cells += `<button class="day ${d.slice(0, 7) !== S.month ? 'o' : ''} ${d === t ? 't' : ''} ${d === S.day ? 's' : ''}" data-a="day" data-day="${d}" aria-label="${fmtDate(d)}">${+d.slice(8)}<u>${(its[d] || []).slice(0, 3).map(i => `<i class="${status(i)}" style="--c:${T[itType(i)].c}"></i>`).join('')}</u></button>`;
  const sel = its[S.day] || itemsBetween(S.day, S.day)[S.day] || [], nx = nextItems(6).filter(i => itDate(i) !== S.day).slice(0, 4);
  return `<div class="row"><h1 class="sp">${MONTHS[m - 1]} ${String(y).slice(2)}</h1>${S.month !== t.slice(0, 7) || S.day !== t ? '<button class="btn sm" data-a="gotoday">Today</button>' : ''}<button class="ib" data-a="mon" data-v="-1" aria-label="Previous month">${IC.left}</button><button class="ib" data-a="mon" data-v="1" aria-label="Next month">${IC.right}</button></div>
  <div class="panel" style="padding:8px 6px"><div class="cal">${cells}</div></div>
  <div class="row" style="margin-top:4px"><span class="lab sp"><b>${esc(dLabel(S.day))}</b></span><button class="btn sm" data-a="addw">${IC.plus}Add session</button></div>
  ${sel.map(wCard).join('') || '<p class="empty">Nothing planned. Drag a session here to move it, or add one.</p>'}
  ${nx.length ? `<div class="lab" style="margin-top:8px">Coming up</div>${nx.map(it => `<button class="row" style="min-height:44px;border-top:1px solid var(--div)" data-a="day" data-day="${itDate(it)}">${led(T[itType(it)].c)}<span class="sp" style="font-weight:550">${T[itType(it)].name}</span><span class="mono">${esc(dLabel(itDate(it)))}</span></button>`).join('')}` : ''}`;
}

/* ---------- moves ---------- */
const matchQ = (n, extra = '') => { const q = tokens(S.q || ''), t = tokens(n + ' ' + extra); return q.every(x => t.some(y => y.includes(x) || (x.length > 4 && lev(x, y) <= 1))); };
function filterChips() {
  return `<div class="chips"><button class="chip ${!S.g ? 'on' : ''}" data-a="fg" data-v="">All</button>${GROUPS.map(g => `<button class="chip ${S.g === g.id ? 'on' : ''}" data-a="fg" data-v="${g.id}">${led(g.c)}${g.name}</button>`).join('')}</div>${S.g ? `<div class="chips">${MUSCLES.filter(m => m.g === S.g).map(m => `<button class="chip ${S.m === m.id ? 'on' : ''}" data-a="fm" data-v="${m.id}">${m.name}</button>`).join('')}</div>` : ''}`;
}
const passM = mid => (!S.m || S.m === mid) && (!S.g || M[mid].g === S.g);
const exLine = (ex, a, right = '') => { const l = lastSession(ex.id), pr = prOf(ex.id); return `<button class="it" data-a="${a}" data-ex="${ex.id}">${th(ex.id)}<span class="sp"><span class="nm">${esc(ex.name)}</span><br><span class="mono">${pr ? 'BEST ' + esc(fmtSet(ex, { kg: pr.kg, reps: pr.reps })) + ' · ' + ago(l.date).toUpperCase() : esc(M[ex.muscle].name.toUpperCase())}</span></span>${right}</button>`; };
function movesList(a, have) {
  const right = id => a === 'addpick' ? `<span class="${have.has(id) ? 'mono' : 'dot'}" style="font-size:${have.has(id) ? 10 : 26}px;padding:0 8px">${have.has(id) ? 'ADDED' : '+'}</span>` : '';
  if (db.settings.mode === 'gym') {
    const all = Object.values(db.exercises).filter(ex => isGym(ex) && passM(ex.muscle) && (!S.q || matchQ(ex.name, M[ex.muscle].name)));
    return GROUPS.map(g => { const l = all.filter(e => M[e.muscle].g === g.id).sort((x, y) => (sessionsOf(y.id).length > 0) - (sessionsOf(x.id).length > 0) || MUSCLES.indexOf(M[x.muscle]) - MUSCLES.indexOf(M[y.muscle]) || x.name.localeCompare(y.name)); return l.length ? `<div class="panel"><div class="ph lab">${led(g.c)}${g.name}</div>${l.map(ex => exLine(ex, a, right(ex.id))).join('')}</div>` : ''; }).join('') + `<button class="btn full" data-a="newex">${IC.plus}New exercise</button>`;
  }
  return GROUPS.map(g => { const ls = LADDERS.filter(l => M[l.m].g === g.id && passM(l.m) && (!S.q || matchQ(l.name, M[l.m].name) || l.s.some(s => matchQ(s[0])))); return ls.length ? `<div class="panel"><div class="ph lab">${led(g.c)}${g.name}</div>${ls.map(l => {
    const c = curStep(l.id), sh = S.q ? l.s.findIndex(s => matchQ(s[0])) + 1 || c || 1 : c || 1, sid = l.id + ':' + sh, ex = exOf('c:' + sid);
    return `<button class="it" data-a="${a}" data-ex="${ex.id}">${th(ex.id)}<span class="sp"><span class="nm">${esc(l.s[sh - 1][0])}</span><br><span class="mono">${l.name !== l.s[sh - 1][0] ? esc(l.name.toUpperCase()) + ' · ' : ''}${esc(M[l.m].name.toUpperCase())}<br>${c || S.q ? `STEP ${sh}/${l.s.length}` : `${l.s.length} STEPS`}</span><span class="pips">${l.s.map((s, i) => `<i class="${i + 1 === c ? 'c' : i + 1 < c ? 'd' : ''}"></i>`).join('')}</span></span>${right(ex.id)}</button>`; }).join('')}</div>` : ''; }).join('') || '';
}
const modeSeg = () => seg('mode', db.settings.mode, [['gym', 'Gym'], ['cali', 'Calisthenics']]);
const searchBox = () => `<input type="search" data-in="q" placeholder="Search" value="${esc(S.q)}" aria-label="Search exercises" enterkeyhint="search">`;
const viewMoves = () => `<h1>Moves</h1>${modeSeg()}${searchBox()}${filterChips()}<div id="mlist" style="display:flex;flex-direction:column;gap:10px">${movesList('openex') || '<p class="empty">Nothing matches.</p>'}</div>`;

/* one page for every exercise: how it goes, what changed, your progress */
function viewEx(v) {
  const ex = exOf(v.id); if (!ex) return '<p class="empty">This exercise was deleted.</p>'; const st = stepInfo(ex.step), u = unitFor(ex), mv = moveOf(ex), pv = st && st.prev ? MV.C[st.prev] : null, sec = secOf(ex), c = st ? curStep(st.l.id) : 0, ses = sessionsOf(ex.id), pr = prOf(ex.id), w = db.workouts[S.todayId], inToday = w && w.entries.some(e => e.ex === ex.id);
  const prevEx = st && st.prev ? exOf('c:' + st.prev) : null, cmp = S.ghost && pv;
  S.after = () => stage.set({ key: 'x' + ex.id + (cmp ? 'g' : ''), kind: 'move', mv: mv || MV.REST, ghost: cmp ? pv : null, cols: () => stage.moveCols(ex), label: 'How to do ' + ex.name, pad: .8 });
  const bw = ex.kind === 'bw' && !ses.some(s => s.work.some(x => x.kg)), hold = isHold(ex); let best = null;
  const M_ = S.metric === 'vol' && !hold ? 'vol' : 'top', pts = ses.map(s => { const tp = topSet(s.work), y = M_ === 'vol' ? s.work.reduce((a, x) => a + (bw ? x.reps : setVol(ex, x, s.date)), 0) : bw ? tp.reps : toU(tp.kg, u), isB = !best || beats(tp, best); if (isB) best = tp; return { x: s.date, y, pr: isB, s: `${fmtShort(s.date)}: ${shortSets(ex, s.work, u)}` }; });
  return `<div class="top"><button class="ib" data-a="back" aria-label="Back">${IC.back}</button><span class="lab sp">${st ? `${esc(st.l.name)} · step ${st.i} of ${st.l.s.length}` : 'Gym'}</span><button class="ib" data-a="exmenu" data-ex="${ex.id}" aria-label="Exercise options">${IC.more}</button></div>
  <div class="stage" data-stage style="height:min(40vh,330px)"><div class="ov row" style="right:10px;top:10px">${pv ? `<button class="sbtn ${cmp ? 'on' : ''}" data-a="ghost" aria-pressed="${!!cmp}">Compare</button>` : ''}<button class="sbtn" data-a="turn">Turn</button></div>${cmp ? `<div class="ov lab" style="left:12px;top:14px;color:#7D9CFF">Blue: ${esc(prevEx.name)}</div>` : !mv ? '<div class="ov lab" style="left:12px;top:14px">Muscle worked</div>' : ''}</div>
  <div><h2>${esc(ex.name)}</h2><div class="row wrap mono" style="margin-top:6px;gap:6px 12px"><span class="row" style="gap:6px;color:var(--ink)">${led('var(--acc)')}${M[ex.muscle].name}</span>${sec.map(s => `<span>${M[s].name}</span>`).join('')}</div></div>
  ${st ? `<div class="stepbar" role="group" aria-label="Steps">${st.l.s.map((s, i) => `<button data-a="gostep" data-v="${st.l.id}:${i + 1}" class="${i + 1 === st.i ? 'on' : i + 1 < c ? 'd' : ''} ${i + 1 === c ? 'c' : ''}" aria-label="Step ${i + 1}: ${esc(s[0])}">${i + 1}</button>`).join('')}</div>
  <div class="panel"><div class="chg" ${st.prev ? '' : 'style="border-color:var(--ink)"'}><div class="lab">${st.prev ? `What changed from <b>${esc(prevEx.name)}</b>` : 'Step 1'}</div><p>${esc(st.diff)}</p></div></div>
  <div class="panel"><div class="lab">Form</div>${st.cues.map((q, i) => `<div class="cue"><span>${i + 1}</span>${esc(q)}</div>`).join('')}</div>
  <div class="panel row"><div class="sp"><div class="lab">Goal</div><div class="dot" style="font-size:34px;margin:6px 0 4px">${st.goal.sets}×${st.goal.reps}${st.goal.hold ? 's' : ''}</div><div class="sug">${st.next ? `Then move on to ${esc(stepInfo(st.next).name)}.` : 'Last step. After this, add weight or reps.'}</div></div>${stepDone(st.sid) ? '<span class="lab" style="color:var(--ok)">Reached</span>' : ''}</div>` : howTo(ex) ? `<div class="panel"><div class="lab">How to</div><p>${esc(howTo(ex))}</p></div>` : ''}
  <div class="row"><button class="btn acc sp" data-a="totoday" data-ex="${ex.id}" ${inToday ? 'disabled style="opacity:.5"' : ''}>${inToday ? 'In today’s session' : 'Add to today'}</button>${st ? `<button class="btn sp" data-a="mystep" data-v="${st.sid}">${c === st.i ? 'This is my step' : 'Set as my step'}</button>` : ''}</div>
  ${ses.length ? `<div class="panel"><div class="ph"><span class="lab sp">Progress</span>${!hold && pts.length > 1 ? `<button class="lab" style="padding:8px;margin:-8px" data-a="metric"><b>${M_ === 'vol' ? (bw ? 'Total reps' : 'Volume') : bw ? 'Best set' : 'Top weight'}</b> ⇄</button>` : ''}</div>${pts.length > 1 ? lineChart(pts, v => M_ === 'vol' && !bw ? fmtVol(v) : num(v.toFixed(1)) + (bw ? (hold ? 's' : '') : ' ' + u)) + '<div class="mono" id="tip" style="min-height:16px">TAP A POINT</div>' : ''}
  <div class="row" style="margin-top:8px;gap:20px"><div><div class="lab">Best</div><div class="dot" style="font-size:24px;margin-top:5px">${esc(fmtSet(ex, { kg: pr.kg, reps: pr.reps }, u).replace(' reps', ''))}</div></div><div><div class="lab">Sessions</div><div class="dot" style="font-size:24px;margin-top:5px">${ses.length}</div></div></div></div>
  <div class="panel"><div class="lab">History</div>${ses.slice(-6).reverse().map(s => `<div class="row" style="border-top:1px solid var(--div);padding:8px 0;gap:12px"><span class="mono" style="width:52px">${fmtShort(s.date)}</span><span class="sp" style="font-size:14px">${esc(shortSets(ex, s.work, u))}</span></div>`).join('')}</div>` : ''}
  <div class="panel"><div class="lab">Notes</div><textarea data-in="notes" data-ex="${ex.id}" rows="2" placeholder="Seat height, grip, anything to remember">${esc(ex.notes)}</textarea></div>`;
}

/* ---------- body ---------- */
const LAYERS = [['level', 'Level'], ['volume', '7 days'], ['rest', 'Recency']];
function viewBody() {
  const t = todayS(), rep = muscleReport(), L = db.settings.layer, hid = db.settings.hidden, lag = rep ? rep.lag : [], sel = S.sel && M[S.sel], sx = sel && rep && rep.by[sel.id];
  const val = m => { if (!rep) return 0; const x = rep.by[m.id]; return L === 'level' ? (x.lv == null ? 0 : .10 + .9 * x.lv / 100) : L === 'volume' ? Math.min(1, (x.last7.main + x.last7.help * .5) / TARGET) : x.ago == null ? 0 : Math.max(0, 1 - x.ago / 10); };
  const txt = m => { const x = rep.by[m.id]; return L === 'level' ? (x.lv == null ? 'NO DATA' : Math.round(x.lv) + '/100') : L === 'volume' ? num(x.last7.main + x.last7.help * .5) + ' SETS' : x.ago == null ? 'NEVER' : x.ago === 0 ? 'TODAY' : x.ago + ' DAYS'; };
  S.after = () => stage.set({ key: 'body', kind: 'body', label: 'Your muscles', cols: () => stage.setCols(m => { const isLag = lag.some(l => l.m.id === m.id); if (S.sel === m.id) return [.45, .60, 1, 1]; return isLag ? [1, .38, .06, .34 + .5 * val(m)] : [1, 1, .96, val(m)]; }),
    calls: [...lag.map(l => ({ n: l.m.n, t: l.m.name, s: txt(l.m), col: S.sel === l.m.id ? '#8FA8FF' : '#FF7A1A' })), ...(sel && rep && !lag.some(l => l.m.id === sel.id) ? [{ n: sel.n, t: sel.name, s: txt(sel), col: '#8FA8FF' }] : [])], tap: m => { S.sel = m && S.sel !== m.id ? m.id : null; render(); } });
  const now = scoresAt(t), then = scoresAt(addDays(t, -28)), gm = db.settings.radarMode === 'groups', ax = gm ? RADAR_ORDER.map(g => G[g]) : MUSCLES.filter(m => !hid.includes(m.id)), st = stats(), bw = db.bw.slice().sort((a, b) => a.date < b.date ? -1 : 1), u = db.settings.unit;
  const wk = setsBetween(addDays(t, -6), t), grp = GROUPS.map(g => ({ g, n: MUSCLES.filter(m => m.g === g.id).reduce((a, m) => a + ((wk[m.id] || {}).main || 0), 0) })), mxg = Math.max(1, ...grp.map(x => x.n));
  const fun = THINGS.filter(x => st.vol >= x[2]).pop();
  return `<div class="row"><h1 class="sp">Body</h1><button class="ib" data-a="settings" aria-label="Settings">${IC.gear}</button></div>${seg('layer', L, LAYERS)}
  <div class="stage" data-stage style="height:min(60vh,520px)"><div class="ov row" style="right:10px;bottom:10px"><button class="sbtn" data-a="turn">${'Front / back'}</button></div><div class="ov lab" style="left:12px;top:14px">${!rep ? '' : { level: 'Brighter = stronger', volume: `Brighter = more sets (full at ${TARGET})`, rest: 'Brighter = trained recently' }[L]}</div>${rep ? '' : '<div class="ov lab" style="left:12px;top:14px">Log a session to light it up</div>'}</div>
  ${sx ? `<div class="panel"><div class="ph"><span style="font-weight:600;font-size:17px" class="sp row">${led(G[sel.g].c)}${sel.name}</span><button class="ib" style="margin:-10px" data-a="unsel" aria-label="Close">${IC.x}</button></div><div class="stat"><div><div class="lab">Level</div><div class="dot">${sx.lv == null ? '–' : Math.round(sx.lv)}</div></div><div><div class="lab">Sets / week</div><div class="dot">${num(sx.wk.toFixed(1))}</div></div><div><div class="lab">Trained</div><div class="dot">${sx.ago == null ? '–' : sx.ago === 0 ? 'now' : sx.ago + 'd'}</div></div></div><p class="sug" style="margin:9px 0">${sx.lv == null ? 'No exercise with this as its main muscle yet.' : tierName(sx.lv) + '.'} Last 7 days: ${sx.last7.main} direct sets, ${sx.last7.help} where it helped.</p><button class="btn full" data-a="findm" data-v="${sel.id}">Exercises for ${sel.name.toLowerCase()}</button></div>` : rep ? '<p class="empty" style="text-align:center">Tap a muscle. Drag to turn.</p>' : ''}
  ${lag.length ? `<div class="panel"><div class="ph"><span class="lab"><b>What is lacking</b></span><i class="hatch"></i></div>${lag.map(l => `<div class="lagr"><div class="sp"><b style="font-weight:600">${l.m.name}</b><div class="sug">${esc(l.why[0].toUpperCase() + l.why.slice(1))}</div></div><button class="btn sm" data-a="findm" data-v="${l.m.id}">Find a move</button></div>`).join('')}</div>` : ''}
  <div class="panel"><div class="ph"><span class="lab sp">Strength map</span><span class="mono">– – 4 WEEKS AGO</span></div>${seg('radar', db.settings.radarMode, [['groups', 'Groups'], ['muscles', 'Muscles']])}${radar(ax, ax.map(a => (gm ? now.g : now.m)[a.id]), ax.map(a => (gm ? then.g : then.m)[a.id]))}${gm ? '' : '<button class="btn sm full" data-a="axes">Choose muscles</button>'}${bw.length ? '' : '<p class="sug">Add your bodyweight below so lifts can be scored against it.</p>'}</div>
  <div class="panel"><div class="ph lab">Sets, last 7 days</div>${grp.map(x => `<div class="row" style="min-height:26px"><span class="mono" style="width:86px">${x.g.name.toUpperCase()}</span><span class="sp row" style="gap:2px">${Array.from({ length: Math.min(40, x.n) }, () => `<i style="width:4px;height:14px;background:${x.g.c}"></i>`).join('')}</span><span class="mono" style="color:var(--ink)">${x.n}</span></div>`).join('')}</div>
  <div class="stat"><div><div class="lab">Sessions</div><div class="dot">${st.done}</div></div><div><div class="lab">Week streak</div><div class="dot">${st.streak}</div></div><div><div class="lab">Bests this month</div><div class="dot">${st.prs}</div></div><div><div class="lab">Lifted</div><div class="dot" style="font-size:19px">${fmtVol(st.vol)}</div></div><div><div class="lab">Time</div><div class="dot" style="font-size:19px">${fmtDur(st.time)}</div></div><div><div class="lab">Plan kept</div><div class="dot">${st.planned ? Math.round(st.hit / st.planned * 100) + '%' : '–'}</div></div></div>
  ${fun ? `<p class="mono" style="text-align:center">THAT IS ${num((st.vol / fun[2]).toFixed(1))} × ${esc(fun[1].toUpperCase())}</p>` : ''}${st.improved ? `<p class="sug" style="text-align:center">Biggest jump this month: <b>${esc(st.improved.ex.name)}</b>, +${Math.round(st.improved.pct * 100)}%</p>` : ''}
  <div class="panel"><div class="ph"><span class="lab sp">Bodyweight</span><button class="btn sm" data-a="bw">${bw.length ? 'Update' : 'Add'}</button></div>${bw.length ? `<div class="dot" style="font-size:30px">${num(toU(bw[bw.length - 1].kg, u))} ${u}</div>${lineChart(bw.slice(-40).map(b => ({ x: b.date, y: toU(b.kg, u), s: '' })), v => num(v))}` : ''}</div>`;
}

/* ---------- finished session ---------- */
function viewDone(v) {
  const w = db.workouts[v.id]; if (!w) return ''; const sm = wSummary(w), prs = wPRs(w), prev = Object.values(db.workouts).filter(x => x.type === w.type && x.id !== w.id && x.date <= w.date && hasWork(x)).sort((a, b) => a.date < b.date ? 1 : -1)[0], pv = prev && wSummary(prev);
  const main = {}, help = {}; for (const e of w.entries) { const ex = db.exercises[e.ex], n = e.sets.filter(s => !s.warm).length; if (!ex || !n) continue; main[ex.muscle] = (main[ex.muscle] || 0) + n; for (const m of secOf(ex)) help[m] = (help[m] || 0) + n; } const mx = Math.max(1, ...Object.values(main));
  S.after = () => stage.set({ key: 'done' + w.id, kind: 'body', label: 'Muscles you trained', cols: () => stage.setCols(m => main[m.id] ? [1, .42, .08, .45 + .55 * main[m.id] / mx] : help[m.id] ? [1, 1, .96, .32] : null), calls: Object.entries(main).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => ({ n: M[id].n, t: M[id].name, s: n + ' SETS', col: '#FF7A1A' })), tap() {} });
  const ups = w.entries.map(e => db.exercises[e.ex]).filter((ex, i) => ex && stepInfo(ex.step) && stepInfo(ex.step).next && goalMet(ex, w.entries[i].sets) && !db.next[ex.id]);
  return `<div class="top"><button class="ib" data-a="back" aria-label="Back">${IC.back}</button><span class="lab sp">${esc(dLabel(w.date))}</span></div><h1>${T[w.type].name} done</h1><div class="stage" data-stage style="height:min(48vh,420px)"></div>
  <div class="stat"><div><div class="lab">Sets</div><div class="dot">${sm.sets}</div></div><div><div class="lab">Time</div><div class="dot">${fmtDur(sm.dur)}</div></div><div><div class="lab">Lifted</div><div class="dot" style="font-size:19px">${fmtVol(sm.vol)}</div></div></div>
  ${pv && pv.vol && sm.vol > pv.vol * 1.005 ? `<p class="sug" style="text-align:center">+${Math.round((sm.vol / pv.vol - 1) * 100) || 1}% weight moved compared with your last ${T[w.type].name.toLowerCase()} session.</p>` : ''}
  ${ups.map(ex => { const s = stepInfo(ex.step); return `<div class="lvl"><div class="sp"><span class="lab" style="color:inherit;opacity:.7">${esc(ex.name)}: goal met</span><br>Next time: ${esc(stepInfo(s.next).name)}</div><button class="btn acc sm" data-a="lvlup" data-ex="${ex.id}" data-v="${s.next}">Level up</button></div>`; }).join('')}
  ${prs.length ? `<div class="panel"><div class="lab">New bests</div>${prs.map(p => `<div class="row" style="min-height:38px;border-top:1px solid var(--div)"><span class="sp" style="font-weight:550">${esc(p.ex.name)}</span><span class="mono" style="color:var(--acc)">${esc(fmtSet(p.ex, { kg: p.set.kg, reps: p.set.reps }))}</span></div>`).join('')}</div>` : ''}<button class="btn full" data-a="back">Close</button>`;
}

/* ---------- sheets ---------- */
function sheet(o) { S.sheet = o; S.fresh = true; render(); }
function closeSheet(r = true) { S.sheet = null; S.fns = []; if (r) render(); }
function menu(title, items) { S.fns = items.map(i => i[1]); sheet({ title, body: () => `<div class="menu">${items.map((i, k) => `<button class="mi ${i[2] || ''}" data-a="fn" data-v="${k}">${esc(i[0])}</button>`).join('')}</div>` }); }
function scoped(it, title, fn) { if (!itRec(it)) return fn('one'); menu(title, [['Only this session', () => fn('one')], ['This and all future ones', () => fn('all')]]); }
const typeGrid = (a, extra = '') => `<div class="row wrap">${TYPES.map(x => `<button class="chip" data-a="${a}" data-v="${x.id}" ${extra}>${led(x.c)}${x.name}</button>`).join('')}</div>`;
function itemMenu(it) {
  const w = it.w, items = [['Change type', () => scoped(it, 'Change which sessions?', sc => sheet({ title: 'Change type', body: () => (S.pickType = id => doIt(`Changed to ${T[id].name}`, () => changeType(it, id, sc)), typeGrid('ptype')) }))],
    ['Move to another day', () => { S.mvIt = it; sheet({ title: 'Move to', body: () => `<input type="date" id="mvd" value="${itDate(it)}"><button class="btn acc full" data-a="mvgo">Move</button>` }); }]];
  if (!itRec(it)) items.push([`Repeat every ${DAYS_LONG[dow(itDate(it))]}`, () => doIt(`Repeats every ${DAYS_LONG[dow(itDate(it))]}`, () => makeRecurring(it))]);
  else items.push(['Stop repeating after this', () => doIt('Stopped repeating', () => { const R = itRec(it), x = materialize(it); R.end = x.date; for (const o of Object.values(db.workouts)) if (o.recId === R.id && o.date > x.date && !hasSets(o)) delete db.workouts[o.id]; })]);
  if (!w || !hasSets(w)) items.push([w && w.status === 'skipped' ? 'Do not skip' : 'Skip', () => doIt('Updated', () => { const x = materialize(it); x.status = x.status === 'skipped' ? 'planned' : 'skipped'; })]);
  if (w && hasSets(w)) items.push(['See summary', () => push({ v: 'done', id: w.id })]);
  items.push(['Delete', () => scoped(it, 'Delete which sessions?', sc => doIt('Session deleted', () => { deleteItem(it, sc); if (S.stack.length) S.stack = []; })), 'bad']); menu(`${T[itType(it)].name}, ${dLabel(itDate(it))}`, items);
}
function pickSheet(w) { S.pickW = w.id; S.q = ''; S.g = null; S.m = null; const ok = typeMuscles(w.type); if (T[w.type].groups.length === 1) S.g = T[w.type].groups[0];
  sheet({ title: 'Add exercise', tall: 1, keep: 1, body: () => { const x = db.workouts[S.pickW], have = new Set(x.entries.map(e => e.ex)), sg = !S.q && !S.g ? suggested(x).slice(0, 5) : []; return `${modeSeg()}${searchBox()}${filterChips()}<div id="mlist" style="display:flex;flex-direction:column;gap:10px">${sg.length ? `<div class="panel"><div class="ph lab">Recent for ${T[x.type].name.toLowerCase()}</div>${sg.map(id => exLine(db.exercises[id], 'addpick', '<span class="dot" style="font-size:26px;padding:0 8px">+</span>')).join('')}</div>` : ''}${movesList('addpick', have) || '<p class="empty">Nothing matches.</p>'}</div>`; } }); }
function exForm(ex, name = '') {
  const e = ex || { name, muscle: S.m || (S.g ? MUSCLES.find(m => m.g === S.g).id : 'midchest'), kind: 'w', repMin: 8, repMax: 12, inc: 2.5 }; S.form = { ...e };
  sheet({ title: ex ? 'Edit exercise' : 'New exercise', body: () => `${ex && ex.step ? '' : `<input data-in="fname" placeholder="Name" value="${esc(S.form.name)}"><div id="dup">${dupHtml(ex)}</div><div class="lab">Main muscle</div><select data-in="fmus">${GROUPS.map(g => `<optgroup label="${g.name}">${MUSCLES.filter(m => m.g === g.id).map(m => `<option value="${m.id}" ${m.id === S.form.muscle ? 'selected' : ''}>${m.name}</option>`).join('')}</optgroup>`).join('')}</select>`}
  ${ex ? '' : seg('fkind', S.form.kind, [['w', 'Weights'], ['bw', 'Bodyweight']])}<div class="steps">${stepper('Reps from', 'fmin', S.form.repMin)}${stepper('Reps to', 'fmax', S.form.repMax)}</div>${stepper('Weight goes up by (kg)', 'finc', S.form.inc)}<button class="btn acc full" data-a="saveex" data-ex="${ex ? ex.id : ''}">Save</button>` });
}
function dupHtml(ex) { const n = (S.form.name || '').trim(); if (n.length < 3) return ''; const d = dupCheck(n, ex && ex.id), x = d.exact || d.near; if (!x) return ''; return `<div class="lvl"><div class="sp">${d.exact ? 'You already have' : 'Looks like'} <b>${esc(x.name)}</b>${d.exact ? '' : '. Is it the same?'}</div><button class="btn acc sm" data-a="usedup" data-ex="${x.id}">Use it</button></div>`; }
function settingsSheet() {
  sheet({ title: 'Settings', body: () => { const s = db.settings, r = (l, h) => `<div><div class="lab" style="margin:4px 0 6px">${l}</div>${h}</div>`; return `${r('Look', seg('set', s.theme, [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]).replaceAll('data-a="set"', 'data-a="set" data-k="theme"'))}${r('Weights in', seg('set', s.unit, [['kg', 'kg'], ['lb', 'lb']]).replaceAll('data-a="set"', 'data-a="set" data-k="unit"'))}${r('Effort after each set', seg('set', s.effort, [['RIR', 'Reps left'], ['RPE', 'RPE'], ['off', 'Off']]).replaceAll('data-a="set"', 'data-a="set" data-k="effort"'))}${r('Week starts on', seg('set', String(s.weekStart), [['1', 'Monday'], ['0', 'Sunday']]).replaceAll('data-a="set"', 'data-a="set" data-k="weekStart"'))}
  ${r('Backup', `<div class="row"><button class="btn sp" data-a="export">Save a backup</button><button class="btn sp" data-a="import">Restore</button></div><p class="sug" style="margin-top:8px">${s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString() + '.' : 'No backup yet.'} Everything is stored only on this phone.</p>`)}<p class="mono" style="text-align:center">OVERLOAD 2.0</p>`; } });
}
const sheetHtml = () => { const s = S.sheet; if (!s) return ''; return `<div class="veil ${S.fresh ? 'fresh' : ''}" data-a="veil"><div class="sheet ${s.tall ? 'tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(s.title)}"><div class="row"><h2 class="sp" style="padding-left:2px">${esc(s.title)}</h2><button class="ib" data-a="close" aria-label="Close">${IC.x}</button></div>${s.body()}</div></div>`; };

/* ---------- render ---------- */
const vkey = () => { const v = S.stack[S.stack.length - 1]; return v ? v.v + v.id : S.tab; };
function push(v) { S.sheet = null; S.stack.push(v); S.scroll[v.v + v.id] = 0; try { history.pushState({ n: S.stack.length }, ''); } catch (e) { } render(); }
function pop() { S.stack.pop(); render(); }
function render() {
  const k = vkey(), old = $('.scr'); if (old && S._k) S.scroll[S._k] = old.scrollTop; const os = $('.sheet'), ss = os && !S.fresh ? os.scrollTop : 0; const v = S.stack[S.stack.length - 1]; S.after = null;
  const html = v ? { w: () => { const w = db.workouts[v.id]; if (!w) return ''; S.after = () => stageForSession(w); return sessionHtml(w, `<div class="top"><button class="ib" data-a="back" aria-label="Back">${IC.back}</button><span class="lab sp">Plan</span></div>`); }, ex: () => viewEx(v), done: () => viewDone(v) }[v.v]() : { today: viewToday, plan: viewPlan, moves: viewMoves, body: viewBody }[S.tab]();
  app.innerHTML = `<main class="scr">${html}</main><nav class="nav">${[['today', 'TODAY'], ['plan', 'PLAN'], ['moves', 'MOVES'], ['body', 'BODY']].map(([id, l]) => `<button data-a="tab" data-v="${id}" class="${S.tab === id ? 'on' : ''}" ${S.tab === id ? 'aria-current="page"' : ''}><i></i>${l}</button>`).join('')}</nav>${sheetHtml()}`;
  S._k = k; $('.scr').scrollTop = S.scroll[k] || 0; if (ss) $('.sheet').scrollTop = ss; S.fresh = false; if (S.after) S.after(); thumbs.scan(app); tick(); wake();
}
function theme() { const d = db.settings.theme === 'dark' || (db.settings.theme === 'system' && matchMedia('(prefers-color-scheme:dark)').matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; $('meta[name=theme-color]').content = d ? '#0D0D0E' : '#E7E6E1'; }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
function tick() { // passive: time since the last set, and the hold stopwatch
  const h = $('#hold'); if (h && S.timer) { const s = Math.floor((Date.now() - S.timer) / 1000); h.textContent = 'Stop ' + s + 's'; }
  const el = $('#since'), w = curW(); if (el && w) { const ts = w.entries.flatMap(e => e.sets.map(s => s.t || 0)), m = Math.max(0, ...ts), s = Math.floor((Date.now() - m) / 1000); el.textContent = m && s < 1800 && !w.finishedAt ? `LAST SET ${Math.floor(s / 60)}:${pad(s % 60)}` : ''; }
}
setInterval(tick, 500);
let wl = null, wlb = false;
async function wake() { const w = curW(), on = !!w && w.date === todayS() && hasSets(w) && !w.finishedAt && document.visibilityState === 'visible'; if (!('wakeLock' in navigator) || wlb) return; wlb = true; try { if (on && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } else if (!on && wl) { await wl.release(); wl = null; } } catch (e) { wl = null; } wlb = false; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); if (S._d !== todayS()) { S._d = todayS(); S.day = S._d; S.month = S._d.slice(0, 7); render(); } } }); S._d = todayS();

/* a new best: a sweep of data across the screen (a single pass, no flashing) */
function boom(big, small) {
  if (navigator.vibrate) navigator.vibrate([20, 40, 60]); const c = document.createElement('canvas'); c.className = 'boom'; document.body.append(c); const d = Math.min(2, devicePixelRatio || 1), W = c.width = innerWidth * d, H = c.height = innerHeight * d; c.style.cssText = 'width:100vw;height:100vh'; const x = c.getContext('2d'), t0 = performance.now(), n = 90, rnd = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random()]), T_ = 1700;
  (function f(now) { const u = (now - t0) / T_; if (u >= 1) { c.remove(); return; } x.clearRect(0, 0, W, H); const a = Math.min(1, u * 7) * Math.min(1, (1 - u) * 5), bh = 170 * d, y = H * .36; x.globalAlpha = a; x.fillStyle = '#000'; x.fillRect(0, y, W, bh);
    x.save(); x.beginPath(); x.rect(0, y, W, bh); x.clip(); if (!reduce) rnd.forEach(([p, w, s], i) => { const X = ((p + u * (.25 + s * .9)) % 1) * W; x.fillStyle = i % 9 ? 'rgba(255,255,255,' + (.10 + .35 * w) + ')' : '#FF7A1A'; x.fillRect(X, i % 3 ? y : y + bh * .74, (1 + w * w * 9) * d, bh); }); x.restore();
    x.fillStyle = '#000'; const tw = Math.min(W * .86, 330 * d); x.fillRect((W - tw) / 2, y + 42 * d, tw, 86 * d); x.textAlign = 'center'; x.fillStyle = '#FF7A1A'; x.font = `600 ${10 * d}px Mono`; x.fillText(small.toUpperCase(), W / 2, y + 64 * d); x.fillStyle = '#fff'; let fs = 40 * d; x.font = `800 ${fs}px Dot`; while (x.measureText(big).width > tw * .94 && fs > 14 * d) { fs -= 2 * d; x.font = `800 ${fs}px Dot`; } x.fillText(big, W / 2, y + 108 * d); x.globalAlpha = 1; requestAnimationFrame(f); })(t0);
}

/* ---------- actions ---------- */
function addEx(w, id) { let ex = db.exercises[id]; if (!ex && id.startsWith('c:')) ex = ensureStep(id.slice(2)); if (!ex || w.entries.some(e => e.ex === ex.id)) return null; for (const k in db.next) if (k === ex.id) delete db.next[k]; w.entries.push({ ex: ex.id, sets: [] }); w.custom = true; w.status = 'planned'; return ex; }
function startToday(type) { const t = todayS(), w = newWorkout(t, type, null); w.entries = templateEntries(type, null, t, w.id); S.todayId = w.id; S.open = null; S.closed = false; return w; }
const num0 = s => { const v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? null : v; };
const touch = () => { const w = curW(); if (w) w.custom = true; save(); };
const A = {
  tab: d => { if (S.tab === d.v && !S.stack.length) { const s = $('.scr'); s.scrollTo({ top: 0, behavior: 'smooth' }); return; } S.stack = []; S.tab = d.v; S.edit = null; if (d.v === 'today' || d.v === 'plan') { S.q = ''; } render(); },
  back: pop, close: () => closeSheet(), veil: (d, el, e) => { if (e.target === el) closeSheet(); }, fn: d => { const f = S.fns[d.v]; S.sheet = null; f(); if (!S.sheet) render(); },
  okup: () => { justUpgraded = false; save(); render(); }, nob: () => { S.nob = true; render(); },
  todayw: d => { S.todayId = d.v; S.open = null; S.closed = false; render(); }, start: d => { startToday(d.v); save(); render(); },
  open: d => { const same = S.open === d.ex; S.open = same ? '' : d.ex; S.closed = same; S.edit = null; S.timer = null; render(); if (!same) { const c = $(`.xc[data-ex="${CSS.escape(d.ex)}"]`); if (c) c.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); } },
  log: () => {
    const w = curW(), e = curE(), ex = db.exercises[S.open], p = pendOf(w, ex, e); if (S.timer) { p.reps = Math.round((Date.now() - S.timer) / 1000); S.timer = null; }
    if (p.kg == null) { const i = $('[data-in=pkg]'); i.focus(); toast('Enter the weight first'); return; } if (!p.reps || p.reps < 1) { toast(isHold(ex) ? 'Enter the seconds first' : 'Enter the reps first'); return; }
    const pr = prOf(ex.id, w.id), done = topSet(e.sets.filter(s => !s.warm)), met0 = goalMet(ex, e.sets), s = { id: uid(), kg: p.kg, reps: Math.round(p.reps), t: Date.now() }; if (p.warm) s.warm = true; e.sets.push(s); w.custom = true; w.status = 'planned'; w.finishedAt = null; delete S.pend[pkey(w, ex)]; if (p.add) pendOf(w, ex, e).add = true; S.edit = s.id; S.editFull = false; save(); render();
    if (!s.warm && pr && beats(s, pr) && (!done || !beats(done, pr))) boom(fmtSet(ex, s).replace(' reps', ' REPS'), 'New best · ' + ex.name); else if (!met0 && goalMet(ex, e.sets) && stepInfo(ex.step).next) boom('GOAL MET', ex.name); else if (navigator.vibrate) navigator.vibrate(12);
  },
  edit: d => { if (S.edit === d.s && S.editFull) S.edit = null; else { S.edit = d.s; S.editFull = true; } render(); },
  eff: d => { const s = findSet(d.s); s.eff = s.eff === +d.v ? undefined : +d.v; save(); render(); }, partials: d => { findSet(d.s).partials = 2; save(); render(); },
  drop: d => { const s = findSet(d.s), ex = db.exercises[S.open], u = unitFor(ex), l = (s.drops || []).slice(-1)[0] || s, st = stepFor(ex, u); (s.drops ||= []).push({ kg: ex.kind === 'bw' && l.kg <= 0 ? 0 : fromU(Math.max(0, Math.round(toU(l.kg, u) * .75 / st) * st), u), reps: l.reps }); save(); render(); },
  warm: d => { const s = findSet(d.s); if (s.warm) delete s.warm; else s.warm = true; save(); render(); }, delset: d => doIt('Set deleted', () => { const e = curE(); e.sets = e.sets.filter(s => s.id !== d.s); S.edit = null; }),
  unit: d => { const ex = db.exercises[d.ex]; ex.unit = unitFor(ex) === 'kg' ? 'lb' : 'kg'; save(); render(); }, pwarm: () => { const w = curW(), p = pendOf(w, db.exercises[S.open], curE()); p.warm = !p.warm; render(); }, addkg: () => { pendOf(curW(), db.exercises[S.open], curE()).add = true; render(); },
  timer: () => { if (S.timer) { const p = pendOf(curW(), db.exercises[S.open], curE()); p.reps = Math.max(1, Math.round((Date.now() - S.timer) / 1000)); S.timer = null; } else S.timer = Date.now(); render(); },
  addex: d => { const w = db.workouts[d.w]; const ex = addEx(w, d.ex); if (ex) { save(); render(); } }, pick: d => pickSheet(db.workouts[d.w]),
  addpick: d => { const w = db.workouts[S.pickW], had = w.entries.length, ex = addEx(w, d.ex); if (!ex) { toast('Already in this session'); return; } save(); if (!had) { S.open = ex.id; } render(); toast(`${ex.name} added`); },
  finish: d => { const w = db.workouts[d.w]; if (!w.finishedAt) { w.finishedAt = Date.now(); save(); } S.open = ''; S.closed = true; push({ v: 'done', id: w.id }); },
  wmenu: d => itemMenu({ w: db.workouts[d.w] }), itmenu: d => itemMenu(itemFrom(d)), ptype: d => { S.sheet = null; S.pickType(d.v); },
  mvgo: () => { const v = $('#mvd').value, it = S.mvIt; if (!v) return; S.sheet = null; scoped(it, 'Move which sessions?', sc => { doIt(`Moved to ${fmtDate(v)}`, () => reschedule(it, v, sc)); S.day = v; S.month = v.slice(0, 7); render(); }); },
  openit: d => { const it = itemFrom(d), w = materialize(it); refreshPlan(w); save(); if (w.date === todayS()) { S.todayId = w.id; S.tab = 'today'; S.open = null; S.closed = false; render(); } else { S.open = ''; push({ v: 'w', id: w.id }); } },
  day: d => { S.day = d.day; S.month = d.day.slice(0, 7); render(); }, mon: d => { const [y, m] = S.month.split('-').map(Number); S.month = ymd(new Date(y, m - 1 + +d.v, 1)).slice(0, 7); render(); }, gotoday: () => { S.day = todayS(); S.month = S.day.slice(0, 7); render(); },
  addw: () => { S.rep = S.rep !== false; sheet({ title: fmtDate(S.day), body: () => `${typeGrid('newtype')}<button class="btn full ${S.rep ? 'ink' : ''}" data-a="reptog" aria-pressed="${S.rep}">${IC.rep}${S.rep ? `Repeats every ${DAYS_LONG[dow(S.day)]}` : 'Only this day'}</button><p class="sug">Pick a type. Its exercises are copied from your last session of that type.</p>` }); }, reptog: () => { S.rep = !S.rep; render(); },
  newtype: d => { S.sheet = null; doIt(`${T[d.v].name} added`, () => { if (S.rep) { const R = { id: uid(), type: d.v, weekday: dow(S.day), start: S.day, end: null, skip: {} }; db.recs[R.id] = R; } else newWorkout(S.day, d.v, null); }); },
  mode: d => { db.settings.mode = d.v; save(); render(); }, fg: d => { S.g = d.v || null; S.m = null; render(); }, fm: d => { S.m = S.m === d.v ? null : d.v; render(); }, openex: d => push({ v: 'ex', id: d.ex }), gostep: d => { const v = S.stack[S.stack.length - 1], s = $('.scr').scrollTop; v.id = exOf('c:' + d.v).id; S.scroll['ex' + v.id] = s; S._k = null; render(); },
  ghost: () => { S.ghost = !S.ghost; render(); }, turn: () => stage.turn(), metric: () => { S.metric = S.metric === 'vol' ? 'top' : 'vol'; render(); },
  totoday: d => { let w = db.workouts[S.todayId]; const ex0 = exOf(d.ex); if (!w || w.date !== todayS()) { const t = todayS(), its = (itemsBetween(t, t)[t] || []).filter(i => status(i) !== 'skipped'); if (its[0]) { w = materialize(its[0]); refreshPlan(w); } else { const g = M[ex0.muscle].g; w = newWorkout(t, ['biceps'].includes(ex0.muscle) || g === 'back' ? 'pull' : ex0.muscle === 'triceps' || g === 'chest' ? 'push' : g, null); } S.todayId = w.id; } const ex = addEx(w, d.ex); if (ex) { S.open = ex.id; const v = S.stack[S.stack.length - 1]; if (v) v.id = ex.id; save(); render(); toast(`Added to today’s ${T[w.type].name.toLowerCase()} session`); } },
  mystep: d => { const [l, i] = d.v.split(':'); doIt('Step set', () => { db.cur[l] = +i; ensureStep(d.v); }); const v = S.stack[S.stack.length - 1]; if (v) { v.id = exOf('c:' + d.v).id; render(); } },
  lvlup: d => { const from = db.exercises[d.ex], w = curW(), to0 = stepInfo(d.v).name; doIt(`Next time: ${to0}`, () => { const to = levelUp(d.ex, d.v); const e = w && w.entries.find(e => e.ex === from.id); if (e && !e.sets.length && !w.entries.some(x => x.ex === to.id)) { e.ex = to.id; w.custom = true; S.open = to.id; } }); boom(to0.toUpperCase(), 'Level up'); },
  exmenu: d => { const ex = exOf(d.ex), w = curW(), top = S.stack[S.stack.length - 1], inS = w && !(top && top.v === 'ex') && w.entries.find(e => e.ex === ex.id), st = stepInfo(ex.step), items = [];
    if (inS) { items.push(['How to do it and history', () => push({ v: 'ex', id: ex.id })]); if (st) { const swap = sid => doIt(`Switched to ${stepInfo(sid).name}`, () => { const to = levelUp(ex.id, sid); if (!w.entries.some(x => x.ex === to.id)) { if (inS.sets.length) w.entries.splice(w.entries.indexOf(inS) + 1, 0, { ex: to.id, sets: [] }); else inS.ex = to.id; } w.custom = true; S.open = to.id; }); if (st.prev) items.push([`Easier: ${stepInfo(st.prev).name}`, () => swap(st.prev)]); if (st.next) items.push([`Harder: ${stepInfo(st.next).name}`, () => swap(st.next)]); }
      items.push(['Remove from this session', () => doIt(`${ex.name} removed`, () => { w.entries = w.entries.filter(e => e !== inS); w.custom = true; S.open = null; }), 'bad']); }
    items.unshift([ex.step ? 'Change rep range' : 'Edit exercise', () => { if (!db.exercises[ex.id]) ensureStep(ex.step); exForm(db.exercises[ex.id]); }]); if (!inS && db.exercises[ex.id] && !ex.id.startsWith('c:')) items.push(['Delete exercise and its history', () => doIt(`${ex.name} deleted`, () => { delete db.exercises[ex.id]; for (const x of Object.values(db.workouts)) x.entries = x.entries.filter(e => e.ex !== ex.id); S.stack.pop(); }), 'bad']); menu(ex.name, items); },
  newex: () => exForm(null, S.q), fkind: d => { S.form.kind = d.v; render(); }, usedup: d => { const pw = S.pickW && db.workouts[S.pickW]; S.sheet = null; if (pw && S.fromPick) { const ex = addEx(pw, d.ex); save(); render(); toast(ex ? `${ex.name} added` : 'Already in this session'); } else push({ v: 'ex', id: d.ex }); },
  saveex: d => { const f = S.form; f.name = (f.name || '').trim(); if (!f.name) { toast('Give it a name'); return; } const old = d.ex && db.exercises[d.ex]; if (!(old && old.step)) { const x = dupCheck(f.name, d.ex).exact; if (x) { toast(`You already have ${x.name}`); return; } } f.repMax = Math.max(f.repMin, f.repMax); let id = d.ex;
    if (old) Object.assign(old, { name: f.name, muscle: f.muscle, repMin: f.repMin, repMax: f.repMax, inc: f.inc }); else { const ex = mkEx(f.name, f.muscle, 0, f.kind === 'bw' ? 'b' : 'm', true); Object.assign(ex, { repMin: f.repMin, repMax: f.repMax, inc: f.inc }); db.exercises[ex.id] = ex; id = ex.id; } S.pend = {}; S.sheet = null; const pw = S.fromPick && db.workouts[S.pickW]; if (!old && pw) addEx(pw, id); save(); render(); toast(old ? 'Saved' : `${f.name} added`); },
  layer: d => { db.settings.layer = d.v; save(); render(); }, radar: d => { db.settings.radarMode = d.v; save(); render(); }, unsel: () => { S.sel = null; render(); }, findm: d => { S.g = M[d.v].g; S.m = d.v; S.q = ''; S.tab = 'moves'; S.stack = []; S.scroll.moves = 0; S._k = null; render(); },
  axes: () => sheet({ title: 'Muscles in the map', body: () => `<div class="row wrap">${MUSCLES.map(m => `<button class="chip ${db.settings.hidden.includes(m.id) ? '' : 'on'}" data-a="axtog" data-v="${m.id}">${m.name}</button>`).join('')}</div>` }), axtog: d => { const h = db.settings.hidden, i = h.indexOf(d.v); if (i >= 0) h.splice(i, 1); else if (MUSCLES.length - h.length > 3) h.push(d.v); save(); render(); },
  settings: settingsSheet, set: d => { db.settings[d.k] = d.k === 'weekStart' ? +d.v : d.v; if (d.k === 'unit') S.pend = {}; save(); theme(); render(); },
  bw: () => { const u = db.settings.unit, c = bwAt(todayS()); S.bwv = c ? toU(c, u) : u === 'lb' ? 165 : 75; sheet({ title: 'Bodyweight', body: () => `${stepper(u, 'bwv', num(S.bwv))}<button class="btn acc full" data-a="bwsave">Save</button>` }); }, bwsave: () => { const t = todayS(); if (!(S.bwv > 0)) return; db.bw = db.bw.filter(b => b.date !== t); db.bw.push({ date: t, kg: fromU(S.bwv, db.settings.unit) }); db.bw.sort((a, b) => a.date < b.date ? -1 : 1); save(); closeSheet(); },
  export: async () => { const done = () => { db.settings.lastBackup = Date.now(); save(); render(); }, name = `overload-backup-${todayS()}.json`, file = new File([JSON.stringify(db)], name, { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); done(); return; } catch (e) { if (e.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); done(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  import: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (!d || !d.workouts || !d.exercises) throw 0; S.sheet = null; S.stack = []; S.pend = {}; S.todayId = null; doIt('Backup restored', () => { db = normalize(d); }); theme(); } catch (e) { toast('That file is not an Overload backup'); } }; i.click(); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && !el.disabled) { if (el.dataset.a === 'newex') S.fromPick = !!S.sheet; const f = A[el.dataset.a]; if (f) f(el.dataset, el, e); return; } const tip = e.target.closest('[data-tip]'); if (tip && $('#tip')) $('#tip').textContent = tip.dataset.tip.toUpperCase(); });
addEventListener('popstate', () => { if (S.sheet) { S.sheet = null; render(); } else if (S.stack.length) pop(); });

/* typing and steppers */
const pd = () => pendOf(curW(), db.exercises[S.open], curE()), uo = () => unitFor(db.exercises[S.open]);
const IN = {
  pkg: v => pd().kg = v == null ? null : fromU(v, uo()), preps: v => pd().reps = v, skg: (v, d) => { if (v != null) { findSet(d.s).kg = fromU(v, uo()); touch(); } }, sreps: (v, d) => { if (v > 0) { findSet(d.s).reps = Math.round(v); touch(); } }, spart: (v, d) => { const s = findSet(d.s); s.partials = Math.max(0, Math.round(v || 0)); touch(); },
  dkg: (v, d) => { if (v != null) { findSet(d.s).drops[d.i].kg = fromU(v, uo()); touch(); } }, dreps: (v, d) => { const s = findSet(d.s); if (v === 0) { s.drops.splice(d.i, 1); touch(); render(); } else if (v > 0) { s.drops[d.i].reps = Math.round(v); touch(); } },
  fmin: v => S.form.repMin = v || 1, fmax: v => S.form.repMax = v || 1, finc: v => S.form.inc = v || 2.5, bwv: v => S.bwv = v,
};
const RAW = { q: v => { S.q = v; const l = $('#mlist'); const pick = S.sheet && S.pickW && db.workouts[S.pickW]; l.innerHTML = movesList(pick ? 'addpick' : 'openex', pick ? new Set(pick.entries.map(e => e.ex)) : null) || '<p class="empty">Nothing matches.</p>'; thumbs.scan(l); }, notes: (v, d) => { let ex = db.exercises[d.ex]; if (!ex && d.ex.startsWith('c:')) ex = ensureStep(d.ex.slice(2)); ex.notes = v; save(); }, fname: v => { S.form.name = v; const o = S.sheet && $('[data-a=saveex]'); $('#dup').innerHTML = dupHtml(o && o.dataset.ex ? { id: o.dataset.ex } : null); }, fmus: v => S.form.muscle = v };
document.addEventListener('input', e => { const k = e.target.dataset.in; if (!k) return; if (RAW[k]) RAW[k](e.target.value, e.target.dataset); else IN[k](num0(e.target.value), e.target.dataset); });
document.addEventListener('focusin', e => { if (e.target.matches('.stp input')) setTimeout(() => { try { e.target.select(); } catch (x) { } }, 0); });
document.addEventListener('focusout', e => { if (e.target.matches('.stp input') && /^(s|d)/.test(e.target.dataset.in)) setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input')) render(); }, 60); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.stp input,[type=search]')) { e.target.blur(); if (/^p(kg|reps)$/.test(e.target.dataset.in)) A.log(); } if (e.key === 'Escape') { if (S.sheet) closeSheet(); else if (S.stack.length) pop(); }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.matches('[data-grip]')) { e.preventDefault(); } });
function bump(btn) {
  const i = $('input', btn.parentNode), k = i.dataset.in, dir = +btn.dataset.stp; let st = 1; if (/kg$/.test(k)) st = stepFor(db.exercises[S.open], uo()); if (k === 'finc') st = .5; if (k === 'bwv') st = .5; if (/reps$/.test(k) && isHold(db.exercises[S.open] || {})) st = 1;
  const ex = db.exercises[S.open], lo = /kg$/.test(k) && ex && ex.kind === 'bw' ? -100 : /preps|sreps|fmin|fmax/.test(k) ? 1 : k === 'finc' ? .5 : 0, v = Math.max(lo, Math.round(((num0(i.value) || 0) + dir * st) * 100) / 100); i.value = num(v); IN[k](v, i.dataset);
}
let hold = null;
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-stp]'); if (b) { e.preventDefault(); bump(b); hold = setTimeout(function r() { if (!b.isConnected) return; bump(b); hold = setTimeout(r, 90); }, 420); return; } const g = e.target.closest('[data-grip]'); if (g) return dragEx(e, g); const pg = e.target.closest('[data-pgrip]'); if (pg) dragDay(e, pg); });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { clearTimeout(hold); const b = e.target.closest && e.target.closest('[data-stp]'); if (b) { const k = $('input', b.parentNode); if (k && /^(s|d)/.test(k.dataset.in) && ev === 'pointerup') { /* list text refresh */ const t = k.closest('.edit').previousElementSibling, s = findSet(k.dataset.s); if (t && s) $('.v', t).textContent = fmtSet(db.exercises[S.open], s, uo()); } } });

/* drag an exercise to reorder it */
function dragEx(e, grip) {
  e.preventDefault(); const list = grip.closest('.xlist'), card = grip.closest('.xc'), scr = $('.scr'), w = db.workouts[list.dataset.w]; list.classList.add('dragging'); card.classList.add('lift'); if (navigator.vibrate) navigator.vibrate(8);
  const cards = [...list.children], from = cards.indexOf(card), tops = cards.map(c => c.offsetTop), hs = cards.map(c => c.offsetHeight), gap = 8, base = list.getBoundingClientRect().top + scr.scrollTop; let to = from, y = e.clientY, raf; const off = hs[from] / 2;
  const step = () => { const r = scr.getBoundingClientRect(); if (y < r.top + 70) scr.scrollTop -= 7; else if (y > r.bottom - 70) scr.scrollTop += 7; const top = clamp(y + scr.scrollTop - base - off, -20, list.offsetHeight - hs[from] + 20), o0 = tops[from] - tops[0], mid = top + hs[from] / 2; card.style.transform = `translateY(${top - o0}px) rotate(-1deg) scale(1.01)`; to = 0; cards.forEach((c, i) => { if (i !== from && tops[i] - tops[0] + hs[i] / 2 < mid) to++; }); cards.forEach((c, i) => { if (i === from) return; const j = i < from ? i : i - 1; const s = i < from && j >= to ? hs[from] + gap : i > from && j < to ? -(hs[from] + gap) : 0; c.style.transform = s ? `translateY(${s}px)` : ''; }); raf = requestAnimationFrame(step); };
  const mv = ev => { y = ev.clientY; }, end = ev => { cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (ev.type === 'pointerup' && to !== from) { const id = card.dataset.ex, i = w.entries.findIndex(x => x.ex === id), [x] = w.entries.splice(i, 1); w.entries.splice(to, 0, x); w.custom = true; save(); if (navigator.vibrate) navigator.vibrate(8); } render(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); step();
}
/* drag a session onto another day */
function dragDay(e, grip) {
  e.preventDefault(); const card = grip.closest('.wc'), it = itemFrom(card.dataset), f = document.createElement('div'); f.className = 'fly'; f.textContent = T[itType(it)].name; document.body.append(f); card.style.opacity = .35; let over = null;
  const mv = ev => { f.style.left = ev.clientX + 8 + 'px'; f.style.top = ev.clientY - 58 + 'px'; const d = document.elementFromPoint(ev.clientX, ev.clientY), c = d && d.closest('[data-day].day'); if (c !== over) { over && over.classList.remove('over'); over = c; over && over.classList.add('over'); } }; mv(e);
  const end = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); f.remove(); card.style.opacity = ''; const nd = over && over.dataset.day; over && over.classList.remove('over'); if (ev.type === 'pointerup' && nd && nd !== itDate(it)) scoped(it, 'Move which sessions?', sc => { S.day = nd; S.month = nd.slice(0, 7); doIt(`Moved to ${fmtDate(nd)}`, () => reschedule(it, nd, sc)); }); };
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

/* ---------- start ---------- */
if (justUpgraded) save(); theme(); render(); if (document.fonts) document.fonts.ready.then(() => { });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) navigator.serviceWorker.register('sw.js').catch(() => { });
