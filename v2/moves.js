'use strict';
/* Movement data: how each exercise looks. A movement = {k:[start,…,end], props, cam:[yaw,pitch]}.
   Poses are built from contact points (where hands, feet and hips are); see figure.js for the axes. */
const MV = (() => {
  const D = Math.PI / 180, sin = a => Math.sin(a * D), cos = a => Math.cos(a * D);
  const J = pose => { const s = Figure.solve(pose).J; s.sh = s.shR.map((v, i) => (v + s.shL[i]) / 2); return s; };
  // place the body so that a given joint lands on a given point
  const pin = (pose, joint, at) => { const j = J({ ...pose, p: [0, 0, 0] })[joint]; return { ...pose, p: [at[0] - j[0], at[1] - j[1], at[2] != null ? at[2] - j[2] : 0] }; };
  // legs/arms by joint angles, relative to the body. th = raise forward from straight down, kn/fl = bend
  const leg = (th, kn = 0, z = .01) => { const x = .428 * sin(th) + .409 * sin(th - kn), y = -.428 * cos(th) - .409 * cos(th - kn), a = Math.atan2(x, -y); return { fc: [x, y, z], k: [Math.cos(a), Math.sin(a), .08] }; };
  const ar = (th, fl = 0, z = .04) => { const x = .29 * sin(th) + .335 * sin(th + fl), y = -.29 * cos(th) - .335 * cos(th + fl), a = Math.atan2(x, -y); return { hc: [x, y, z], e: [-Math.cos(a), -Math.sin(a), .18] }; };
  const side = (ab, x = .03, r = .62) => ({ hc: [x, -r * cos(ab), r * sin(ab)], e: [-1, 0, 0] }); // arm out to the side
  const ank = (x, y, z, fa = 0) => ({ f: [x - sin(fa) * .082, y - cos(fa) * .082, z], fa }); // foot from ankle position

  /* ---- families ---- */
  function pu(s, o = {}) { // straight body on toes (or knees), s = shoulder height above the hands
    const { ty = 0, hy = 0, dx = 0, hz = .27, top = .57, knee = 0, x = {} } = o;
    const L = knee ? .94 : 1.351, pv = knee ? [0, .06] : [.034, ty + .139];
    const a = Math.asin((hy + s - pv[1]) / L), at = Math.asin((hy + top - pv[1]) / L);
    const l = L - .48, legs = knee ? ank(-.34, .24, .05, 200) : { f: [0, ty, .05], toe: 1, fa: 75 };
    return { p: [pv[0] + l * Math.cos(a), pv[1] + l * Math.sin(a), 0], t: a / D - 90, n: -12, palm: 1, h: [pv[0] + L * Math.cos(at) + dx, hy, hz], e: o.e || [-.35, -.7, .65], ...legs, ...x };
  }
  const BY = 2.25;
  const hang = (drop, o = {}) => pin({ h: [0, BY, o.z || .27], e: [-.15, -1, .6], ...leg(8, 25), n: drop < .3 ? -14 : 0, ...o }, 'sh', [o.sx != null ? o.sx : 0, BY - drop]);
  const BAR = { k: 'bar', x: 0, y: BY };
  function row(al, o = {}) { // straight body hanging under a bar, heels on the floor; al = body angle from the floor
    const fy = o.fy || 0, t = 90 - al, u = [-sin(t), cos(t)], n = [cos(t), sin(t)];
    return { p: [u[0] * .871, fy + .082 + u[1] * .871, 0], t, f: [0, fy, .08], fa: -55 + al * .55, n: 6, h: o.bar, e: [-.6, -.5, .55], ...(o.x || {}) };
  }
  const rowBar = (al, fy = 0, l = .615) => { const t = 90 - al; return [-sin(t) * 1.351 + cos(t) * l, fy + .082 + cos(t) * 1.351 + sin(t) * l, .27]; };
  const rows = (al, fy = 0, x0 = {}, x1 = {}, z = .27, lift = 21) => { const b = rowBar(al, fy); b[2] = z; return { k: [row(al, { bar: b, fy, x: x0 }), row(al + lift, { bar: b, fy, x: x1 })], bar: { k: 'bar', x: b[0], y: b[1] }, b }; };
  const st = (o = {}) => ({ p: [0, .945, 0], f: [0, 0, .10], fa: 0, ...o });
  const lie = (o = {}) => ({ p: [0, .115, 0], t: 90, ...o });
  const pro = (o = {}) => ({ p: [0, .11, 0], t: -90, fa: 165, ...leg(0, 0), ...o });
  const hs = (s, o = {}) => pin({ t: 180, palm: 1, h: [0, o.hy || 0, .24], hd: [-1, 0, 0], e: [.6, 0, .6], n: -16, ...leg(-7, 0), an: 45, ...o }, 'sh', [o.sx || 0, (o.hy || 0) + s]);
  const dip = (s, o = {}) => pin({ h: [0, 1.15, .25], e: [-1, .25, .25], t: -6, ...leg(4, 75), ...o }, 'sh', [o.sx || 0, 1.15 + s]);
  const PB = { k: 'pbar', y: 1.15, z: .25, x0: -.45, x1: .45 };
  const BENCH = { k: 'pad', x: -.72, y: .42, l: 1.0, a: 0 };
  const onB = (o = {}) => ({ p: [0, .53, 0], t: 90, f: [.30, 0, .24], fa: 0, k: [1, -.7, .15], ...o });
  const INC = [{ k: 'pad', x: -.075, y: .47, l: .85, a: 140, th: -.07 }, { k: 'pad', x: -.14, y: .42, l: .36, a: 6 }];
  const onI = (o = {}) => ({ p: [0, .54, 0], t: 50, f: [.42, 0, .22], fa: 0, k: [1, .4, .1], ...o });
  const DEC = [{ k: 'pad', x: .12, y: .66, l: 1.0, a: 197, th: -.07 }];
  const SEAT = (a = 95, x = -.115) => [{ k: 'pad', x, y: .50, l: .72, a, th: -.07 }, { k: 'pad', x: -.13, y: .44, l: .40, a: 0 }];
  const sit = (o = {}) => ({ p: [0, .555, 0], t: 4, f: [.44, 0, .13], fa: 0, k: [1, .5, .08], ...o });
  const SIDEcam = [18, 8], FRONT = [66, 7], BACK = [-128, 10], DEF = [34, 10];

  /* ---- calisthenics, keyed by ladder:step ---- */
  const C = {};
  // PUSH-UP
  const wall = x => ({ k: 'wall', x });
  const wp = (a, sh) => { const u = [sin(a), cos(a)]; return { p: [u[0] * .871, .082 + u[1] * .871, 0], t: -a, f: [0, 0, .09], fa: 0, palm: 1, h: [.80, 1.36, .24], hd: [0, 1, 0], hn: [-1, 0, 0], e: [-.6, -.6, .4] }; };
  C['pushup:1'] = { k: [wp(9), wp(25)], props: [wall(.80)], cam: DEF };
  const pus = (o, dn = .20, up = .57) => [pu(up, { ...o, top: up }), pu(dn, { ...o, top: up })];
  const bx = (x0, x1, y1, z = .32) => ({ k: 'box', x0, x1, y1, z });
  C['pushup:2'] = { k: pus({ hy: .5 }, .20), props: [bx(1.12, 1.55, .5)] };
  C['pushup:3'] = { k: pus({ knee: 1 }) };
  C['pushup:4'] = { k: pus({}) };
  const arch = o => [pu(.52, { ...o, hz: .55, top: .52, e: [-.2, -.6, .8], x: { hd: [.4, 0, 1] } }), (q => ({ ...q, p: [q.p[0], q.p[1], .20], R: { e: [-.5, -.7, .4] } }))(pu(.20, { ...o, hz: .55, top: .52, x: { hd: [.4, 0, 1] } }))];
  C['pushup:5'] = { k: arch({}), cam: [52, 14] };
  const one = (o, dn) => [.57, dn].map(s => pu(s, { ...o, top: .57, hz: .12, x: { f: [0, 0, .30], tw: 0, R: { e: [-.5, -.8, .3] }, L: { hc: [-.16, -.36, .02], e: [-.6, .2, .9], palm: 0 } } }));
  C['pushup:6'] = { k: one({ hy: .5 }, .22), props: [bx(1.1, 1.55, .5)], cam: [40, 12] };
  C['pushup:7'] = { k: one({}, .21), cam: [40, 12] };
  // FEET-HIGH PUSH-UP
  C['decline:1'] = { k: pus({ ty: .3 }), props: [bx(-.35, .06, .3)] };
  C['decline:2'] = { k: pus({ ty: .6 }), props: [bx(-.35, .06, .6)] };
  C['decline:3'] = { k: [pu(.57, { ty: .75, hy: .18, top: .57, hz: .30 }), pu(.10, { ty: .75, hy: .18, top: .57, hz: .30 })], props: [bx(-.35, .06, .75), { k: 'box', x0: 1.12, x1: 1.42, y1: .18, z0: .2, z1: .42 }, { k: 'box', x0: 1.12, x1: 1.42, y1: .18, z0: -.42, z1: -.2 }] };
  C['decline:4'] = { k: arch({ ty: .6 }), props: [bx(-.35, .06, .6)], cam: [50, 14] };
  // DIP
  C['dip:1'] = { k: [dip(.615)], props: [PB], cam: DEF };
  const dipd = o => dip(.27, { t: -30, sx: .14, e: [-1, .1, .45], ...o });
  C['dip:2'] = { k: [dip(.615), dipd()], props: [PB], cam: DEF, neg: 1 };
  C['dip:3'] = { k: [dip(.61, { t: -16, sx: .05 }), dipd()], props: [PB], cam: DEF };
  C['dip:4'] = { k: [dip(.61, { t: -10, sx: .03 }), dipd()], props: [{ k: 'rings', y: 2.7, x: 0 }], cam: DEF };
  C['dip:5'] = { k: [dip(.60, { t: -14, sx: .06, h: [0, 1.15, .36], e: [-.6, 0, -.6] }), dipd({ h: [0, 1.15, .30] })], props: [{ k: 'rings', y: 2.7, x: 0 }], cam: FRONT };
  // PULL-UP
  C['pullup:1'] = { k: [hang(.615)], props: [BAR], cam: DEF };
  C['pullup:2'] = { k: [hang(.62, { sh: [0, .055] }), hang(.535, { sh: [-.02, -.025], sx: -.04, t: 8 })], props: [BAR], cam: BACK };
  const pull = (z = .30) => [hang(.60, { z }), hang(.13, { z, sx: -.13, t: 9, e: [-.35, -1, .7] })];
  C['pullup:3'] = { k: [pull()[1], pull()[0]], props: [BAR], cam: BACK, neg: 1 };
  C['pullup:4'] = { k: pull(), props: [BAR], cam: BACK };
  C['pullup:5'] = { k: [hang(.60), hang(.0, { sx: -.17, t: 22, z: .30, n: 0, e: [-.9, -1, .7] })], props: [BAR], cam: [-105, 8] };
  C['pullup:6'] = { k: [hang(.52, { z: .46 }), (q => ({ ...q, p: [q.p[0], q.p[1], .28] }))(hang(.14, { z: .46, sx: -.12, t: 8 }))], props: [BAR], cam: BACK };
  const oneArm = (d, o = {}) => (q => ({ ...q, p: [q.p[0], q.p[1], o.pz != null ? o.pz : -.16] }))(hang(d, { z: .02, L: { hc: [.10, -.50, .10], e: [-1, 0, .3] }, ...o }));
  C['pullup:7'] = { k: [oneArm(.13, { sx: -.12, t: 6, pz: -.14 }), oneArm(.60)], props: [BAR], cam: BACK, neg: 1 };
  C['pullup:8'] = { k: [oneArm(.60), oneArm(.13, { sx: -.12, t: 6, pz: -.14 })], props: [BAR], cam: BACK };
  // ROW
  const R = (al, ...a) => { const r = rows(al, ...a); return { k: r.k, props: [r.bar], cam: DEF, b: r.b }; };
  C['row:1'] = R(62); C['row:2'] = R(36); C['row:3'] = R(9);
  C['row:4'] = R(0, .5); C['row:4'].props.push(bx(-.12, .35, .42));
  { const r = rows(9, 0, {}, {}, .50, 20); r.k[1] = { ...r.k[1], p: [r.k[1].p[0], r.k[1].p[1], .20] }; C['row:5'] = { k: r.k, props: [r.bar], cam: [50, 14] }; }
  { const f = { f: [0, 0, .24], L: { hc: [.08, -.42, .06], e: [-1, 0, .4] } }; const r = rows(9, 0, f, f, .14); C['row:6'] = { k: r.k, props: [r.bar], cam: [40, 12] }; }
  // FRONT LEVER
  const fl = (o, t = 90) => pin({ t, h: [0, BY, .22], e: [-1, 0, .3], n: 8, ...o }, 'sh', [-.26, BY - .55]);
  const LV = o => ({ k: [o], props: [BAR], cam: [18, 6], floor: 0 });
  C['flever:1'] = LV(fl({ ...leg(118, 142), b: 28 }, 76)); C['flever:2'] = LV(fl(leg(88, 100)));
  C['flever:3'] = LV(fl({ R: leg(0, 0), L: leg(100, 125) })); C['flever:4'] = LV({ ...fl({ fc: [0, -.64, .52], k: [1, 0, 0] }) }); C['flever:4'].cam = [40, 22];
  C['flever:5'] = LV(fl(leg(0, 0)));
  // INVERTED SHRUG
  C['shrug:1'] = { k: [pro({ ...ar(168, 0, .16), n: -4 }), pro({ hc: [-.17, .56, .22], e: [-1, 0, .3], b: -10, n: -4 })], cam: [40, 16] };
  const pike = (s, sx, o = {}) => pin({ t: -140, f: [-.40, o.fy || 0, .09], toe: 1, fa: 62, palm: 1, h: [.75, 0, .25], e: [-.2, -.5, .8], n: -10, ...o }, 'sh', [.75 + sx, s]);
  C['shrug:2'] = { k: [pike(.40, -.31, { sh: [0, .055] }), pike(.49, -.33, { sh: [0, -.03] })], cam: [24, 8] };
  C['shrug:3'] = { k: [pike(.515, -.07, { t: -164, fy: .6, f: [-.03, .6, .09], sh: [0, .055] }), pike(.60, -.07, { t: -164, f: [-.03, .6, .09], sh: [0, -.03] })], props: [bx(-.42, .02, .6)], cam: [24, 8] };
  const HW = [wall(.24)];
  C['shrug:4'] = { k: [hs(.51, { sh: [0, .055] }), hs(.60, { sh: [0, -.03] })], props: HW, cam: [-142, 7] };
  // LOWER BACK
  const quad = o => ({ p: [0, .50, 0], t: -86, ...ank(-.40, .07, .10, 165), palm: 1, h: [.50, 0, .19], e: [-1, 0, .1], n: -6, k: [1, .2, 0], ...o });
  C['lowback:1'] = { k: [quad({ L: { ...ank(-.40, .07, .10, 165) }, R: { h: [.50, 0, .19] } }), quad({ L: { ...ank(-.80, .60, .10, 172) }, R: { h: [1.05, .60, .19], palm: 0 } })], cam: [28, 10] };
  C['lowback:2'] = { k: [pro({ ...ar(175, 0, .08) }), pro({ t: -88, ...leg(-15, 0), hc: [-.13, .60, .08], b: -26 })], cam: [24, 10] };
  C['lowback:3'] = { k: [{ p: [-.12, .98, 0], t: -90, b: 4, ...leg(72, 0), an: 20, h: [.42, .66, .24], e: [-.4, -.6, .6] }, { p: [-.12, .98, 0], t: -90, b: 0, ...leg(-3, 0), an: 45, h: [.42, .66, .24], e: [-.4, -.6, .6] }], props: [{ k: 'pad', x: -.10, y: .86, l: .75, a: 0 }], cam: [24, 9] };
  const wheel = (o, y = .66, x = {}) => ({ p: [0, y, 0], t: 78, b: -58, f: [.42, 0, .14], fa: 0, k: [1, -.4, .1], palm: 1, h: [-.62, 0, .22], hd: [1, 0, 0], ew: [-1, .5, .4], n: -40, ...x });
  C['lowback:4'] = { k: [{ ...wheel(), p: [.0, .14, 0], b: 0, t: 90, h: [-.60, 0, .24], ew: [-.3, 1, .1], n: 0 }, wheel()], cam: [24, 9] };
  C['lowback:5'] = { k: [wheel(), wheel(0, .66, { R: { ...leg(62, 0) }, L: { f: [.42, 0, .10] } })], cam: [24, 9] };
  // NECK
  C['neck:1'] = { k: [lie({ n: -14, ...ar(0, 0, .14), f: [.55, 0, .12], fa: 0 }), lie({ n: 8, ...ar(0, 0, .14), f: [.55, 0, .12], fa: 0 })], cam: [30, 12] };
  C['neck:2'] = { k: [lie({ n: 0, ...ar(0, 0, .14), f: [.55, 0, .12], fa: 0 }), lie({ n: 48, ...ar(0, 0, .14), f: [.55, 0, .12], fa: 0 })], cam: [30, 12] };
  C['neck:3'] = { k: [pro({ p: [0, .53, 0], n: 40, hc: [.33, .10, .12], e: [-.3, 0, 1] }), pro({ p: [0, .53, 0], n: -24, hc: [.33, .10, .12], e: [-.3, 0, 1] })], props: [{ k: 'pad', x: -.85, y: .42, l: 1.33, a: 0 }], cam: [30, 9] };
  C['neck:4'] = { k: [onB({ n: -42, ...ar(0, 40, .02) }), onB({ n: 34, ...ar(0, 40, .02) })], props: [{ k: 'pad', x: -.46, y: .42, l: .75, a: 0 }], cam: [30, 9] };
  // HANDSTAND PUSH-UP
  C['hspu:1'] = { k: [pike(.48, -.33), pike(.27, -.10, { t: -130 })], cam: [24, 8] };
  C['hspu:2'] = { k: [pike(.575, -.08, { t: -164, f: [-.03, .6, .09] }), pike(.33, .02, { t: -152, f: [-.03, .6, .09] })], props: [bx(-.42, .02, .6)], cam: [24, 8] };
  C['hspu:3'] = { k: [hs(.585)], props: HW, cam: [-142, 7] };
  C['hspu:4'] = { k: [hs(.58), hs(.33, { sx: -.05 })], props: HW, cam: [-142, 7], neg: 1 };
  C['hspu:5'] = { k: [hs(.58), hs(.33, { sx: -.05 })], props: HW, cam: [-142, 7] };
  const PL = [{ k: 'pbar', y: .28, z: .24, x0: -.2, x1: .2 }];
  const hsp = s => hs(s, { palm: 0, hy: .28, sx: s < .4 ? -.05 : 0 });
  C['hspu:6'] = { k: [hsp(.61), hsp(.14)], props: [...HW, ...PL], cam: [-142, 7] };
  C['hspu:7'] = { k: [hs(.585, leg(0, 0)), hs(.33, { sx: -.10, ...leg(-10, 0) })], cam: [-142, 7] };
  // PLANCHE
  C['planche:1'] = { k: [pu(.55, { dx: -.20, top: .57, x: { fa: 100, f: [-.055, .02, .05] } })], cam: [24, 8] };
  C['planche:2'] = { k: [pin({ t: -118, b: 20, palm: 1, h: [0, 0, .20], e: [-1, 0, .6], n: -30, fc: [.10, -.12, .20], k: [.5, .5, 1], an: 40 }, 'sh', [.20, .44])], cam: [28, 9] };
  C['planche:3'] = { k: [pu(.55, { dx: -.24, top: .57, x: { fa: 100, f: [-.055, .02, .05] } }), pu(.20, { dx: -.24, top: .57, x: { fa: 100, f: [-.055, .02, .05] } })], cam: [24, 8] };
  const pln = (o, t = -90) => ({ k: [pin({ t, palm: 1, h: [0, 0, .21], e: [-1, 0, .1], n: -22, ...o }, 'sh', [.24, .52])], cam: [22, 8] });
  C['planche:4'] = pln({ ...leg(122, 142), b: 26, an: 45 }, -74); C['planche:5'] = pln({ ...leg(86, 95), an: 45 }); C['planche:6'] = { ...pln({ fc: [0, -.64, .52], k: [1, 0, 0], an: 50 }), cam: [40, 24] };
  // SIDE DELTS
  C['sidedelt:1'] = { k: [st({ ...side(28, .02, .56) }), st({ ...side(34, .02, .60) })], props: [{ k: 'box', x0: -.06, x1: .06, y1: 2.05, z0: .54, z1: .62 }, { k: 'box', x0: -.06, x1: .06, y1: 2.05, z0: -.62, z1: -.54 }], cam: FRONT };
  const self = a => st({ R: side(a), L: { hc: [.17, -.62 * cos(a) + .20, -.36 - .05 * sin(a)], e: [-.6, -.5, .8] } });
  C['sidedelt:2'] = { k: [self(12), self(74)], cam: [74, 7] };
  // leaning sideways into a wall on the right forearm/hand
  const lean = (r, h, bent) => { const z0 = .62, y = .082, L = .871; return { p: [0, y + L * cos(r), z0 * 0 + L * sin(r)], r: r, f: [0, 0, 0], fa: 0, R: { f: [0, 0, .07], h: [.02, h, .80], ew: bent ? [-.1, -.3, 1] : [-1, 0, 0] }, L: { f: [0, 0, .07], hc: [-.02, -.60, .10], e: [-1, 0, .2] } }; };
  C['sidedelt:3'] = { k: [lean(17, 1.12, 1), lean(9, 1.52, 1)], props: [{ k: 'box', x0: -.6, x1: .6, y1: 2.05, z0: .80, z1: .86 }], cam: [80, 7] };
  C['sidedelt:4'] = { k: [lean(13, 1.02, 0), lean(3, 1.50, 0)], props: [{ k: 'box', x0: -.6, x1: .6, y1: 2.05, z0: .80, z1: .86 }], cam: [80, 7] };
  // ring moves: body leans back from an anchor in front/above
  const back = (al, arm, o = {}) => { const t = 90 - al; return { p: [-sin(t) * .871, .082 + cos(t) * .871, 0], t, f: [0, 0, .09], fa: -45 + al * .5, ...arm, ...o }; };
  const RG = (z = .2, x = .35) => [{ k: 'rings', x, y: 2.6, z }];
  C['sidedelt:5'] = { k: [back(56, { hc: [.60, .10, .06], e: [0, -1, .3] }), back(72, { hc: [.16, .47, .38], e: [-.3, -.4, 1] })], props: RG(), cam: [44, 9] };
  // REAR DELTS
  C['reardelt:1'] = { k: [pro({ hc: [.10, 0, .60], e: [-1, 0, 0], n: -4 }), pro({ hc: [-.16, 0, .58], e: [-1, 0, 0], n: -4, b: -6 })], cam: [46, 22] };
  C['reardelt:2'] = { k: [lie({ p: [0, .115, 0], hc: [.30, -.02, .28], e: [-1, 0, .6], f: [.55, 0, .12], fa: 0 }), lie({ p: [0, .115, 0], t: 78, b: 4, n: 4, hc: [.17, -.04, .28], e: [-1, 0, .6], f: [.55, 0, .12], fa: 0 })], cam: [40, 14] };
  C['reardelt:3'] = { k: [back(48, { hc: [.60, .06, -.02], e: [0, -1, .6] }), back(66, { hc: [.10, .22, .24], e: [-.7, 0, 1] })], props: RG(), cam: [44, 9] };
  C['reardelt:4'] = { k: [back(46, { hc: [.61, 0, -.02], e: [-.2, -1, .6] }), back(64, { hc: [.02, 0, .60], e: [-1, -.2, .2] })], props: RG(), cam: [50, 10] };
  C['reardelt:5'] = { k: [back(20, { hc: [.61, 0, -.02], e: [-.2, -1, .6] }), back(39, { hc: [.02, 0, .60], e: [-1, -.2, .2] })], props: RG(.2, -.55), cam: [50, 12] };
  // BICEPS
  const rc = (al, d) => [back(al, { hc: [.61, .04, .02], e: [0, -1, .1] }), back(al + d, { hc: [.32, .23, 0], e: [0, -1, .1] })];
  C['curl:1'] = { k: rc(56, 11), props: RG(), cam: SIDEcam }; C['curl:2'] = { k: rc(26, 14), props: RG(.2, -.35), cam: SIDEcam };
  const chin = z => [hang(.61, { z }), hang(.13, { z, sx: -.15, t: 9, e: [.35, -1, .1] })];
  C['curl:3'] = { k: chin(.11), props: [BAR], cam: [40, 8] };
  C['curl:4'] = { k: rc(4, 15).map((q, i) => ({ ...q, p: [q.p[0], q.p[1] + .45, 0], f: [0, .45, .09] })), props: [...RG(.2, -.75), bx(-.14, .35, .37)], cam: SIDEcam };
  C['curl:5'] = { k: [pin({ t: -56, h: [0, .80, .24], e: [-.3, 1, .2], ew: [.2, -1, .1], n: -10, f: [-.62, 0, .09], toe: 1, fa: 50 }, 'sh', [.42, 1.0]), pin({ t: -30, h: [0, .80, .20], ew: [.2, -1, .1], n: -6, f: [-.62, 0, .09], toe: 1, fa: 40 }, 'sh', [.08, 1.22])].reverse(), props: [{ k: 'rings', x: 0, y: 2.5, z: .22 }], cam: SIDEcam };
  // TRICEPS
  const tw = (a, h, ew) => { const u = [sin(a), cos(a)]; return { p: [u[0] * .871, .082 + u[1] * .871, 0], t: -a, f: [0, 0, .09], fa: a * .4, h, ew, n: 4 }; };
  C['tricep:1'] = { k: [tw(14, [.80, 1.30, .14], [0, -1, .1]), tw(28, [.80, 1.30, .14], [0, -1, .1])], props: [wall(.80)], cam: SIDEcam };
  const bd = y => pin({ t: 2, h: [-.34, .45, .20], ew: [-1, .3, .1], f: [.52, 0, .10], fa: -25, k: [1, .3, 0] }, 'sh', [-.24, y]);
  C['tricep:2'] = { k: [bd(1.06), bd(.74)], props: [{ k: 'pad', x: -.70, y: .43, l: .40, a: 0, z: .4 }], cam: [28, 9] };
  C['tricep:3'] = { k: [pu(.60, { hy: .75, top: .60, hz: .15, x: { palm: 0 } }), pu(.02, { hy: .75, top: .60, hz: .15, x: { palm: 0, ew: [.3, -1, .05], h: [1.06, .75, .15] } })], props: [{ k: 'bar', x: 1.16, y: .75 }], cam: SIDEcam };
  { const b = C['tricep:3']; const hx = b.k[0].h[0]; b.k[1].h = [hx, .75, .15]; b.props[0].x = hx; }
  C['tricep:4'] = { k: pus({ hz: .06, e: [-.6, -.8, .5], x: { hd: [1, 0, -.6] } }, .19), cam: [44, 12] };
  C['tricep:5'] = { k: [pu(.56, { dx: .10, top: .56, hz: .16 }), pu(.30, { dx: .10, top: .56, hz: .16, x: { ew: [-.4, -1, .05] } })], cam: SIDEcam };
  C['tricep:6'] = { k: [pu(.30, { dx: .22, top: .56, hz: .19, x: { ew: [-.4, -1, .05] } }), pu(.55, { dx: .22, top: .56, hz: .19, x: { ew: [-.4, -1, .05] } })], cam: SIDEcam };
  // GRIP
  C['grip:1'] = { k: [quad({ h: [.44, 0, .19] }), quad({ h: [.44, .0, .19], p: [.10, .50, 0], hd: [.55, -.35, 0], hn: [.35, .55, 0] })], cam: SIDEcam };
  C['grip:2'] = { k: [hang(.66, { h: [0, BY - .20, .20], e: [-1, -.3, .4] })], props: [BAR, { k: 'towel', x: 0, y: BY }], cam: DEF };
  C['grip:2'].k = [pin({ h: [0, BY - .22, .20], e: [-1, 0, .3], ...leg(8, 25) }, 'sh', [0, BY - .22 - .62])];
  C['grip:3'] = { k: [oneArm(.60, { L: { h: [0, BY - .38, -.02], ew: [.2, -1, .4] } })], props: [BAR], cam: [52, 8] };
  C['grip:4'] = { k: [oneArm(.61)], props: [BAR], cam: [52, 8] };
  C['grip:5'] = { k: [(q => ({ ...q, p: [q.p[0], q.p[1], -.16] }))(pin({ h: [0, BY - .22, .02], e: [-1, 0, .3], L: { hc: [.1, -.5, .1], e: [-1, 0, .3] }, ...leg(8, 25) }, 'sh', [0, BY - .22 - .61]))], props: [BAR, { k: 'towel', x: 0, y: BY, one: 'R' }], cam: [52, 8] };
  // SQUAT
  const sq = (y, x, t, o = {}) => st({ p: [x, y, 0], t, f: [0, 0, .16], to: 16, k: [1, .3, .35], ...o });
  const POST = { k: 'box', x0: .72, x1: .78, y1: 1.5, z0: -.04, z1: .04 };
  C['squat:1'] = { k: [sq(.93, -.02, -2, { h: [.50, 1.10, .05], e: [-.2, -1, .4] }), sq(.40, -.28, -26, { h: [.50, 1.0, .05], e: [-.2, -1, .4], f: [0, 0, .16] })], props: [{ ...POST, x0: .50, x1: .56 }], cam: [28, 8] };
  C['squat:2'] = { k: [sq(.93, 0, -2, ar(70, 30, -.05)), sq(.40, -.24, -32, ar(100, 15, -.05))], cam: [28, 8] };
  const spl = (y, x, t, o = {}) => ({ p: [x, y, 0], t, R: { f: [.36, 0, .09], fa: 0 }, L: { f: [-.50, 0, .09], toe: 1, fa: 45 }, hc: [.07, -.36, .06], e: [-.8, 0, .8], ...o });
  C['squat:3'] = { k: [spl(.84, .0, -2), spl(.47, -.04, -6)], cam: [26, 8] };
  const bss = (y, x, t, o = {}) => ({ p: [x, y, 0], t, R: { f: [.30, 0, .09], fa: 0 }, L: { f: [-.66, .47, .09], toe: 1, fa: 150 }, ...o });
  const BB = { k: 'pad', x: -.95, y: .43, l: .38, a: 0, z: .35 };
  C['squat:4'] = { k: [bss(.86, .10, -6, { hc: [.07, -.36, .06], e: [-.8, 0, .8] }), bss(.46, .02, -18, { hc: [.07, -.36, .06], e: [-.8, 0, .8] })], props: [BB], cam: [26, 8] };
  const hld = { L: { h: [.70, 1.05, .05], e: [-.2, -1, .4], ...leg(78, 4) }, R: { f: [0, 0, .07], fa: 0 } };
  C['squat:5'] = { k: [{ p: [0, .94, 0], t: 0, R: { f: [0, 0, .07], fa: 0 }, L: { h: [.53, 1.12, .05], e: [-.2, -1, .4], ...leg(35, 5) }, hc: [.1, -.5, .1] }, { p: [-.27, .37, 0], t: -34, R: { f: [0, 0, .07], fa: 0 }, L: { h: [.53, 1.0, .05], e: [-.2, -1, .4], ...leg(118, 4) }, hc: [.45, -.3, .0] }], props: [{ ...POST, x0: .53, x1: .59 }], cam: [28, 8] };
  C['squat:6'] = { k: [{ p: [0, .935, 0], t: -3, R: { f: [0, 0, .07], fa: 0, ...ar(65, 15) }, L: { ...leg(2, 115), hc: [-.12, -.52, .02], e: [-1, 0, .3] } }, { p: [-.13, .43, 0], t: -40, R: { f: [0, 0, .07], fa: 0, ...ar(110, 5) }, L: { fc: [-.36, -.06, .02], k: [.3, -1, .05], hc: [-.36, -.42, .02], e: [-1, 0, .3] } }], cam: [28, 8] };
  C['squat:7'] = { k: [{ p: [0, .935, 0], t: 0, R: { f: [0, 0, .07], fa: 0 }, L: leg(30, 3), ...ar(70, 5) }, { p: [-.27, .36, 0], t: -44, R: { f: [0, 0, .07], fa: 0 }, L: leg(130, 0), ...ar(125, 0) }], cam: [28, 8] };
  // REVERSE NORDIC / SISSY
  const kn = (y, x, t, o = {}) => ({ p: [x, y, 0], t, ...ank(-.40, .075, .10, 165), k: [1, 0, .05], hc: [.18, -.18, -.04], e: [-.4, -1, .5], ...o });
  const knl = a => kn(.06 + .46 * cos(a), -.46 * sin(a), a);
  C['revnordic:1'] = { k: [knl(0), knl(24)], cam: SIDEcam }; C['revnordic:2'] = { k: [knl(0), knl(28), knl(56)], cam: SIDEcam };
  const sis = (a, kx, ky, o = {}) => ({ p: [kx - .46 * sin(a), ky + .46 * cos(a), 0], t: a, f: [.10, 0, .10], toe: 1, fa: 45, ...o });
  const sisH = { L: { h: [.10, 1.05, .42], e: [-1, -.3, .3] }, R: { hc: [.18, -.2, -.04], e: [-.4, -1, .5] } };
  const SPOST = { k: 'box', x0: .07, x1: .13, y1: 1.6, z0: -.46, z1: -.40 };
  C['revnordic:3'] = { k: [sis(2, .03, .55, sisH), sis(44, .32, .42, sisH)], props: [SPOST], cam: [24, 8] };
  C['revnordic:4'] = { k: [sis(2, .03, .55, sisH), sis(66, .37, .34, { ...sisH, L: { h: [.10, .80, .42], e: [-1, -.3, .3] } })], props: [SPOST], cam: [24, 8] };
  // HAMSTRINGS
  C['hinge:1'] = { k: [{ p: [0, .94, 0], t: 0, R: { f: [0, 0, .07], fa: 0 }, L: leg(-4, 8), h: [.10, .80, .15], e: [-1, 0, .1] }, { p: [-.10, .90, 0], t: -82, R: { f: [0, 0, .07], fa: 0 }, L: leg(-4, 6), h: [.30, .32, .12], e: [-1, 0, .1] }], cam: SIDEcam };
  const br = (y, t, o = {}) => pin({ t, f: [.55, 0, .11], fa: 0, k: [1, -.3, .1], ...ar(0, 0, .16), n: (90 - t) * -.4, ...o }, 'sh', [-.50, .13]);
  C['hinge:2'] = { k: [br(0, 90, { f: [.72, 0, .11], fa: -30 }), br(0, 114, { f: [.72, 0, .11], fa: -30 })], cam: [26, 10] };
  const sl = (x, o = {}) => br(0, 116, { f: [x, .015, .11], fa: -30, ...o });
  C['hinge:3'] = { k: [sl(.22), br(0, 98, { f: [.80, .015, .11], fa: -40 })], props: [{ k: 'slide' }], cam: [26, 10], neg: 1 };
  C['hinge:4'] = { k: [br(0, 98, { f: [.80, .015, .11], fa: -40 }), sl(.22)], props: [{ k: 'slide' }], cam: [26, 10] };
  C['hinge:5'] = { k: [br(0, 98, { R: { f: [.80, .015, .06], fa: -40 }, L: leg(50, 10) }), sl(.22, { R: { f: [.22, .015, .06], fa: -30 }, L: leg(50, 10) })], props: [{ k: 'slide', one: 'R' }], cam: [26, 10] };
  const nd = (a, o = {}) => ({ p: [.46 * sin(a), .06 + .46 * cos(a), 0], t: -a, ...ank(-.40, .085, .10, 150), k: [1, 0, .05], hc: [.26, -.12, .02], e: [-.5, -1, .5], ...o });
  const HOLD = [{ k: 'roll', o: [-.02, .10, 0] }];
  C['hinge:6'] = { k: [nd(0), nd(36), nd(72)], props: HOLD, cam: SIDEcam, neg: 1 }; C['hinge:7'] = { k: [nd(0), nd(39), nd(78)], props: HOLD, cam: SIDEcam };
  // GLUTES
  C['glute:1'] = { k: [br(0, 90, { f: [.40, 0, .12] }), br(0, 121, { f: [.40, 0, .12] })], cam: [26, 10] };
  const ht = (t, o = {}) => pin({ t, f: [.40, 0, .13], fa: 0, k: [1, -.3, .1], hc: [.02, -.20, .34], e: [-.4, -.6, 1], n: 90 - t < 0 ? 12 : 30, ...o }, 'sh', [-.46, t > 80 ? .53 : .56]);
  const HB = { k: 'pad', x: -.80, y: .43, l: .38, a: 0, z: .5 };
  C['glute:2'] = { k: [ht(52), ht(94)], props: [HB], cam: [26, 9] };
  C['glute:3'] = { k: [br(0, 90, { R: { f: [.40, 0, .08], fa: 0 }, L: leg(62, 5) }), br(0, 121, { R: { f: [.40, 0, .08], fa: 0 }, L: leg(24, 0) })], cam: [26, 10] };
  C['glute:4'] = { k: [ht(52, { R: { f: [.40, 0, .08], fa: 0 }, L: leg(78, 55) }), ht(94, { R: { f: [.40, 0, .08], fa: 0 }, L: leg(80, 80) })], props: [HB], cam: [26, 9] };
  const su = (y, x, t, Lf) => ({ p: [x, y, 0], t, R: { f: [.34, .55, .09], fa: 0 }, L: Lf, hc: [.07, -.36, .06], e: [-.8, 0, .8] });
  C['glute:5'] = { k: [su(.93, .02, -22, { f: [-.02, 0, .09], fa: 0 }), su(1.47, .33, -3, { f: [.30, .55, .09], fa: 0 })], props: [bx(.18, .62, .55)], cam: [26, 8] };
  // CALVES
  const cr = (dy, o = {}) => st({ p: [.03, .945 + dy, 0], f: [.145, o.by || 0, .09], toe: 1, fa: o.fa, ...(o.x || {}) });
  const WH = { h: [.52, 1.25, .16], e: [-.3, -1, .3] };
  const toeAnk = fa => Math.sin(fa * D) * .125 + Math.cos(fa * D) * .068; // ankle height when on the toes
  const calf = (fa, by, x) => ({ p: [.02, by + toeAnk(fa) + .868, 0], t: 0, f: [.145, by, .09], toe: 1, fa, ...x });
  const calf1 = (fa, by) => ({ p: [.02, by + toeAnk(fa) + .868, 0], t: 0, R: { f: [.145, by, .05], toe: 1, fa }, L: leg(18, 70), ...WH });
  C['calf:1'] = { k: [calf(5, 0, WH), calf(48, 0, WH)], props: [wall(.56)], cam: [28, 6] };
  const STEP = bx(.06, .42, .18);
  C['calf:2'] = { k: [calf(-24, .18, WH), calf(48, .18, WH)], props: [wall(.56), STEP], cam: [28, 6] };
  C['calf:3'] = { k: [calf1(5, 0), calf1(48, 0)], props: [wall(.56)], cam: [28, 6] };
  C['calf:4'] = { k: [calf1(-24, .18), calf1(48, .18)], props: [wall(.56), STEP], cam: [28, 6] };
  // side-lying family: facing the camera, right side up
  const lat = (o = {}) => ({ p: [0, .19, 0], t: -90, y: 90, L: { hc: [.10, .52, -.06], e: [1, 0, 0], ...(o.L || {}) }, R: { hc: [.30, -.22, -.10], e: [-.2, .2, 1], ...(o.R || {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'L' && k !== 'R')) });
  C['adductor:1'] = { k: [lat({ L: { ...leg(0) }, R: { fc: [.26, -.52, -.12], k: [1, 0, .4] } }), lat({ L: { fc: [0, -.79, -.27], k: [1, 0, 0] }, R: { fc: [.26, -.52, -.12], k: [1, 0, .4] } })], cam: [8, 14] };
  const sp = (o = {}, drop = 0) => { const a = 15 - drop; return pin({ t: -90 + a, y: 90, L: { h: [1.52, .045, -.24], ew: [0, -1, 0], ...(o.L || {}) }, R: { hc: [.06, -.36, .10], e: [-.4, 0, 1], ...(o.R || {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'L' && k !== 'R')) }, 'shL', [1.31, .33 - (o.low || 0), 0]); };
  const CB = (x0, x1) => ({ k: 'box', x0, x1, y0: .32, y1: .42, z: .30 });
  const cop = (t, o) => pin({ t, y: 90, L: { h: [1.52, .045, -.24], ew: [0, -1, 0], ...o.L }, R: { hc: [.06, -.36, .10], e: [-.4, 0, 1], ...o.R } }, 'shL', [1.31, .33, 0]);
  C['adductor:2'] = { k: [cop(-90, { L: leg(30, 75, -.02), R: leg(20, 95, 0) })], props: [CB(.22, .62)], cam: [26, 15] };
  C['adductor:3'] = { k: [cop(-90, { L: leg(12, 20, -.02), R: leg(0, 0, 0) })], props: [CB(-.16, .25)], cam: [26, 15] };
  C['adductor:4'] = { k: [cop(-76, { L: { fc: [0, -.83, -.02] }, R: { fc: [0, -.80, .24] } }), cop(-90, { L: { fc: [0, -.83, .02] }, R: { fc: [0, -.838, 0] } })], props: [CB(-.16, .25)], cam: [26, 15] };
  C['abductor:1'] = { k: [lat({ L: leg(45, 90, .0), R: leg(45, 90, .0) }), lat({ L: leg(45, 90, .0), R: { fc: [.02, -.52, .10], k: [.55, .1, 1] } })], cam: [14, 16] };
  C['abductor:2'] = { k: [lat({ L: leg(25, 45, 0), R: leg(-4, 0, 0) }), lat({ L: leg(25, 45, 0), R: { fc: [-.05, -.68, .49], k: [1, 0, 0] } })], cam: [8, 14] };
  const spk = (t, o) => pin({ t, y: 90, L: { h: [1.11, .045, -.24], ew: [0, -1, 0], ...leg(18, 95, 0) }, an: 75, R: { hc: [.06, -.36, .10], e: [-.4, 0, 1], ...o } }, 'shL', [.90, .33, 0]);
  C['abductor:3'] = { k: [spk(-68, leg(18, 95, 0)), spk(-68, { fc: [.0, -.42, .36], k: [.6, 0, 1] })], cam: [26, 15] };
  C['abductor:4'] = { k: [sp({ L: leg(0), R: leg(0) }), sp({ L: leg(0), R: { fc: [0, -.68, .49], k: [1, 0, 0] } })], cam: [26, 15] };
  // ABS: LEG RAISE
  const lr = (th, k) => lie({ ...leg(th, k), ...ar(0, 0, .12), n: 10 });
  C['legraise:1'] = { k: [lr(48, 95), lr(118, 115)], cam: [24, 10] }; C['legraise:2'] = { k: [lr(6, 2), lr(90, 4)], cam: [24, 10] };
  const hk = (th, k, o = {}) => hang(.60, { ...leg(th, k), ...o });
  C['legraise:3'] = { k: [hk(4, 6), hk(112, 118, { t: 12, b: 22, sx: -.05 })], props: [BAR], cam: [26, 8] };
  C['legraise:4'] = { k: [hk(4, 6), hk(92, 4, { t: 12, b: 16, sx: -.05 })], props: [BAR], cam: [26, 8] };
  C['legraise:5'] = { k: [hk(4, 6), hk(128, 6, { t: 50, b: 28, sx: -.16, h: [0, BY, .27] })], props: [BAR], cam: [26, 8] };
  // PLANK TO DRAGON FLAG
  C['core:1'] = { k: [(q => ({ ...q, palm: 0, h: [1.62, .045, .15], ew: [0, -1, .1] }))(pu(.33, { top: .33 }))], cam: [24, 9] };
  C['core:2'] = { k: [lie({ ...leg(22, 0), b: 28, hc: [.12, .60, .06], e: [-1, 0, .3], n: 8 })], cam: [24, 10] };
  const wheelp = (hx, y, x, t, b) => ({ p: [x, y, 0], t, b, ...ank(-.36, .16, .09, 195), k: [1, 0, .05], h: [hx, .09, .11], e: [0, -1, .4], n: 6 });
  C['core:3'] = { k: [wheelp(.52, .52, .02, -62, 30), wheelp(1.22, .30, .36, -78, 14)], props: [{ k: 'wheel' }], cam: [22, 9] };
  const df = (t, l) => pin({ t, ...l, h: [-.72, .50, .16], ew: [0, 1, .5], n: 90 - t > 0 ? 0 : 16, an: 45 }, 'sh', [-.42, .54]);
  const DF = [{ k: 'pad', x: -.72, y: .42, l: 1.0, a: 0 }];
  C['core:4'] = { k: [df(150, leg(95, 120)), df(98, leg(95, 120))], props: DF, cam: [22, 9], neg: 1 };
  C['core:5'] = { k: [df(150, leg(0, 0)), df(100, leg(0, 0))], props: DF, cam: [22, 9] };
  // L-SIT
  const PLT = { k: 'pbar', y: .42, z: .24, x0: -.22, x1: .22 };
  const ls = (l, t = 2, o = {}) => ({ k: [pin({ t, h: [0, .42, .24], e: [-1, 0, .1], an: 40, ...l }, 'sh', [t > 10 ? -.12 : -.02, 1.035])], props: [PLT], cam: [30, 9], ...o });
  C['lsit:1'] = ls({ f: [.50, 0, .09], fa: -20 }); C['lsit:2'] = ls({ R: { ...leg(88, 0) }, L: { f: [.50, 0, .09], fa: -20 } });
  C['lsit:3'] = ls(leg(98, 110)); C['lsit:4'] = ls({ R: leg(90, 0), L: leg(98, 110) }); C['lsit:5'] = ls(leg(90, 0)); C['lsit:6'] = ls(leg(118, 0), 14);
  // OBLIQUES
  C['oblique:1'] = { k: [spk(-68, leg(18, 95, 0))], cam: [26, 15] };
  C['oblique:2'] = { k: [sp({ L: leg(0), R: leg(0) })], cam: [26, 15] };
  C['oblique:3'] = { k: [sp({ sb: 0, L: leg(0), R: leg(0) }), cop(-86, { L: { fc: [0, -.80, .20] }, R: { fc: [0, -.80, -.22] } })], cam: [26, 15] };
  C['oblique:3'].k[1] = cop(-65, { L: { fc: [0, -.82, -.19] }, R: { fc: [0, -.82, .19] } });
  const hko = r => hang(.60, { ...leg(105, 115), t: 10, b: 18, sx: -.04, y: r, tw: r * .9 });
  C['oblique:4'] = { k: [hang(.60, { ...leg(4, 6), y: 0, tw: 0 }), hko(38)], props: [BAR], cam: [40, 8] };
  // wipers: torso held back under the bar, legs sweep side to side
  const wip = (r, l) => pin({ t: 58, b: 10, h: [0, BY, .30], e: [-1, 0, .3], y: r, tw: r, ...l, n: 6 }, 'sh', [-.20, BY - .57]);
  C['oblique:5'] = { k: [wip(-42, leg(95, 110)), wip(0, leg(95, 110)), wip(42, leg(95, 110))], props: [BAR], cam: [52, 10] };
  C['oblique:6'] = { k: [wip(-48, leg(100, 0)), wip(0, leg(100, 0)), wip(48, leg(100, 0))], props: [BAR], cam: [52, 10] };

  /* ---- gym lifts, keyed by exercise name ---- */
  const X = {};
  const press = (h0, h1, pose, props, cam = DEF, e = [-1, -.35, .75]) => ({ k: [pose({ h: h0, e }), pose({ h: h1, e })], props, cam });
  const BBAR = { k: 'bb' }, DB = { k: 'db' }, DBf = { k: 'db', ax: [0, 0, 1] };
  X['Barbell Bench Press'] = press([-.46, 1.13, .30], [-.36, .71, .32], onB, [BBAR, BENCH]);
  X['Close-Grip Bench Press'] = press([-.46, 1.155, .16], [-.32, .71, .17], onB, [BBAR, BENCH], DEF, [-1, -.6, .2]);
  X['Dumbbell Bench Press'] = press([-.46, 1.14, .16], [-.42, .68, .40], onB, [DBf, BENCH]);
  const fly = (h0, h1, pose, props, cam) => ({ k: [pose({ hc: h0, e: [-1, 0, .35] }), pose({ hc: h1, e: [-1, 0, .35] })], props, cam });
  const upr = o => sit(o);
  X['Machine Chest Press'] = { k: [sit({ hc: [.26, -.14, .12], e: [-.8, -.2, .8] }), sit({ hc: [.60, -.10, .04], e: [-.5, -.4, .8] })], props: [...SEAT(), { k: 'cable', x: -.55, y: 1.2, z: .5 }], cam: [40, 9] };
  const stag = o => ({ p: [0, .91, 0], t: -10, R: { f: [.24, 0, .10], fa: 0 }, L: { f: [-.34, 0, .10], toe: 1, fa: 30 }, ...o });
  const CB2 = (y, x = -.42) => ({ k: 'cable', x, y, z: .95 });
  X['Cable Fly'] = { ...fly([.06, -.04, .58], [.58, -.12, -.12], stag, [CB2(1.45)], [58, 9]) };
  X['Low-to-High Cable Fly'] = { ...fly([-.04, -.42, .44], [.55, .16, -.12], stag, [CB2(.15)], [58, 9]) };
  X['High-to-Low Cable Fly'] = { ...fly([.02, .22, .54], [.42, -.42, -.12], stag, [CB2(2.05)], [58, 9]) };
  X['Pec Deck'] = { k: [sit({ hc: [.04, 0, .56], e: [-1, 0, .3] }), sit({ hc: [.56, 0, -.12], e: [-.4, 0, 1] })], props: SEAT(), cam: [58, 10] };
  X['Incline Barbell Bench Press'] = press([-.30, 1.47, .30], [-.10, 1.05, .32], onI, [BBAR, ...INC], DEF, [-.8, -.8, .6]);
  X['Incline Dumbbell Press'] = press([-.30, 1.48, .16], [-.17, 1.02, .38], onI, [DBf, ...INC], DEF, [-.8, -.8, .7]);
  const onD = o => ({ p: [0, .70, 0], t: 107, ...leg(52, 82), an: 0, ...o });
  X['Decline Bench Press'] = press([-.40, 1.17, .30], [-.26, .76, .32], onD, [BBAR, ...DEC, { k: 'roll', o: [.02, .09, 0] }], DEF, [-1, -.35, .7]);
  X['Lat Pulldown'] = { k: [sit({ t: 6, h: [.10, 1.62, .38], e: [-.1, -1, .5] }), sit({ t: 18, h: [.10, 1.16, .38], e: [-.5, -1, .6] })], props: [{ k: 'bar', x: .10, y: 1.95, posts: 0 }, { k: 'pad', x: -.13, y: .44, l: .40, a: 0 }, { k: 'pad', x: .22, y: .72, l: .16, a: 0, nl: 1, z: .3 }, { k: 'bb', r: .001, h: .5 }], cam: [-118, 9] };
  X['Straight-Arm Pulldown'] = { k: [st({ t: -22, p: [-.10, .92, 0], ...ar(148, 4, .02) }), st({ t: -14, p: [-.06, .93, 0], ...ar(22, 4, .02) })], props: [{ k: 'cable', x: .85, y: 2.1, bar: 1 }], cam: SIDEcam };
  const bent = (o, t = -62) => ({ p: [-.20, .86, 0], t, f: [0, 0, .11], fa: 0, k: [1, 0, .1], n: -14, ...o });
  X['Barbell Row'] = { k: [bent({ h: [.21, .55, .25], e: [-1, -.2, .4] }), bent({ h: [.12, .86, .25], e: [-1, .1, .4] })], props: [BBAR], cam: [28, 8] };
  X['Seated Cable Row'] = { k: [{ p: [0, .42, 0], t: -10, f: [.72, .22, .10], fa: -60, h: [.72, .85, .06], e: [-.3, -1, .2] }, { p: [0, .42, 0], t: 6, f: [.72, .22, .10], fa: -60, h: [.20, .76, .06], e: [-1, -.2, .2] }].map(q => ({ ...q, k: [1, .6, .1] })), props: [{ k: 'cable', x: 1.15, y: .80, bar: 1 }, { k: 'pad', x: -.45, y: .31, l: .65, a: 0 }], cam: SIDEcam };
  X['Dumbbell Row'] = { k: [0, 1].map(i => ({ p: [-.05, .84, 0], t: -76, n: -12, R: { f: [-.10, 0, .16], fa: 0, h: i ? [.24, .82, .22] : [.42, .40, .20], e: [-1, .1, .2] }, L: { h: [.50, .44, .16], palm: 1, e: [-1, 0, .1], ...ank(-.42, .53, .10, 165) } })), props: [{ k: 'pad', x: -.55, y: .43, l: 1.2, a: 0, z: -.0 }, { k: 'db', one: 'R' }], cam: [32, 10] };
  X['Dumbbell Row'].props[0] = { k: 'box', x0: -.6, x1: .65, y0: .36, y1: .43, z0: -.30, z1: -.02 };
  const tb = i => ({ p: [-.12, .92, 0], t: -48, f: [-.10, 0, .13], fa: 0, k: [1, 0, .1], n: -12, h: i ? [.42, 1.02, .20] : [.56, .72, .20], e: [-1, -.1, .6] });
  X['Chest-Supported T-Bar Row'] = { k: [tb(0), tb(1)], props: [{ k: 'pad', x: .08, y: .86, l: .62, a: 42, th: .07 }, { k: 'bb', h: .5, r: .12, o: [.05, -.02, 0] }], cam: [30, 9] };
  const shg = i => st({ hc: [.06, i ? -.60 : -.615, .10], sh: [0, i ? .065 : -.015], n: -3 });
  X['Barbell Shrug'] = { k: [shg(0), shg(1)], props: [BBAR], cam: FRONT }; X['Dumbbell Shrug'] = { k: [shg(0), shg(1)].map(q => ({ ...q, hc: [.0, q.hc[1], .14] })), props: [DB], cam: [-120, 8] };
  X['Deadlift'] = { k: [{ p: [-.33, .62, 0], t: -58, f: [0, 0, .12], fa: 0, h: [.09, .26, .24], e: [-1, 0, .1], n: -10 }, st({ p: [-.02, .94, 0], f: [0, 0, .12], h: [.14, .80, .24], e: [-1, 0, .1] })], props: [{ k: 'bb', r: .225 }], cam: [28, 8] };
  X['Back Extension'] = { k: [{ p: [0, .92, 0], t: -128, b: 24 }, { p: [0, .92, 0], t: -46, b: 0 }].map((q, i) => ({ ...q, f: [-.60, .36, .10], fa: -46, k: [1, 0, 0], hc: [.20, -.16, -.05], e: [-.4, -1, .5] })), props: [{ k: 'pad', x: -.13, y: .68, l: .30, a: 44, z: .2 }, { k: 'box', x0: -.62, x1: -.42, y0: .26, y1: .34, z: .25 }], cam: SIDEcam };
  X['Plate Neck Curl'] = { k: C['neck:4'].k.map((q, i) => ({ ...q, hc: i ? [.24, .30, -.10] : [.16, .34, -.10], e: [.3, -1, .6] })), props: [...C['neck:4'].props, { k: 'plate', at: 'head', o: [0, .09, 0], ax: [0, 1, 0] }], cam: [30, 9] };
  X['Plate Neck Extension'] = { k: C['neck:3'].k.map((q, i) => ({ ...q, hc: i ? [-.06, .38, -.08] : [.06, .38, -.08], e: [.2, 0, 1] })), props: [...C['neck:3'].props, { k: 'plate', at: 'head', o: [0, .13, 0], ax: [0, 1, 0] }], cam: [30, 9] };
  X['Overhead Press'] = { k: [st({ t: 4, hc: [.17, .06, .09], e: [.1, -1, .3], n: -6 }), st({ hc: [.04, .605, .10], e: [.4, -.2, .8] })], props: [BBAR], cam: DEF };
  X['Seated Dumbbell Shoulder Press'] = { k: [sit({ hc: [.06, .14, .22], e: [.1, -1, .6] }), sit({ hc: [.03, .61, .03], e: [.3, -.2, 1] })], props: [DBf, ...SEAT()], cam: [48, 8] };
  X['Front Raise'] = { k: [st(ar(12, 6, .02)), st(ar(88, 4, 0))], props: [DBf], cam: DEF };
  const lra = (r, o) => ({ k: [st(side(8, .05)), st(side(86, .08, .60))], props: [DB], cam: FRONT, ...o });
  X['Dumbbell Lateral Raise'] = lra();
  X['Cable Lateral Raise'] = { k: [st({ R: { hc: [.10, -.60, -.14], e: [-1, 0, .3] }, L: { hc: [.06, -.36, .06], e: [-.6, 0, 1] } }), st({ R: side(86, .08, .60), L: { hc: [.06, -.36, .06], e: [-.6, 0, 1] } })], props: [{ k: 'cable', x: .05, y: .12, z: -.75, one: 'R' }], cam: FRONT };
  X['Machine Lateral Raise'] = { k: [sit({ hc: [.26, -.26, .10], e: [-.6, -.8, .3] }), sit({ hc: [.30, .0, .30], e: [-.4, .1, 1] })], props: SEAT(), cam: [60, 9] };
  X['Face Pull'] = { k: [st({ t: 4, ...ar(100, 4, -.10) }), st({ t: 6, hc: [.16, .16, .17], e: [-.6, -.1, 1] })], props: [{ k: 'cable', x: 1.15, y: 1.65 }], cam: [42, 8] };
  X['Reverse Pec Deck'] = { k: [sit({ t: -6, hc: [.60, 0, -.06], e: [-.2, 0, 1] }), sit({ t: -6, hc: [-.02, 0, .60], e: [-1, 0, 0] })], props: [{ k: 'pad', x: .14, y: .62, l: .62, a: 84, th: .06 }, { k: 'pad', x: -.13, y: .44, l: .36, a: 0 }], cam: [52, 14] };
  X['Rear Delt Dumbbell Fly'] = { k: [bent({ hc: [.60, 0, -.02], e: [0, -.4, 1] }, -78), bent({ hc: [.04, 0, .59], e: [-1, 0, .1] }, -78)], props: [DB], cam: [58, 12] };
  const cu = (z, o = {}) => [st({ ...ar(6, 8, z), ...o }), st({ ...ar(14, 128, z), ...o })];
  X['Barbell Curl'] = { k: cu(.06), props: [BBAR], cam: DEF }; X['Dumbbell Curl'] = { k: cu(.07), props: [DBf], cam: DEF }; X['Hammer Curl'] = { k: cu(.05), props: [DB], cam: DEF };
  X['Cable Curl'] = { k: cu(.03), props: [{ k: 'cable', x: .55, y: .12, bar: 1 }], cam: SIDEcam };
  X['Preacher Curl'] = { k: [0, 1].map(i => sit({ t: -10, ...ar(46, i ? 112 : 8, -.02) })), props: [{ k: 'pad', x: .20, y: 1.06, l: .46, a: -47, th: .06 }, { k: 'pad', x: -.13, y: .44, l: .34, a: 0 }, { k: 'bb', r: .13, h: .6 }], cam: SIDEcam };
  X['Tricep Pushdown'] = { k: [0, 1].map(i => st({ t: -8, ...ar(4, i ? 8 : 100, -.02) })), props: [{ k: 'cable', x: .48, y: 2.1, bar: 1 }], cam: SIDEcam };
  X['Skull Crusher'] = { k: [0, 1].map(i => onB({ ...ar(98, i ? 108 : 3, -.02) })), props: [{ k: 'bb', r: .13, h: .6 }, BENCH], cam: SIDEcam };
  X['Overhead Cable Extension'] = { k: [0, 1].map(i => stag({ t: -24, ...ar(158, i ? 4 : 112, -.03) })), props: [{ k: 'cable', x: -.75, y: 1.1 }], cam: SIDEcam };
  const wr = (i, o) => sit({ t: -30, h: [.52, i ? .72 : .66, .13], ew: [-.4, .2, .1], ...o });
  X['Wrist Curl'] = { k: [wr(0), wr(1)], props: [{ k: 'pad', x: -.35, y: .44, l: .60, a: 0 }, { k: 'bb', r: .10, h: .55 }], cam: SIDEcam }; X['Reverse Wrist Curl'] = { ...X['Wrist Curl'], cam: [40, 10] };
  X["Farmer's Carry"] = { k: [0, 1].map(i => ({ p: [0, .915, 0], t: -2, hc: [0, -.615, .09], [i ? 'L' : 'R']: { f: [.25, 0, .08], fa: -14 }, [i ? 'R' : 'L']: { f: [-.12, 0, .08], toe: 1, fa: 32 } })), props: [DB], cam: DEF };
  const BK = { hc: [-.09, .02, .16], e: [-.5, -1, .2] };
  X['Back Squat'] = { k: [sq(.93, -.02, -4, BK), sq(.44, -.27, -36, BK)], props: [{ k: 'bb', o: [-.02, .03, 0] }], cam: [28, 8] };
  const FR = { hc: [.17, .05, -.02], e: [1, -.4, .4] };
  X['Front Squat'] = { k: [sq(.93, 0, -1, FR), sq(.42, -.20, -20, FR)], props: [BBAR], cam: [28, 8] };
  const hk2 = (d) => ({ p: [-.22 + d * .10, .94 - d * .38, 0], t: 22, f: [.20, .06, .15], fa: -12, k: [1, .3, .2], hc: [.12, -.02, .10], e: [.2, -1, .4] });
  X['Hack Squat'] = { k: [hk2(0), hk2(1)], props: [{ k: 'pad', x: .10, y: .30, l: 1.35, a: 112, th: -.07 }, { k: 'pad', x: .05, y: .05, l: .40, a: 12 }], cam: SIDEcam };
  X['Hack Squat'].props[0] = { k: 'pad', x: -.10, y: .52, l: 1.35, a: 111, th: -.07, nl: 1 };
  const lp = d => ({ p: [0, .42, 0], t: 48, ...leg(d ? 116 : 84, d ? 102 : 12, .06), an: d ? -8 : 0, hc: [.02, -.50, .16], e: [-1, 0, .3] });
  X['Leg Press'] = { k: [lp(0), lp(1)], props: [{ k: 'pad', x: -.075, y: .34, l: .8, a: 138, th: -.07 }, { k: 'sled', a: 42 }], cam: SIDEcam };
  X['Leg Extension'] = { k: [0, 1].map(i => sit({ f: undefined, ...leg(84, i ? 4 : 88), hc: [0, -.52, .12], e: [-1, 0, .3] })), props: [...SEAT(100), { k: 'roll', o: [.06, .04, 0] }], cam: SIDEcam };
  X['Bulgarian Split Squat'] = { k: C['squat:4'].k.map(q => ({ ...q, hc: [.02, -.615, .06], e: [-1, 0, .1] })), props: [BB, DB], cam: [26, 8] };
  X['Romanian Deadlift'] = { k: [st({ p: [-.02, .94, 0], h: [.14, .80, .24], e: [-1, 0, .1] }), { p: [-.28, .88, 0], t: -72, f: [0, 0, .10], fa: 0, h: [.10, .47, .24], e: [-1, 0, .1], n: -14 }], props: [BBAR], cam: [28, 8] };
  X['Lying Leg Curl'] = { k: [0, 1].map(i => pro({ p: [0, .62, 0], ...leg(0, i ? 112 : 4), fa: undefined, an: 0, hc: [.34, .22, .02], e: [0, 0, 1] })), props: [{ k: 'pad', x: -.38, y: .50, l: 1.15, a: 0 }, { k: 'roll', o: [0, .09, 0] }], cam: SIDEcam };
  X['Seated Leg Curl'] = { k: [0, 1].map(i => sit({ f: undefined, t: 10, ...leg(94, i ? 100 : 6), hc: [.05, -.52, .12], e: [-1, 0, .3] })), props: [...SEAT(100), { k: 'roll', o: [0, -.09, 0] }], cam: SIDEcam };
  X['Hip Thrust'] = { k: [ht(52), ht(94)].map(q => { const j = J(q).hipR; return { ...q, h: [j[0] + (q.t > 80 ? .02 : .10), j[1] + .15, .30], hc: undefined, e: [-.4, -.4, 1] }; }), props: [HB, { k: 'bb', r: .225 }], cam: [30, 9] };
  X['Cable Glute Kickback'] = { k: [0, 1].map(i => ({ p: [0, .92, 0], t: -30, L: { f: [0, 0, .06], fa: 0 }, R: leg(i ? -8 : 44, i ? 8 : 24, .02), h: [.55, 1.15, .16], e: [-.2, -1, .3] })), props: [{ k: 'cable', x: .72, y: .12, one: 'R', j: 'an' }], cam: SIDEcam };
  const smc = { hc: [-.05, .06, .10], e: [-.3, -1, .3] };
  X['Standing Calf Raise'] = { k: [calf(-24, .18, smc), calf(48, .18, smc)], props: [STEP, { k: 'pad', x: -.13, y: 1.62, l: .22, a: 0, z: .3, nl: 1 }], cam: [28, 6] };
  X['Standing Calf Raise'].props.pop(); X['Standing Calf Raise'].props.push({ k: 'bb', r: .15, o: [.02, .02, 0] });
  const scr = fa => sit({ f: [.555, .14, .11], toe: 1, fa, h: [.46, .76, .11], e: [-1, -.3, .3], t: -8 });
  X['Seated Calf Raise'] = { k: [scr(-20), scr(38)], props: [bx(.48, .80, .14), { k: 'pad', x: -.13, y: .44, l: .40, a: 0 }], cam: SIDEcam };
  const hipm = z => sit({ f: undefined, fc: [.42, -.38, z], k: [.7, .6, z > .1 ? .7 : 0], hc: [0, -.50, .14], e: [-1, 0, .3] });
  X['Hip Adduction Machine'] = { k: [hipm(.36), hipm(-.05)], props: SEAT(105), cam: [64, 14] }; X['Hip Abduction Machine'] = { k: [hipm(-.05), hipm(.36)], props: SEAT(105), cam: [64, 14] };
  const cc = i => ({ p: [-.08, i ? .44 : .50, 0], t: -18, b: i ? 88 : 8, ...ank(-.46, .075, .10, 165), k: [1, 0, .05], hc: [.25, .27, -.10], e: [.4, -1, .5], n: i ? 18 : 4 });
  X['Cable Crunch'] = { k: [cc(0), cc(1)].map((q, i) => i ? { ...q, p: [-.12, .47, 0] } : q), props: [{ k: 'cable', x: .75, y: 2.05 }], cam: SIDEcam };
  const crn = i => lie({ f: [.46, 0, .11], fa: 0, k: [1, -.3, .1], b: i ? 38 : 0, n: i ? 10 : 4, hc: [.05, .24, .0], e: [-.1, .4, 1] });
  X['Crunch'] = { k: [crn(0), crn(1)], cam: [24, 10] };
  X['Cable Woodchopper'] = { k: [st({ y: -14, tw: -32, h: [.10, 1.62, .42], L: { h: [.10, 1.60, -.36] }, f: [0, 0, .22] }), st({ p: [0, .88, 0], y: 14, tw: 34, t: -10, h: [.30, .80, -.12], L: { h: [.30, .78, .18] }, f: [0, 0, .22] })], props: [{ k: 'cable', x: -.10, y: 2.05, z: .95, one: 'R' }], cam: [66, 8] };
  const rt = s => ({ p: [0, .12, 0], t: 38, b: 8, f: [.52, 0, .09], fa: -20, k: [1, .4, .05], tw: s * 34, hc: [.36, -.24, -.14], e: [-.6, -.6, .5], n: 8 });
  X['Russian Twist'] = { k: [rt(-1), rt(0), rt(1)], cam: [46, 12] };
  // names shared with a ladder step use that step's demo
  Object.assign(X, { 'Push-Up': C['pushup:4'], 'Chest Dip': C['dip:3'], 'Pull-Up': C['pullup:4'], 'Hanging Leg Raise': C['legraise:4'], 'Ab Wheel Rollout': C['core:3'] });
  X['Chin-Up'] = { k: chin(.20), props: [BAR], cam: [40, 8] };
  for (const m of [...Object.values(C), ...Object.values(X)]) if ((m.props || []).some(p => p.k === 'bar' && p.y > 2 && p.posts !== 0)) m.floor = 0;
  const REST = { k: [{ ...st(), hc: [.02, -.56, .22], e: [-1, 0, .3] }], cam: [60, 6], idle: 1 };
  return { C, X, REST, J };
})();
