'use strict';
/* The figure: one WebGL2 body that demonstrates every movement and doubles as the muscle map.
   Poses are described by where the hips, hands and feet are; two-bone IK does the rest, so contacts stay planted.
   Axes: +x forward, +y up, +z the body's right. In pose data, z is "outward" and mirrored for the left side. */
const Figure = (() => {
  const D2R = Math.PI / 180;
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = v => Math.hypot(v[0], v[1], v[2]);
  const nrm = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  // rotation = [x, y, z] column vectors
  const rmul = (R, v) => [R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2], R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2], R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2]];
  const rrot = (R, k, a) => { // rotate frame R about its own axis k by a degrees
    const c = Math.cos(a * D2R), s = Math.sin(a * D2R), i = (k + 1) % 3, j = (k + 2) % 3, o = [];
    o[k] = R[k]; o[i] = add([R[i][0] * c, R[i][1] * c, R[i][2] * c], R[j], s); o[j] = add([R[j][0] * c, R[j][1] * c, R[j][2] * c], R[i], -s); return o;
  };
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  /* ---------- skeleton ---------- */
  const O = { pel: [0, .95, 0], abd: [-.02, 1.06, 0], che: [-.02, 1.21, 0], hea: [-.02, 1.475, 0], sh: [-.012, 1.43, .178], hip: [0, .92, .095] };
  const UA = .29, FA = .265, GRIP = .075, TH = .43, SH = .411;
  const DEF = { p: [0, .95, 0], t: 0, y: 0, r: 0, b: 0, tw: 0, sb: 0, n: 0, sh: [0, 0], hc: [.03, -.60, .10], e: [-1, 0, .25], k: [1, 0, .12], fc: [0, -.84, .02], an: 0 };

  function limb(A, T, l1, l2, pole, leg) {
    let d = sub(T, A), L = len(d); const max = l1 + l2 - .002; const u = nrm(d);
    const over = Math.max(0, L - max); L = Math.min(Math.max(L, Math.abs(l1 - l2) + .01), max);
    let pp = add(pole, u, -dot(pole, u)); if (len(pp) < 1e-3) pp = add([0, 0, 1], u, -u[2]); pp = nrm(pp);
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const J = add(add(A, u, a), pp, h), E = add(A, u, L);
    const x0 = leg ? pp : [-pp[0], -pp[1], -pp[2]];
    const y1 = nrm(sub(A, J)), x1 = nrm(add(x0, y1, -dot(x0, y1))), z = cross(x1, y1);
    const y2 = nrm(sub(J, E)), x2 = cross(y2, z);
    return { J, E, R1: [x1, y1, z], R2: [x2, y2, z], over };
  }
  function solve(q) {
    const P = { ...DEF, ...q };
    const c = Math.cos(P.t * D2R), s = Math.sin(P.t * D2R);
    let Rp = [[c, s, 0], [-s, c, 0], [0, 0, 1]];
    if (P.y) Rp = rrot(Rp, 1, -P.y);
    if (P.r) Rp = rrot(Rp, 0, P.r);
    const bend = (R, f) => { let o = R; if (P.b) o = rrot(o, 2, -P.b * f); if (P.tw) o = rrot(o, 1, P.tw * f); if (P.sb) o = rrot(o, 0, P.sb * f); return o; };
    const Ra = bend(Rp, .5), Rc = bend(Rp, 1), Rh = P.n ? rrot(Rc, 2, -P.n) : Rc;
    const op = P.p, oa = add(op, rmul(Rp, sub(O.abd, O.pel))), oc = add(oa, rmul(Ra, sub(O.che, O.abd))), oh = add(oc, rmul(Rc, sub(O.hea, O.che)));
    const bones = [[Rp, op], [Ra, oa], [Rc, oc], [Rh, oh]]; const J = { pel: op, che: oc, head: add(oh, rmul(Rh, [.01, .2, 0])), neck: oh }; let slip = 0;
    for (const side of [1, -1]) {
      const S = side > 0 ? 'R' : 'L', q2 = { ...P, ...(P[S] || {}) }, m = v => [v[0], v[1], v[2] * side];
      const own = P[S] || {};
      const A = add(oc, rmul(Rc, m([O.sh[0] - O.che[0] + q2.sh[0], O.sh[1] - O.che[1] + q2.sh[1], O.sh[2]])));
      const pole = q2.ew ? m(q2.ew) : rmul(Rc, m(q2.e));
      const useW = own.h || (P.h && !own.hc);
      let T = useW ? m(q2.h) : add(A, rmul(Rc, m(q2.hc)));
      let arm, Rhand;
      if (q2.palm) { // palm flat on a surface; hd = finger direction, hn = surface normal
        const hd = nrm(m(q2.hd || [1, 0, 0])), hn = nrm(m(q2.hn || [0, 1, 0]));
        const w = add(add(T, hn, .038), hd, -.045);
        arm = limb(A, w, UA, FA, pole, false);
        const y = [-hd[0], -hd[1], -hd[2]], z = nrm(add([hn[0] * side, hn[1] * side, hn[2] * side], y, -dot([hn[0] * side, hn[1] * side, hn[2] * side], y)));
        Rhand = [cross(y, z), y, z];
      } else { arm = limb(A, T, UA, FA + GRIP, pole, false); arm.E = add(arm.J, nrm(sub(arm.E, arm.J)), FA); Rhand = arm.R2; }
      slip = Math.max(slip, useW ? arm.over : 0);
      bones[side > 0 ? 4 : 10] = [arm.R1, A]; bones[side > 0 ? 5 : 11] = [arm.R2, arm.J]; bones[side > 0 ? 6 : 12] = [Rhand, arm.E];
      J['sh' + S] = A; J['el' + S] = arm.J; J['wr' + S] = arm.E; J['gr' + S] = q2.palm ? T : add(arm.E, arm.R2[1], -GRIP);
      const Hp = add(op, rmul(Rp, m([0, -.03, O.hip[2]])));
      const kp = q2.kw ? m(q2.kw) : rmul(Rp, m(q2.k));
      const useF = own.f || (P.f && !own.fc);
      let AT, d, nn;
      if (q2.fa != null || useF) {
        const fa = (q2.fa || 0) * D2R, fx = q2.fx || 1, to = (q2.to || 0) * D2R * side;
        d = [Math.cos(fa) * fx, -Math.sin(fa), 0]; nn = [Math.sin(fa) * fx, Math.cos(fa), 0];
        if (to) { const r = v => [v[0] * Math.cos(to), v[1], v[2] + v[0] * Math.sin(to)]; d = r(d); nn = r(nn); }
        if (q2.fd) { d = nrm(m(q2.fd)); nn = nrm(m(q2.fn)); }
      }
      if (useF) AT = q2.toe ? add(add(m(q2.f), d, -.125), nn, .068) : add(m(q2.f), nn, .082);
      else AT = add(Hp, rmul(Rp, m(q2.fc)));
      const leg = limb(Hp, AT, TH, SH, kp, true);
      slip = Math.max(slip, useF ? leg.over : 0);
      let Rf;
      if (d) Rf = [d, nn, cross(d, nn)]; else Rf = rrot(leg.R2, 2, -q2.an);
      bones[side > 0 ? 7 : 13] = [leg.R1, Hp]; bones[side > 0 ? 8 : 14] = [leg.R2, leg.J]; bones[side > 0 ? 9 : 15] = [Rf, leg.E];
      J['hip' + S] = Hp; J['kn' + S] = leg.J; J['an' + S] = leg.E; J['to' + S] = add(add(leg.E, Rf[0], .15), Rf[1], -.06);
    }
    return { bones, J, slip };
  }
  // rest pose = the pose the mesh was sculpted in
  const A30 = Math.PI / 6;
  const REST = solve({ h: null, hc: [0, -.63 * Math.cos(A30), .63 * Math.sin(A30)], e: [-1, 0, 0], f: [-.02, 0, .10], fa: 0, k: [1, 0, 0], y: 0 });
  function skin(sol, out) { // 16 bones * 3 vec4 rows
    for (let i = 0; i < 16; i++) {
      const [R, o] = sol.bones[i], [Q, r] = REST.bones[i];
      for (let row = 0; row < 3; row++) {
        const a = R[0][row], b = R[1][row], c = R[2][row];
        const m0 = a * Q[0][0] + b * Q[1][0] + c * Q[2][0], m1 = a * Q[0][1] + b * Q[1][1] + c * Q[2][1], m2 = a * Q[0][2] + b * Q[1][2] + c * Q[2][2];
        const k = (i * 3 + row) * 4; out[k] = m0; out[k + 1] = m1; out[k + 2] = m2; out[k + 3] = o[row] - (m0 * r[0] + m1 * r[1] + m2 * r[2]);
      }
    }
    return out;
  }
  function mix(a, b, t) {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k] !== undefined ? a[k] : DEF[k], y = b[k] !== undefined ? b[k] : DEF[k];
      if (k === 'R' || k === 'L') o[k] = mix(a[k] || {}, b[k] || {}, t);
      else if (typeof x === 'number' && typeof y === 'number') o[k] = lerp(x, y, t);
      else if (Array.isArray(x) && Array.isArray(y)) o[k] = x.map((v, i) => lerp(v, y[i], t));
      else o[k] = t < .5 ? (x === undefined ? y : x) : (y === undefined ? x : y);
    }
    return o;
  }
  // phase 0..1 of a movement: start -> end -> start, with a short pause at both ends
  function poseAt(mv, ph) {
    const K = mv.k; if (K.length === 1) { return mix(K[0], K[0], 0); }
    let u = ph * 2; u = u > 1 ? 2 - u : u; u = clampN((u - .06) / .88); u = u * u * (3 - 2 * u);
    const s = u * (K.length - 1), i = Math.min(K.length - 2, Math.floor(s)); return mix(K[i], K[i + 1], s - i);
  }
  const clampN = v => v < 0 ? 0 : v > 1 ? 1 : v;

  /* ---------- props: line segments + black faces ---------- */
  function propGeo(mv, sol) {
    const L = [], F = [], J = sol.J;
    const line = (a, b, w = 1, c = .75) => L.push([a, b, w, c]);
    const face = (a, b, c, d) => F.push(a, b, c, a, c, d);
    const hexa = (v, w = 1, c = .7) => { // 8 corners: bit0 x, bit1 y, bit2 z
      for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) line(v[a], v[b], w, c);
      for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) face(v[a], v[b], v[d], v[e]);
    };
    const box = (x0, x1, y0, y1, z0, z1, w, c) => hexa([0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]), w, c);
    const ring = (o, ax, r, w = 1, c = .8, n = 24) => { const a = nrm(ax), u = nrm(Math.abs(a[1]) < .9 ? cross(a, [0, 1, 0]) : cross(a, [1, 0, 0])), v = cross(a, u); let p; for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI, q = add(add(o, u, Math.cos(t) * r), v, Math.sin(t) * r); if (p) line(p, q, w, c); p = q; } };
    for (const p of mv.props || []) {
      if (p.k === 'bar') { line([p.x, p.y, -.75], [p.x, p.y, .75], 2.2, 1); if (p.posts !== 0) for (const z of [-.75, .75]) line([p.x, 0, z], [p.x, p.y, z], 1, .35); }
      if (p.k === 'pbar') for (const z of [-p.z, p.z]) { line([p.x0, p.y, z], [p.x1, p.y, z], 2.2, 1); line([p.x0, 0, z], [p.x0, p.y, z], 1, .35); line([p.x1, 0, z], [p.x1, p.y, z], 1, .35); }
      if (p.k === 'box') box(p.x0, p.x1, p.y0 || 0, p.y1, p.z0 != null ? p.z0 : -(p.z || .3), p.z1 != null ? p.z1 : (p.z || .3), 1, .6);
      if (p.k === 'wall') { const z = .8, h = p.h || 2.1; for (let i = 0; i <= 10; i++) line([p.x, h * i / 10, -z], [p.x, h * i / 10, z], 1, .16); for (const s of [-z, 0, z]) line([p.x, 0, s], [p.x, h, s], 1, .3); }
      if (p.k === 'pad') { const a = p.a * D2R, u = [Math.cos(a), Math.sin(a), 0], n = [-u[1], u[0], 0], z = p.z || .15, th = p.th || .07; hexa([0, 1, 2, 3, 4, 5, 6, 7].map(i => { let v = add([p.x, p.y, 0], u, i & 1 ? p.l : 0); v = add(v, n, i & 2 ? 0 : -th); return [v[0], v[1], i & 4 ? z : -z]; }), 1, .6); if (!p.nl) { const m = add([p.x, p.y, 0], u, p.l / 2); line([m[0], 0, 0], [m[0], m[1] - th, 0], 1.4, .4); } }
      if (p.k === 'rings') for (const S of ['R', 'L']) { const g = J['gr' + S]; ring(g, [0, 0, 1], .09, 2, 1, 20); line(add(g, [0, .09, 0]), [p.x != null ? p.x : g[0], p.y || 2.6, (S === 'R' ? 1 : -1) * (p.z || .25)], 1, .5); }
      if (p.k === 'bb') { const a = J.grR, b = J.grL, d = nrm(sub(a, b)), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; const o = p.o ? add(c, p.o) : c, H = p.h || .78; line(add(o, d, -H), add(o, d, H), 2.2, 1); const r = p.r || .19; for (const s of [-1, 1]) for (const q of [.62, .66]) ring(add(o, d, s * (H - .78 + q)), d, r, 1.4, .95); }
      if (p.k === 'db') for (const S of p.one ? [p.one] : ['R', 'L']) { const g = J['gr' + S], R = sol.bones[S === 'R' ? 6 : 12][0], ax = p.ax ? nrm([p.ax[0], p.ax[1], p.ax[2] * (S === 'R' ? 1 : -1)]) : R[0]; line(add(g, ax, -.12), add(g, ax, .12), 2.4, 1); for (const q of [-.12, -.08, .08, .12]) ring(add(g, ax, q), ax, .055, 1.4, .95, 16); }
      if (p.k === 'cable') { const f = [p.x, p.y, p.z || 0]; for (const S of p.one ? [p.one] : ['R', 'L']) line([f[0], f[1], p.z ? f[2] * (S === 'R' ? 1 : -1) : 0], J[(p.j || 'gr') + S], 1.2, .8); box(p.x - .05, p.x + .05, 0, Math.max(2, p.y), p.z ? p.z - .03 : -.05, p.z ? p.z + .03 : .05, 1, .3); if (p.z) box(p.x - .05, p.x + .05, 0, Math.max(2, p.y), -p.z - .03, -p.z + .03, 1, .3); if (p.bar) line(add(J.grR, [0, 0, .12]), add(J.grL, [0, 0, -.12]), 2.2, 1); }
      if (p.k === 'wheel') { const c = [(J.grR[0] + J.grL[0]) / 2, .09, 0]; ring(c, [0, 0, 1], .09, 2, 1); line([c[0], .09, -.16], [c[0], .09, .16], 2.2, 1); }
      if (p.k === 'slide') for (const S of ['R', 'L']) if (!p.one || p.one === S) { const a = J['an' + S]; box(a[0] - .09, a[0] + .09, 0, .015, a[2] - .07, a[2] + .07, 1.2, .9); }
      if (p.k === 'plate') ring(p.at === 'head' ? add(J.head, p.o || [0, 0, 0]) : add([(J.grR[0] + J.grL[0]) / 2, (J.grR[1] + J.grL[1]) / 2, (J.grR[2] + J.grL[2]) / 2], p.o || [0, 0, 0]), p.ax || [1, 0, 0], .15, 1.6, 1);
      if (p.k === 'roll') { const c = add([(J.anR[0] + J.anL[0]) / 2, (J.anR[1] + J.anL[1]) / 2, 0], p.o || [0, 0, 0]); for (const z of [-.24, .24]) ring([c[0], c[1], z], [0, 0, 1], .055, 1.4, .8, 16); line([c[0], c[1] + .055, -.24], [c[0], c[1] + .055, .24], 1, .8); line([c[0], c[1] - .055, -.24], [c[0], c[1] - .055, .24], 1, .8); }
      if (p.k === 'towel') for (const S of p.one ? [p.one] : ['R', 'L']) { const g = J['gr' + S]; line([p.x, p.y, g[2]], add(g, [0, -.12, 0]), 4, .8); }
      if (p.k === 'sled') { const c = [(J.anR[0] + J.anL[0]) / 2, (J.anR[1] + J.anL[1]) / 2, 0], a = p.a * D2R, u = [Math.cos(a), Math.sin(a), 0], n = [-u[1], u[0], 0], o = add(c, u, .10); hexa([0, 1, 2, 3, 4, 5, 6, 7].map(i => { let v = add(o, u, i & 1 ? .04 : 0); v = add(v, n, i & 2 ? .3 : -.2); return [v[0], v[1], i & 4 ? .32 : -.32]; }), 1.2, .8); }
    }
    if (mv.floor !== 0) { const c = sol.J.pel[0]; const x0 = Math.round((mv.cx != null ? mv.cx : 0) * 4) / 4; for (let i = -6; i <= 6; i++) { line([x0 + i * .25, 0, -.75], [x0 + i * .25, 0, .75], 1, i % 2 ? .12 : .22); if (i % 2 === 0) line([x0 - 1.5, 0, i * .125], [x0 + 1.5, 0, i * .125], 1, .16); } }
    return { L, F };
  }

  /* ---------- WebGL ---------- */
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aM; layout(location=3) in vec4 aB; layout(location=4) in vec4 aW; layout(location=5) in float aE;
  uniform vec4 uB[48]; uniform mat4 uVP; uniform mat3 uV;
  out vec3 vR; out vec3 vN; flat out int vM; out float vE; out vec3 vW;
  void main(){ vec4 p=vec4(aP,1.); vec3 q=vec3(0.),n=vec3(0.);
    for(int i=0;i<4;i++){ int b=int(aB[i]+.5)*3; float w=aW[i]; q+=w*vec3(dot(uB[b],p),dot(uB[b+1],p),dot(uB[b+2],p)); n+=w*vec3(dot(uB[b].xyz,aN),dot(uB[b+1].xyz,aN),dot(uB[b+2].xyz,aN)); }
    vR=aP; vN=uV*normalize(n); vM=int(aM+.5); vE=aE; vW=q; gl_Position=uVP*vec4(q,1.); }`;
  const FS = `#version 300 es
  precision highp float;
  in vec3 vR; in vec3 vN; flat in int vM; in float vE; in vec3 vW; out vec4 o;
  uniform vec4 uC[23]; uniform float uT; uniform int uMode; uniform float uPx; uniform float uGrow;
  float h(float n){ return fract(sin(n*91.345)*47453.5453); }
  float ln(float v,float w){ float f=fwidth(v)+1e-5; float d=abs(fract(v-.5)-.5)/f; return mix(1.-smoothstep(w*.5,w*.5+.9,d),.42,smoothstep(.22,.5,f)); }
  void main(){
    vec3 n=normalize(vN); float fz=clamp(abs(n.z),0.,1.); float rim=pow(1.-fz,2.2);
    float key=clamp(dot(n,normalize(vec3(-.45,.55,.75)))*.5+.5,0.,1.);
    if(uMode==1){ float l=ln(vR.y*46.,1.1); float a=l*(.25+.75*rim)+rim*.35; o=vec4(uC[0].rgb*a,a); return; }
    vec4 c=uC[vM]; float a=c.a;
    if(uMode==2){ if(a<.95||c.r-c.b<.5) discard; float l=ln(vR.y*46.,1.2); float k=(.10+.42*l)*uGrow; o=vec4(c.rgb*k,k); return; }
    float base=ln(vR.y*58.,1.0)*(.10+.34*key)+rim*.34;
    float seam=(1.-smoothstep(.0,.42,vE))*.0;
    vec3 col=vec3(.86,.87,.85)*(base*(1.-.65*a)+.012+.05*key);
    if(a>.001){
      float id=floor(vR.y*230.+abs(vR.z)*18.); float bar=mix(step(h(id),.30+.62*a),.30+.62*a,smoothstep(.3,1.2,fwidth(vR.y)*230.));
      float ed=smoothstep(.02,.40,vE);
      float lit=(.16+.95*key*key)*(.30+.70*bar)+rim*.25;
      col+=c.rgb*pow(a,.7)*lit*ed;
      col+=c.rgb*(1.-smoothstep(.0,.30,abs(vE-.18)*4.))*a*.10;
    } else col*=mix(.55,1.,smoothstep(.0,.35,vE));
    o=vec4(col,1.); }`;
  const LVS = `#version 300 es
  precision highp float; layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aD; uniform mat4 uVP; uniform vec2 uR; out float vC;
  void main(){ vec4 a=uVP*vec4(aA,1.),b=uVP*vec4(aB,1.); vec2 p=a.xy/a.w,q=b.xy/b.w; vec2 d=(q-p)*uR; d=length(d)>1e-4?normalize(d):vec2(1.,0.); vec4 c=aD.x<.5?a:b; vec2 n=vec2(-d.y,d.x)*aD.y*aD.z; c.xy+=n/uR*c.w; c.z-=.0004*c.w; vC=aD.w; gl_Position=c; }`;
  const LFS = `#version 300 es
  precision highp float; in float vC; out vec4 o; uniform vec3 uK; void main(){ o=vec4(uK*vC,vC); }`;

  let gl, cv, prog, lprog, vao, nIdx, lbuf, fbuf, lvao, fvao, U = {}, LU = {}, ready = false, waiting = [], raw = null;
  const boneBuf = new Float32Array(192), colBuf = new Float32Array(92);
  function compile(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
    gl.linkProgram(p); return p;
  }
  function setup() {
    gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) return false;
    prog = compile(VS, FS); lprog = compile(LVS, LFS);
    for (const k of ['uB', 'uVP', 'uV', 'uC', 'uT', 'uMode', 'uPx', 'uGrow']) U[k] = gl.getUniformLocation(prog, k);
    for (const k of ['uVP', 'uR', 'uK']) LU[k] = gl.getUniformLocation(lprog, k);
    const dv = new DataView(raw), nv = dv.getUint32(4, true); nIdx = dv.getUint32(8, true);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(raw, 16, nv * 20), gl.STATIC_DRAW);
    // positions are int16 scaled by 1/16000 -> normalised attribute times 32767/16000 would drift; use a converted buffer
    const pos = new Float32Array(nv * 3), i16 = new DataView(raw, 16); for (let i = 0; i < nv; i++) for (let d = 0; d < 3; d++) pos[i * 3 + d] = i16.getInt16(i * 20 + d * 2, true) / 16000;
    Figure.rest = pos; Figure.labels = new Uint8Array(nv); for (let i = 0; i < nv; i++) Figure.labels[i] = i16.getUint8(i * 20 + 9); Figure.nv = nv;
    Figure.wts = new Uint8Array(raw, 16, nv * 20);
    const st = 20; gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, st, 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, st, 9);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, st, 10); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, st, 14); gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.UNSIGNED_BYTE, true, st, 18);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(raw, 16 + nv * 20, nIdx * 2), gl.STATIC_DRAW);
    lvao = gl.createVertexArray(); gl.bindVertexArray(lvao); lbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lbuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    gl.bindVertexArray(null); return true;
  }
  async function init(url) {
    cv = document.createElement('canvas'); cv.width = cv.height = 16;
    try { raw = await (await fetch(url)).arrayBuffer(); if (!setup()) return false; } catch (e) { console.warn('figure:', e); return false; }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    cv.addEventListener('webglcontextrestored', () => { ready = setup(); });
    ready = true; waiting.forEach(f => f()); waiting = []; return true;
  }
  const onReady = f => ready ? f() : waiting.push(f);

  function camera(c, w, h) { // c: {yaw, pitch, at:[x,y,z], r: half-size to fit}
    const cy = Math.cos(c.yaw * D2R), sy = Math.sin(c.yaw * D2R), cp = Math.cos(c.pitch * D2R), sp = Math.sin(c.pitch * D2R);
    const z = [sy * cp, sp, cy * cp], x = [cy, 0, -sy], y = cross(z, x);
    const fov = 20 * D2R, asp = w / h, dist = c.r / Math.tan(fov / 2);
    const e = add(c.at, z, dist), n = dist * .3, f = dist * 2.2, t = 1 / Math.tan(fov / 2);
    const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
    const P = [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
    const M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + j] * V[i * 4 + k]; M[i * 4 + j] = s; }
    return { VP: M, V3: new Float32Array([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]), project: p => { const X = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], Y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], W = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [(X / W * .5 + .5) * w, (.5 - Y / W * .5) * h, W]; } };
  }
  function drawBody(sol, cam, cols, mode, t, grow) {
    gl.useProgram(prog); gl.bindVertexArray(vao); skin(sol, boneBuf);
    gl.uniform4fv(U.uB, boneBuf); gl.uniformMatrix4fv(U.uVP, false, cam.VP); gl.uniformMatrix3fv(U.uV, false, cam.V3); gl.uniform4fv(U.uC, cols); gl.uniform1f(U.uT, t || 0); gl.uniform1i(U.uMode, mode); gl.uniform1f(U.uGrow, grow || 0);
    gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
  }
  // opts: {w,h, pose, mv, cam, cols, ghost, ghostMv, t, lw}
  function render(o) {
    if (!ready) return null;
    const { w, h } = o; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const cam = camera(o.cam, w, h), sol = solve(o.pose);
    drawBody(sol, cam, o.cols, 0, o.t);
    if (o.mv) {
      const { L, F } = propGeo(o.mv, sol), lw = o.lw || 1; const n = L.length * 6, buf = new Float32Array((n + F.length) * 10); let k = 0;
      const put = (a, b, end, side, wd, c) => { buf.set(a, k); buf.set(b, k + 3); buf[k + 6] = end; buf[k + 7] = side; buf[k + 8] = wd * lw; buf[k + 9] = c; k += 10; };
      for (const v of F) put(v, v, 0, 0, 0, 0);
      for (const [a, b, wd, c] of L) { put(a, b, 0, 1, wd, c); put(a, b, 0, -1, wd, c); put(a, b, 1, 1, wd, c); put(a, b, 1, 1, wd, c); put(a, b, 0, -1, wd, c); put(a, b, 1, -1, wd, c); }
      gl.useProgram(lprog); gl.bindVertexArray(lvao); gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
      gl.uniformMatrix4fv(LU.uVP, false, cam.VP); gl.uniform2f(LU.uR, w, h); gl.uniform3f(LU.uK, .92, .92, .9);
      if (F.length) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); gl.drawArrays(gl.TRIANGLES, 0, F.length); gl.disable(gl.POLYGON_OFFSET_FILL); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, F.length, n); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (o.xray) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); drawBody(sol, cam, o.cols, 2, o.t, o.xray); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
    if (o.ghost) {
      const g = solve(o.ghost); colBuf.fill(0); colBuf[0] = .30; colBuf[1] = .50; colBuf[2] = 1; colBuf[3] = 1;
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); drawBody(g, cam, colBuf, 1, 0); gl.colorMask(true, true, true, true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthFunc(gl.LEQUAL); drawBody(g, cam, colBuf, 1, 0); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
    }
    return { sol, cam, canvas: cv };
  }
  // camera framing that holds the whole movement (and the previous variation, when comparing)
  function fit(mv, others = []) {
    let lo = [9, 9, 9], hi = [-9, -9, -9]; const eat = (p, m) => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - m); hi[i] = Math.max(hi[i], p[i] + m); } };
    for (const m of [mv, ...others]) for (const ph of [0, .25, .5]) { const s = solve(poseAt(m, ph)); for (const k in s.J) eat(s.J[k], k === 'head' ? .14 : .07); }
    for (const p of mv.props || []) { if (p.k === 'bar') eat([p.x, p.y, 0], .06); if (p.k === 'box') { eat([Math.max(p.x0, lo[0] - .1), p.y1, 0], 0); eat([Math.min(p.x1, hi[0] + .1), 0, 0], 0); } if (p.k === 'wall') eat([p.x, 0, 0], .02); if (p.k === 'bb') eat([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, .5], 0); }
    if (mv.floor !== 0) eat([(lo[0] + hi[0]) / 2, 0, 0], 0);
    const c = mv.cam || [-28, 9], at = lo.map((v, i) => (v + hi[i]) / 2); const yw = c[0] * D2R;
    const sx = Math.abs(Math.cos(yw)) * (hi[0] - lo[0]) + Math.abs(Math.sin(yw)) * (hi[2] - lo[2]), sy = (hi[1] - lo[1]) + .12 * (hi[0] - lo[0]);
    return { yaw: c[0], pitch: c[1], at, sx: sx / 2, sy: sy / 2 };
  }
  const fitR = (f, w, h) => Math.max(f.sy, f.sx / (w / h)) * 1.07; // half-height that shows it all
  const angle = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, dot(nrm(sub(a, b)), nrm(sub(c, b)))))) / D2R;
  // CPU skinning of one vertex (for tap-to-pick on the body map)
  function pick(sol, cam, px, py, maxd) {
    skin(sol, boneBuf); const W = Figure.wts, R = Figure.rest; let best = 0, bz = 1e9, bd = maxd * maxd;
    for (let i = 0; i < Figure.nv; i += 1) { const m = Figure.labels[i]; if (!m) continue; const b = W[i * 20 + 10] * 12, x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2];
      const q = [0, 4, 8].map(r => boneBuf[b + r] * x + boneBuf[b + r + 1] * y + boneBuf[b + r + 2] * z + boneBuf[b + r + 3]); const s = cam.project(q); const d = (s[0] - px) ** 2 + (s[1] - py) ** 2;
      if (d < bd * 1.0 && (s[2] < bz - .06 || (d < bd * .5 && s[2] < bz + .06))) { bz = Math.min(bz, s[2]); best = m; if (d < bd * .5) bd = Math.max(d, 16); } }
    return best;
  }
  // where a muscle sits on screen (the side nearer to the camera)
  const _ci = {};
  function centroid(sol, cam, label) {
    const ids = _ci[label] ||= (() => { const o = []; for (let i = 0; i < Figure.nv; i++) if (Figure.labels[i] === label) o.push(i); const st = Math.max(1, Math.floor(o.length / 160)); return o.filter((_, i) => i % st === 0); })();
    skin(sol, boneBuf); const R = Figure.rest, W = Figure.wts, acc = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], vz = [cam.V3[2], cam.V3[5], cam.V3[8]], i8 = v => (v > 127 ? v - 256 : v) / 127;
    for (const i of ids) { const b = W[i * 20 + 10] * 12, x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2], a = acc[z >= 0 ? 0 : 1]; for (let r = 0; r < 3; r++) { const k = b + r * 4; a[r] += boneBuf[k] * x + boneBuf[k + 1] * y + boneBuf[k + 2] * z + boneBuf[k + 3]; a[4] += vz[r] * (boneBuf[k] * i8(W[i * 20 + 6]) + boneBuf[k + 1] * i8(W[i * 20 + 7]) + boneBuf[k + 2] * i8(W[i * 20 + 8])); } a[3]++; }
    const s = acc.filter(a => a[3]).map(a => [...cam.project([a[0] / a[3], a[1] / a[3], a[2] / a[3]]), a[4] / a[3]]); return s.sort((a, b) => a[2] - b[2])[0] || null;
  }
  return { init, onReady, centroid, solve, poseAt, render, fit, fitR, angle, pick, mix, camera, get ready() { return ready; } };
})();
