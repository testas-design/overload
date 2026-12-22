'use strict';
/* Core: storage, v1 upgrade, units, derived training data, calendar model, scoring. No DOM here. */

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const todayS = () => ymd(new Date());
const dow = s => parseD(s).getDay();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDate = s => { const d = parseD(s); return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const fmtShort = s => { const d = parseD(s); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const num = v => String(+(+v).toFixed(2));
const G = Object.fromEntries(GROUPS.map(g => [g.id, g]));
const M = Object.fromEntries(MUSCLES.map(m => [m.id, m]));
const T = Object.fromEntries(TYPES.map(t => [t.id, t]));

const LAD = Object.fromEntries(LADDERS.map(l => [l.id, l]));
const LIBN = Object.fromEntries(LIBRARY.map(l => [l[0], l]));
const BYN = Object.fromEntries(MUSCLES.map(m => [m.n, m]));
const parseGoal = g => { const m = g.match(/^(\d+)x(\d+)(s?)$/); return { sets: +m[1], reps: +m[2], hold: !!m[3] }; };
// "pushup:4" -> everything about that step
function stepInfo(sid) {
  if (!sid) return null; const [lid, i] = sid.split(':'), l = LAD[lid], s = l && l.s[i - 1]; if (!s) return null;
  return { sid, l, i: +i, name: s[0], lv: s[1], prevLv: i > 1 ? l.s[i - 2][1] : 0, lf: s[2], goal: parseGoal(s[3]), diff: s[4], cues: s[5], prev: i > 1 ? lid + ':' + (i - 1) : null, next: i < l.s.length ? lid + ':' + (+i + 1) : null };
}
const STEPS = LADDERS.flatMap(l => l.s.map((_, i) => l.id + ':' + (i + 1)));

/* ---------- storage ---------- */
const KEY = 'overload.v2', KEY1 = 'overload.v1';
let db, ver = 0, justUpgraded = false;
function mkEx(name, muscle, std, cls, custom, id) {
  const c = CLASSES[cls]; return { id: id || uid(), name, muscle, kind: c.kind, std: std || 0, repMin: c.min, repMax: c.max, inc: c.inc, unit: null, notes: '', custom: !!custom };
}
function freshDb() {
  const d = { v: 1, settings: {}, exercises: {}, recs: {}, workouts: {}, bw: [] };
  LIBRARY.forEach(([name, muscle, std, cls], i) => { const ex = mkEx(name, muscle, std, cls, false, 'g' + i); d.exercises[ex.id] = ex; });
  return normalize(d);
}
function normalize(d) { // accepts v1 or v2 data
  const up = d.v !== 2; d.v = 2;
  d.settings = Object.assign({ theme: 'system', unit: 'kg', effort: 'RIR', weekStart: 1, ghostWeeks: 4, radarMode: 'groups', hidden: MUSCLES.filter(m => m.hide).map(m => m.id), layer: 'level', mode: 'gym' }, d.settings || {});
  d.exercises ||= {}; d.recs ||= {}; d.workouts ||= {}; d.bw ||= []; d.cur ||= {}; d.next ||= {};
  if (up) { // tie exercises the user already has to their calisthenics step, so there is one shared history
    const key = s => tokens(s).sort().join(' '), by = Object.fromEntries(STEPS.map(s => [key(stepInfo(s).name), s])), used = new Set();
    for (const ex of Object.values(d.exercises)) { const s = by[key(ex.name)]; if (s && !used.has(s) && ex.kind === 'bw') { ex.step = s; used.add(s); } }
  }
  return d;
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) { console.warn(e); }
  try { const old = localStorage.getItem(KEY1); if (old) { const d = normalize(JSON.parse(old)); justUpgraded = Object.values(d.workouts).some(w => w.entries.length); return d; } } catch (e) { console.warn(e); }
  return freshDb();
}
function save() { ver++; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Could not save. The phone storage is full.'); } }

/* the exercise record behind a ladder step; created the first time it is needed */
const stepEx = sid => Object.values(db.exercises).find(e => e.step === sid) || null;
function makeStep(sid) {
  const s = stepInfo(sid);
  return { id: 'c:' + sid, name: s.name, muscle: s.l.m, kind: 'bw', std: 0, repMin: Math.max(s.goal.hold ? 5 : 1, Math.round(s.goal.reps * .6)), repMax: s.goal.reps, inc: 2.5, unit: null, notes: '', custom: false, step: sid };
}
function ensureStep(sid) { const has = stepEx(sid); if (has) return has; const ex = makeStep(sid); return db.exercises[ex.id] = ex; }
// an exercise by id, including ladder steps that were never used
const exOf = id => db.exercises[id] || (String(id).startsWith('c:') && stepInfo(id.slice(2)) ? stepEx(id.slice(2)) || makeStep(id.slice(2)) : null);
const isGym = ex => ex.custom || !!LIBN[ex.name] || !ex.step;
const isHold = ex => { const s = stepInfo(ex.step); return s ? s.goal.hold : !!ex.hold; };
const howTo = ex => (LIBN[ex.name] || [])[4] || '';
const moveOf = ex => (ex.step && MV.C[ex.step]) || MV.X[ex.name] || null;
// helping muscles: ladders list them; gym lifts by pattern
const SECS = [[/bench press|chest press|incline .*press|decline/i, ['triceps', 'frontdelts']], [/dip/i, ['triceps', 'frontdelts']], [/pull-up|chin-up|pulldown/i, ['biceps', 'upperback']], [/row/i, ['lats', 'biceps', 'reardelts']], [/overhead press|shoulder press/i, ['triceps', 'sidedelts']], [/romanian/i, ['glutes', 'lowerback']], [/^deadlift/i, ['glutes', 'hamstrings', 'traps']], [/squat|leg press/i, ['glutes', 'adductors']], [/hip thrust/i, ['hamstrings']], [/back extension/i, ['glutes', 'hamstrings']], [/face pull|reverse pec|rear delt/i, ['upperback']], [/curl$/i, ['forearms']], [/push-up/i, ['triceps', 'frontdelts']], [/farmer/i, ['traps']], [/leg raise/i, ['obliques']]];
function secOf(ex) { const s = stepInfo(ex.step); if (s) return s.l.sec; if (/wrist|leg curl|neck|preacher/i.test(ex.name)) return []; const r = SECS.find(r => r[0].test(ex.name)); return r ? r[1].filter(m => m !== ex.muscle) : []; }

/* ---------- units & formatting ---------- */
const LB = 2.20462;
const unitFor = ex => (ex && ex.unit) || db.settings.unit;
const toU = (kg, u) => u === 'lb' ? Math.round(kg * LB * 10) / 10 : Math.round(kg * 100) / 100;
const fromU = (v, u) => u === 'lb' ? v / LB : v;
const stepFor = (ex, u) => u === 'lb' ? 5 : (ex.inc || 2.5);

function fmtLoad(ex, kg, u = unitFor(ex), withUnit = true) {
  const v = toU(kg || 0, u);
  if (ex.kind === 'bw') return v === 0 ? 'BW' : (v > 0 ? `BW+${num(v)}` : `BW−${num(-v)}`) + (withUnit ? ` ${u}` : '');
  return num(v) + (withUnit ? ` ${u}` : '');
}
const fmtReps = (ex, r) => isHold(ex) ? r + 's' : String(r);
function fmtSet(ex, s, u, withUnit = true) {
  let t = ex.kind === 'bw' && !s.kg ? (isHold(ex) ? `${s.reps}s` : `${s.reps} reps`) : `${fmtLoad(ex, s.kg, u, withUnit)} × ${fmtReps(ex, s.reps)}`;
  if (s.partials) t += ` +${s.partials}p`;
  for (const d of s.drops || []) t += ` ↘ ${fmtLoad(ex, d.kg, u, false)}×${d.reps}`;
  return t;
}
// "80 × 10 · 9 · 8": the weight is written once while it stays the same
function shortSets(ex, sets, u) {
  let o = '', last = null;
  for (const s of sets) { const r = fmtReps(ex, s.reps) + (s.partials ? `+${s.partials}p` : '') + ((s.drops || []).length ? '↘' : ''); const bare = ex.kind === 'bw' && !s.kg;
    o += (o ? ' · ' : '') + (bare || s.kg === last ? r : `${fmtLoad(ex, s.kg, u, false)} × ${r}`); last = s.kg; }
  return o;
}

function fmtVol(kg) {
  const u = db.settings.unit; const v = u === 'lb' ? kg * LB : kg;
  if (v >= 1e6) return num((v / 1e6).toFixed(2)) + 'M ' + u;
  if (v >= 1e4) return num((v / 1e3).toFixed(1)) + 'k ' + u;
  return Math.round(v).toLocaleString() + ' ' + u;
}
function fmtDur(ms) { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`; }
const effVals = () => db.settings.effort === 'RPE' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
const effLabel = v => db.settings.effort === 'RPE' ? `RPE ${v}` : `RIR ${v >= 4 ? '4+' : v}`;


/* ---------- derived data ---------- */
function bwAt(date) {
  const b = db.bw; if (!b.length) return null;
  let best = null, first = b[0];
  for (const e of b) { if (e.date <= date && (!best || e.date >= best.date)) best = e; if (e.date < first.date) first = e; }
  return (best || first).kg;
}

const lfOf = ex => { const s = stepInfo(ex.step); return s ? s.lf : 1; };
const loadKg = (ex, kg, date) => ex.kind === 'bw' ? (bwAt(date) || 0) * lfOf(ex) + kg : kg;

function setVol(ex, s, date) {
  if (s.warm || isHold(ex)) return 0;
  let v = loadKg(ex, s.kg, date) * (s.reps + 0.5 * (s.partials || 0));
  for (const d of s.drops || []) v += loadKg(ex, d.kg, date) * d.reps;
  return Math.max(0, v);
}
const hasSets = w => w.entries.some(e => e.sets.length);
const hasWork = w => w.entries.some(e => e.sets.some(s => !s.warm));

let _idx = null, _idxVer = -1;
// exId -> [{wid, date, sets, work}] sorted by date, only sessions with working sets
function idx() {
  if (_idx && _idxVer === ver) return _idx;
  const out = {};
  const ws = Object.values(db.workouts).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0));
  for (const w of ws) for (const e of w.entries) {
    const work = e.sets.filter(s => !s.warm);
    if (work.length) (out[e.ex] ||= []).push({ wid: w.id, date: w.date, sets: e.sets, work });
  }
  _idx = out; _idxVer = ver; return out;
}

const sessionsOf = (exId, excludeWid) => (idx()[exId] || []).filter(s => s.wid !== excludeWid);
function lastSession(exId, excludeWid, onOrBefore) {
  const ses = sessionsOf(exId, excludeWid).filter(s => !onOrBefore || s.date <= onOrBefore);
  return ses[ses.length - 1] || null;
}
const beats = (a, b) => a.kg > b.kg + 1e-9 || (Math.abs(a.kg - b.kg) < 1e-9 && a.reps > b.reps);
const topSet = sets => sets.reduce((best, s) => (!best || beats(s, best)) ? s : best, null);
function prOf(exId, excludeWid) {
  const ses = sessionsOf(exId, excludeWid);
  return topSet(ses.flatMap(s => s.work));
}

// a goal is met when enough sets of one session reach the target
const goalMet = (ex, sets) => { const s = stepInfo(ex.step); if (!s) return false; return sets.filter(x => !x.warm && x.reps >= s.goal.reps).length >= s.goal.sets; };
function suggestion(ex, w) {
  const last = lastSession(ex.id, w && w.id, w && w.date), st = stepInfo(ex.step);
  if (!last) return st ? { kg: 0, reps: ex.repMin, first: true, text: `Goal: <b>${st.goal.sets} × ${st.goal.reps}${st.goal.hold ? ' s' : ''}</b>. Start wherever good form ends.` } : null;
  const u = unitFor(ex), top = Math.max(...last.work.map(s => s.kg)), topSets = last.work.filter(s => Math.abs(s.kg - top) < 1e-9), minReps = Math.min(...topSets.map(s => s.reps));
  if (st && st.next && !top) {
    if (goalMet(ex, last.work)) return { kg: 0, reps: st.goal.reps, up: true, level: st.next, top, text: `Goal met. You are ready for <b>${stepInfo(st.next).name}</b>.` };
    const target = Math.min(minReps + (st.goal.hold ? 3 : 1), st.goal.reps);
    return { kg: 0, reps: target, top, text: `Aim for <b>${target}${st.goal.hold ? ' s' : ' reps'}</b> per set. Next step at ${st.goal.sets} × ${st.goal.reps}${st.goal.hold ? ' s' : ''}.` };
  }
  if (minReps >= ex.repMax) {
    const next = fromU(toU(top, u) + stepFor(ex, u), u);
    return { kg: next, reps: ex.repMin, up: true, top, text: `All sets hit ${ex.repMax}. Go up to <b>${fmtLoad(ex, next, u)}</b>, ${ex.repMin}+ reps.` };
  }
  const target = Math.min(minReps + 1, ex.repMax);
  return { kg: top, reps: target, up: false, top, text: `Stay at <b>${fmtLoad(ex, top, u)}</b>, aim for <b>${target} reps</b>. Goes up when every set hits ${ex.repMax}.` };
}
function pendingDefault(ex, w, e) {
  const last = lastSession(ex.id, w.id, w.date), work = e.sets.filter(s => !s.warm), k = work.length, prev = e.sets[e.sets.length - 1];
  if (last) {
    const sug = suggestion(ex, w), bump = sug && sug.up && !sug.level;
    const adj = s => ({ kg: bump && Math.abs(s.kg - sug.top) < 1e-9 ? sug.kg : s.kg, reps: bump ? sug.reps : s.reps });
    const ref = last.work[k];
    if (ref) { if (k > 0 && last.work[k - 1] && Math.abs(adj(last.work[k - 1]).kg - work[k - 1].kg) > 1e-9) return { kg: prev.kg, reps: prev.reps, warm: false }; return { ...adj(ref), warm: false }; }
  }
  if (prev) return { kg: prev.kg, reps: prev.reps, warm: false };
  return ex.kind === 'bw' ? { kg: 0, reps: ex.repMin, warm: false } : { kg: null, reps: ex.repMin, warm: false };
}

function wPRs(w) {
  const out = [];
  for (const e of w.entries) {
    const ex = db.exercises[e.ex]; if (!ex) continue;
    const work = e.sets.filter(s => !s.warm); if (!work.length) continue;
    const prior = sessionsOf(ex.id, w.id).filter(s => s.date <= w.date);
    if (!prior.length) continue;
    const pb = topSet(prior.flatMap(s => s.work)), tt = topSet(work);
    if (beats(tt, pb)) out.push({ ex, set: tt });
  }
  return out;
}
function duration(w) {
  const ts = w.entries.flatMap(e => e.sets.map(s => s.t)).filter(Boolean);
  if (!ts.length) return 0;
  const start = Math.min(...ts), end = w.finishedAt && w.finishedAt > start ? w.finishedAt : Math.max(...ts);
  return clamp(end - start + 120000, 0, 4 * 3600000);
}
function wSummary(w) {
  let sets = 0, vol = 0;
  for (const e of w.entries) { const ex = db.exercises[e.ex]; if (!ex) continue; for (const s of e.sets) if (!s.warm) { sets++; vol += setVol(ex, s, w.date); } }
  return { sets, vol, dur: duration(w), exn: w.entries.length };
}
function typeMuscles(typeId) {
  const t = T[typeId]; const out = new Set(t.muscles || []);
  for (const m of MUSCLES) if (t.groups.includes(m.g)) out.add(m.id);
  return out;
}


/* ---------- calendar model ---------- */
function weekStartOf(s) { const d = parseD(s); const diff = (d.getDay() - db.settings.weekStart + 7) % 7; d.setDate(d.getDate() - diff); return ymd(d); }
function itemsBetween(a, b) {
  const out = {}; const add = (d, it) => (out[d] ||= []).push(it);
  const taken = new Set();
  for (const w of Object.values(db.workouts)) { if (w.recId) taken.add(w.recId + '|' + w.date); if (w.date >= a && w.date <= b) add(w.date, { w }); }
  for (const r of Object.values(db.recs)) {
    const s = r.start > a ? r.start : a, e = r.end && r.end < b ? r.end : b;
    if (s > e) continue;
    for (let d = addDays(s, (r.weekday - dow(s) + 7) % 7); d <= e; d = addDays(d, 7)) {
      if (!r.skip[d] && !taken.has(r.id + '|' + d)) add(d, { v: true, recId: r.id, date: d, type: r.type });
    }
  }
  for (const k in out) out[k].sort((x, y) => (x.w ? x.w.createdAt || 0 : 0) - (y.w ? y.w.createdAt || 0 : 0));
  return out;
}
const itType = it => it.w ? it.w.type : it.type;
const itDate = it => it.w ? it.w.date : it.date;
const itRec = it => { const id = it.w ? it.w.recId : it.recId; return (id && db.recs[id]) || null; };
function status(it) {
  const t = todayS();
  if (it.w) {
    if (it.w.status === 'skipped') return 'skipped';
    if (hasWork(it.w)) return 'done';
  }
  return itDate(it) < t ? 'missed' : 'planned';
}
// where an exercise continues after levelling up
function upTo(id) { const seen = new Set(); while (db.next[id] && !seen.has(id) && db.exercises[db.next[id]]) { seen.add(id); id = db.next[id]; } return id; }
function templateEntries(type, recId, date, excludeId) {
  let best = null, key = null;
  for (const w of Object.values(db.workouts)) {
    if (w.id === excludeId || w.type !== type || !w.entries.length || w.date >= date || w.status === 'skipped') continue;
    const k = [recId && w.recId === recId ? 1 : 0, w.date, w.createdAt || 0];
    if (!best || k[0] > key[0] || (k[0] === key[0] && (k[1] > key[1] || (k[1] === key[1] && k[2] > key[2])))) { best = w; key = k; }
  }
  return best ? [...new Set(best.entries.map(e => upTo(e.ex)))].filter(id => db.exercises[id]).map(ex => ({ ex, sets: [] })) : [];
}
function planCount(it) {
  if (it.w && (it.w.custom || hasSets(it.w))) return it.w.entries.length;
  return templateEntries(itType(it), it.w ? it.w.recId : it.recId, itDate(it), it.w && it.w.id).length;
}
function newWorkout(date, type, recId) {
  const w = { id: uid(), date, type, recId: recId || null, entries: [], status: 'planned', custom: false, createdAt: Date.now() };
  db.workouts[w.id] = w; return w;
}
function materialize(it) {
  if (it.w) return it.w;
  const w = newWorkout(it.date, it.type, it.recId);
  w.entries = templateEntries(w.type, w.recId, w.date, w.id);
  save(); return w;
}
function refreshPlan(w) { if (!hasSets(w) && !w.custom) w.entries = templateEntries(w.type, w.recId, w.date, w.id); }
function splitRec(R, D, ch) {
  if (D <= R.start) { Object.assign(R, ch); return R; }
  const R2 = { ...R, ...ch, id: uid(), start: D, skip: {} };
  for (const k in R.skip) if (k >= D) { R2.skip[k] = true; delete R.skip[k]; }
  R.end = addDays(D, -1);
  db.recs[R2.id] = R2;
  for (const w of Object.values(db.workouts)) if (w.recId === R.id && w.date >= D) w.recId = R2.id;
  return R2;
}

function changeType(it, type, scope) {
  const reset = w => { w.type = type; if (!hasSets(w)) { w.custom = false; w.entries = []; } };
  if (scope === 'one') reset(materialize(it));
  else { const D = itDate(it), R2 = splitRec(itRec(it), D, { type }); for (const w of Object.values(db.workouts)) if (w.recId === R2.id && w.date >= D && (!hasSets(w) || (it.w && w.id === it.w.id))) reset(w); }
}
function reschedule(it, nd, scope) {
  const D = itDate(it); if (!nd || nd === D) return false;
  if (scope === 'one') { const w = materialize(it), R = itRec(it); if (R) R.skip[D] = true; w.recId = null; w.date = nd; w.custom = w.custom || w.entries.length > 0; }
  else {
    const R = itRec(it), s0 = nd < D ? nd : D, R2 = splitRec(R, s0, { weekday: dow(nd) }); if (nd < R2.start) R2.start = nd;
    for (const w of Object.values(db.workouts)) if (w.recId === R2.id && w.date >= s0) { if (it.w && w.id === it.w.id) w.date = nd; else if (!hasSets(w)) delete db.workouts[w.id]; }
  }
  return true;
}

function deleteItem(it, scope) {
  const R = itRec(it), D = itDate(it);
  if (scope === 'one') { if (R) R.skip[D] = true; if (it.w) delete db.workouts[it.w.id]; }
  else {
    R.end = addDays(D, -1);
    for (const w of Object.values(db.workouts)) if (w.recId === R.id && w.date >= D && (!hasSets(w) || (it.w && w.id === it.w.id))) delete db.workouts[w.id];
    if (R.end < R.start) delete db.recs[R.id];
  }
}

function makeRecurring(it) { const w = materialize(it), R = { id: uid(), type: w.type, weekday: dow(w.date), start: w.date, end: null, skip: {} }; db.recs[R.id] = R; w.recId = R.id; return R; }

/* ---------- ladders ---------- */
// the step the user is on: chosen by them, else the hardest one they have logged
function curStep(lid) {
  if (db.cur[lid]) return db.cur[lid]; let best = 0;
  for (const ex of Object.values(db.exercises)) if (ex.step && ex.step.startsWith(lid + ':') && sessionsOf(ex.id).length) best = Math.max(best, +ex.step.split(':')[1]);
  return best;
}
const stepDone = sid => { const ex = stepEx(sid); return !!ex && sessionsOf(ex.id).some(s => goalMet(ex, s.work)); };
function levelUp(fromId, toSid) {
  const to = ensureStep(toSid), from = db.exercises[fromId]; const [lid, i] = toSid.split(':'); db.cur[lid] = +i;
  if (from) { delete db.next[to.id]; db.next[from.id] = to.id; const t = todayS(); // already-planned sessions switch too
    for (const w of Object.values(db.workouts)) if (w.date > t && !hasSets(w)) { const e = w.entries.find(e => e.ex === from.id); if (e) { if (w.entries.some(x => x.ex === to.id)) w.entries = w.entries.filter(x => x !== e); else e.ex = to.id; } } }
  return to;
}


/* ---------- strength scores (hexagons) ---------- */
// Internal only: a rep-normalised strength number so sets of different rep counts compare fairly against standards.
const strength = (load, reps) => load * (1 + Math.min(reps, 15) / 30);
const TIER_R = [0, 0.5, 0.75, 1, 1.3, 1.65];
const TIERS = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
function scoreFromRatio(r) {
  if (r >= TIER_R[5]) return 100;
  for (let i = 1; i < TIER_R.length; i++) if (r <= TIER_R[i]) return (i - 1) * 20 + (r - TIER_R[i - 1]) / (TIER_R[i] - TIER_R[i - 1]) * 20;
  return 100;
}
const tierName = s => s == null ? 'No data' : s >= 100 ? 'Elite' : s >= 80 ? 'Advanced' : s >= 60 ? 'Intermediate' : s >= 40 ? 'Novice' : s >= 20 ? 'Beginner' : 'Starting out';

function exScore(ex, until) {
  const ses = (idx()[ex.id] || []).filter(s => s.date <= until); if (!ses.length) return null;
  const st = stepInfo(ex.step); let a = null;
  if (st) { const best = Math.max(...ses.flatMap(s => s.work.map(x => x.reps))); a = st.prevLv + (st.lv - st.prevLv) * Math.min(1, best / st.goal.reps); }
  const bw = bwAt(until), needBw = ex.kind === 'bw' || ex.std; if (st && (!ex.std || !bw)) return a;
  const bestOf = s => Math.max(...s.work.map(x => strength(loadKg(ex, x.kg, s.date) + (ex.kind === 'bw' && !bw ? 60 : 0), x.reps))), best = Math.max(...ses.map(bestOf)); if (best <= 0) return a;
  if (ex.std && bw) return Math.max(a || 0, scoreFromRatio(best / (bw * ex.std)));
  const first = bestOf(ses[0]); return first > 0 ? clamp(40 + 60 * (best / first - 1), 0, 100) : null;
}
// a muscle's level = average of its two strongest exercises (a whole ladder counts as one)
let _sc = {}, _scVer = -1;
function scoresAt(until) {
  if (_scVer !== ver) { _sc = {}; _scVer = ver; } if (_sc[until]) return _sc[until];
  const byM = {};
  for (const ex of Object.values(db.exercises)) { const v = exScore(ex, until); if (v == null) continue; const k = ex.step ? ex.step.split(':')[0] : ex.id, o = byM[ex.muscle] ||= {}; o[k] = Math.max(o[k] || 0, v); }
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, m = {}, g = {};
  for (const k of MUSCLES) m[k.id] = avg(Object.values(byM[k.id] || {}).sort((a, b) => b - a).slice(0, 2));
  for (const k of GROUPS) g[k.id] = avg(MUSCLES.filter(x => x.g === k.id && m[x.id] != null).map(x => m[x.id]));
  return _sc[until] = { m, g };
}
// working sets per muscle between two dates: main = tied to the muscle, help = it assists
function setsBetween(a, b) {
  const out = {}; const o = m => out[m] ||= { main: 0, help: 0 };
  for (const w of Object.values(db.workouts)) if (w.date >= a && w.date <= b) for (const e of w.entries) { const ex = db.exercises[e.ex]; if (!ex) continue; const n = e.sets.filter(s => !s.warm).length; if (!n) continue; o(ex.muscle).main += n; for (const m of secOf(ex)) o(m).help += n; }
  return out;
}
function lastTrained() { const out = {}; for (const id in idx()) { const ex = db.exercises[id]; if (!ex) continue; const s = idx()[id]; const d = s[s.length - 1].date; for (const m of [ex.muscle]) if (!out[m] || out[m] < d) out[m] = d; } return out; }
const daysAgo = d => Math.round((parseD(todayS()) - parseD(d)) / 864e5);
const TARGET = 10; // weekly sets per muscle that most hypertrophy guidelines start from
function muscleReport() {
  const t = todayS(), first = Object.values(idx()).flat().reduce((a, s) => !a || s.date < a ? s.date : a, null); if (!first) return null;
  const weeks = clamp((daysAgo(first) + 1) / 7, 1, 4), s4 = setsBetween(addDays(t, -Math.round(weeks * 7) + 1), t), s1 = setsBetween(addDays(t, -6), t), sc = scoresAt(t).m, lt = lastTrained();
  const lv = MUSCLES.map(m => sc[m.id]).filter(v => v != null), mean = lv.length ? lv.reduce((a, b) => a + b, 0) / lv.length : 0;
  const list = MUSCLES.map(m => { const x = s4[m.id] || { main: 0, help: 0 }, wk = (x.main + x.help * .5) / weeks, lack = Math.max(0, 1 - wk / TARGET), gap = sc[m.id] == null ? .5 : Math.max(0, (mean - sc[m.id]) / Math.max(mean, 20));
    const ago = lt[m.id] ? daysAgo(lt[m.id]) : null;
    const why = ago == null ? (x.help ? 'only trained indirectly' : 'never trained') : ago > 13 ? `${ago} days since last trained` : lack > .5 ? `${num(wk.toFixed(1))} sets a week, aim for ${TARGET}` : gap > .2 ? 'weaker than the rest of you' : `${num(wk.toFixed(1))} sets a week, aim for ${TARGET}`;
    return { m, wk, lv: sc[m.id], ago, last7: s1[m.id] || { main: 0, help: 0 }, need: lack * .65 + gap * .35, why }; });
  return { list, by: Object.fromEntries(list.map(x => [x.m.id, x])), lag: list.filter(x => !db.settings.hidden.includes(x.m.id) && x.need > .3).sort((a, b) => b.need - a.need).slice(0, 3) };
}

function stats() {
  const t = todayS(), ws = Object.values(db.workouts);
  let vol = 0, sets = 0, reps = 0, time = 0, done = 0; const weeks = new Set();
  for (const w of ws) {
    let any = false;
    for (const e of w.entries) {
      const ex = db.exercises[e.ex]; if (!ex) continue;
      for (const s of e.sets) { if (s.warm) continue; any = true; vol += setVol(ex, s, w.date); sets++; reps += (isHold(ex) ? 0 : s.reps) + (s.drops || []).reduce((a, d) => a + d.reps, 0); }
    }
    if (any) { done++; weeks.add(weekStartOf(w.date)); time += duration(w); }
  }
  let streak = 0, wk = weekStartOf(t);
  if (!weeks.has(wk)) wk = addDays(wk, -7);
  while (weeks.has(wk)) { streak++; wk = addDays(wk, -7); }
  const items = itemsBetween(addDays(t, -27), t); let planned = 0, hit = 0;
  for (const d in items) for (const it of items[d]) { const st = status(it); if (d === t && st !== 'done') continue; planned++; if (st === 'done') hit++; }
  const m0 = t.slice(0, 8) + '01'; let prs = 0;
  for (const w of ws) if (w.date >= m0 && w.date <= t) prs += wPRs(w).length;
  let improved = null;
  for (const ex of Object.values(db.exercises)) {
    const ses = sessionsOf(ex.id); const before = ses.filter(s => s.date < m0), during = ses.filter(s => s.date >= m0 && s.date <= t);
    if (!before.length || !during.length) continue;
    const mx = arr => Math.max(...arr.flatMap(s => s.work.map(x => loadKg(ex, x.kg, s.date))));
    const b = mx(before), d = mx(during);
    if (b > 0 && d > b && (!improved || (d - b) / b > improved.pct)) improved = { ex, pct: (d - b) / b };
  }
  return { vol, sets, reps, time, done, streak, planned, hit, prs, improved };
}

/* ---------- duplicate detection ---------- */
const SYN = { db: 'dumbbell', dbs: 'dumbbell', dumbell: 'dumbbell', bb: 'barbell', ohp: 'overhead press', rdl: 'romanian deadlift', bw: 'bodyweight',
  ext: 'extension', triceps: 'tricep', biceps: 'bicep', lats: 'lat', flyes: 'fly', flys: 'fly', flies: 'fly', pushup: 'push up', pullup: 'pull up', chinup: 'chin up' };
const STOP = new Set(['the', 'a', 'an', 'with', 'on', 'of', 'and', 'my']);
const singular = t => t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;
function tokens(s) {
  return s.toLowerCase().replace(/[-_/]/g, ' ').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean)
    .map(t => SYN[t] || SYN[singular(t)] || singular(t)).join(' ').split(' ').filter(t => t && !STOP.has(t));
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function dupCheck(name, excludeId) {
  const ta = tokens(name); if (!ta.length) return { exact: null, near: null };
  const ka = [...ta].sort().join(' '), ca = ta.join('');
  let exact = null, near = null, nearScore = 0;
  const pool = [...Object.values(db.exercises), ...STEPS.filter(x => !stepEx(x)).map(x => ({ id: 'c:' + x, name: stepInfo(x).name, step: x, muscle: stepInfo(x).l.m }))];
  for (const ex of pool) {
    if (ex.id === excludeId) continue;
    const tb = tokens(ex.name); const kb = [...tb].sort().join(' '), cb = tb.join('');
    if (ka === kb || ca === cb) { exact = ex; break; }
    const A = new Set(ta), B = new Set(tb); const inter = [...A].filter(x => B.has(x)).length;
    const jac = inter / (A.size + B.size - inter);
    const close = Math.min(ca.length, cb.length) >= 5 && lev(ca, cb) <= 2;
    const sc = close ? 1 : jac;
    if (sc >= 0.66 && sc > nearScore) { near = ex; nearScore = sc; }
  }
  return { exact, near: exact ? null : near };
}


db = load();
