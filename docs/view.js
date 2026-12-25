// Small WebGL2 viewer for models exported from Solidry. No libraries.
(() => {
const store = {}, waiting = {};
window.SOLIDRY_MODEL = (name, head, b64) => {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  store[name] = {head, buf: u.buffer};
  (waiting[name] || []).forEach(f => f(store[name]));
};
const loadModel = name => new Promise((ok, bad) => {
  if (store[name]) return ok(store[name]);
  if (waiting[name]) return waiting[name].push(ok);
  waiting[name] = [ok];
  const s = document.createElement('script');
  s.src = (document.documentElement.dataset.base || '') + 'models/' + name + '.js'; s.onerror = bad; document.head.append(s);
});

const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  look(e, t, up) {
    const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  },
  persp(f, asp, n, r, sx, sy) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (n + f) / (n - f), 1]); }
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

const PLACE = `
uniform vec3 uLo; uniform float uScale; uniform vec3 uPivot, uPos; uniform mat3 uTurn; uniform float uTall;
vec3 rot(vec3 p){ return uTurn*p; }
vec3 place(vec3 a){ return rot((a*uScale+uLo)*vec3(1.,1.,uTall)-uPivot)+uPos; }`;
const SHADOWS = `
uniform highp sampler2DShadow uKeyMap, uTopMap; uniform mat4 uKey, uTop; uniform float uTexel;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float soft(highp sampler2DShadow m, mat4 mv, vec3 w, float rad, float bias){
  vec3 q=(mv*vec4(w,1.)).xyz*.5+.5; float a=ign(gl_FragCoord.xy)*6.2832, s=0.;
  for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.)*rad, t=float(i)*2.39996+a; s+=texture(m,vec3(q.xy+vec2(cos(t),sin(t))*r,q.z-bias)); }
  return s/12.; }`;
const SURF_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
uniform mat4 uVP; out vec3 vW, vN, vA; ${PLACE}
void main(){ vA=aPos*uScale+uLo; vW=place(aPos); vN=rot(aNor); gl_Position=uVP*vec4(vW,1.); }`;
const surfF = cut => `#version 300 es
precision highp float; in vec3 vW, vN, vA; out vec4 o; uniform sampler2D uPic; uniform vec4 uFrame; uniform float uShow;
uniform mat4 uVP; uniform vec3 uEye, uCol; uniform vec3 uBg; uniform float uGloss, uLayer; uniform vec4 uPool; uniform vec4 uClip; ${SHADOWS}
float box(vec3 d, vec3 l, vec2 h, float e){ vec3 u=normalize(cross(vec3(0.,0.,1.)+l.yzx*.01,l)), w=cross(l,u); float k=dot(d,l); if(k<.02) return 0.;
  vec2 p=abs(vec2(dot(d,u),dot(d,w))/k); vec2 s=1.-smoothstep(h-e,h+e,p); return s.x*s.y; }
const vec3 KEY=normalize(vec3(.55,-.62,.78)), RIM=normalize(vec3(-.75,.5,.28)), SIDE=normalize(vec3(-.6,-.75,.2));
vec3 studio(vec3 d, float e){ vec3 c=mix(vec3(.018),vec3(.11,.112,.12),smoothstep(-.3,1.,d.z));
  c+=vec3(1.,.97,.93)*2.6*box(d,KEY,vec2(.55,.34),e); c+=vec3(1.)*.8*box(d,RIM,vec2(.8,.16),e); c+=vec3(.55)*box(d,SIDE,vec2(.2,.7),e);
  return c+vec3(.2)*box(d,vec3(0.,0.,1.),vec2(.7,.7),e+.15); }
void main(){
  vec3 n=normalize(vN), v=normalize(uEye-vW); vec3 c;
  ${cut ? 'if(dot(uClip.xyz,vW)>uClip.w) discard;' : ''}
  if(!gl_FrontFacing) n=-n;
  float layer=uLayer; if(layer>0.){ float f=vW.z/.4, w=fwidth(f); float side=1.-abs(n.z); n=normalize(n+vec3(0.,0.,cos(f*6.2832)*.34*uLayer*side*(1.-smoothstep(.25,.7,w)))); }
  vec3 b=vW+n*.12; float key=soft(uKeyMap,uKey,b,.011,.0012), ao=soft(uTopMap,uTop,b+n*.6,.06,.003);
  ao=mix(.3,1.,ao); float nl=max(dot(n,KEY),0.)*(1.22-.75*smoothstep(-1.,1.,dot(vW.xy-uPool.xy,vec2(-.66,.75))/uPool.w));
  vec3 room=pow(uBg,vec3(2.2)); vec3 hemi=mix(room*.5+.05,room*.16+vec3(.36),n.z*.5+.5)*ao;
  c=uCol*(hemi+vec3(1.,.97,.93)*1.05*nl*key+vec3(.8,.9,1.)*.22*max(dot(n,RIM),0.)+.1*max(dot(n,SIDE),0.));
  float fr=.055+.7*pow(1.-max(dot(n,v),0.),5.); vec3 s=studio(reflect(-v,n),mix(.4,.07,uGloss));
  c+=s*fr*mix(.45,1.,key)*ao*(.6+uGloss);
  c=c*(1.+c*.06)/(1.+c*.55)*1.22;
  if(uShow>=0.){ vec2 q=(vA.xy-uFrame.xy)/uFrame.zw; c=pow(texture(uPic,vec2(q.x,1.-q.y)).rgb,vec3(2.2))*uShow+s*fr*.5; }
  o=vec4(pow(c,vec3(1./2.2))+(ign(gl_FragCoord.xy+7.)-.5)/255.,1.); }`;
// the cut surface: a sheet on the clip plane, drawn only where the stencil says "inside the body"
const CAP_V = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uMid; uniform vec4 uClip; uniform float uR; out vec3 vW;
void main(){ vec2 c=(vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.)*uR; vec3 n=uClip.xyz, u=abs(n.z)>.5?vec3(1.,0.,0.):vec3(0.,1.,0.), w=cross(n,u);
  vec3 m=uMid-n*(dot(n,uMid)-uClip.w); vW=m+u*c.x+w*c.y; gl_Position=uVP*vec4(vW,1.); }`;
const CAP_F = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec4 uClip; uniform vec3 uCol; ${SHADOWS}
void main(){ bool flat_=abs(uClip.z)>.5; vec2 p=flat_?vW.xy:vW.yz; float f=(p.x+p.y)/(flat_?1.2:2.6), a=abs(fract(f)-.5), w=fwidth(f);
  float line=1.-smoothstep(-.5,.5,(a-(flat_?.2:.06))/max(w,1e-4)); line=mix(line,flat_?.4:.12,smoothstep(.35,.9,w));
  float dark=1.-smoothstep(.05,.2,dot(uCol,vec3(.33))); vec3 base=uCol*.8+.02, ink=mix(uCol*.3,vec3(.42),dark); if(flat_) ink=uCol*.45;
  vec3 c=mix(base,ink,line)*mix(.75,1.,soft(uTopMap,uTop,vW+uClip.xyz*.4,.03,.002)); o=vec4(pow(c,vec3(1./2.2)),1.); }`;
const DEPTH_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec3 vW; ${PLACE}
void main(){ vW=place(aPos); gl_Position=uVP*vec4(vW,1.); }`;
const DEPTH_F = `#version 300 es
precision highp float; in vec3 vW; uniform vec4 uClip; void main(){ if(dot(uClip.xyz,vW)>uClip.w) discard; }`;
const EDGE_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; uniform mat4 uVP; uniform vec2 uPx; uniform float uW; out vec3 vW; ${PLACE}
void main(){ int k=gl_VertexID; float t=float(k>>1), s=float(k&1)*2.-1.; vec3 A=place(aA), B=place(aB); vec4 a=uVP*vec4(A,1.), b=uVP*vec4(B,1.);
  vec2 d=(b.xy/b.w-a.xy/a.w)/uPx; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); vec4 p=mix(a,b,t); vW=mix(A,B,t);
  p.xy+=vec2(-d.y,d.x)*s*uW*uPx*p.w; p.z-=.00012*p.w; gl_Position=p; }`;
const EDGE_F = `#version 300 es
precision highp float; in vec3 vW; uniform vec4 uClip, uInk; uniform float uGhost; out vec4 o;
void main(){ bool off=dot(uClip.xyz,vW)>uClip.w+.01; if(off!=(uGhost>.5)) discard; o=uInk; }`;
const FLOOR_V = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uMid; uniform float uR; out vec3 vW;
void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vW=vec3(uMid.xy+c*uR,uMid.z); gl_Position=uVP*vec4(vW,1.); }`;
const FLOOR_F = `#version 300 es
precision highp float; in vec3 vW; out vec4 o; uniform vec3 uMid,uBg; uniform float uR,uTable,uGrid; ${SHADOWS}
float ruled(vec2 p){ vec2 w=fwidth(p), a=abs(fract(p-.5)-.5)/max(w,1e-5); return (1.-min(min(a.x,a.y),1.))*(1.-smoothstep(.2,.6,max(w.x,w.y))); }
void main(){ float r=length(vW.xy-uMid.xy)/uR; if(r>.62) discard;
  float s=(1.-soft(uKeyMap,uKey,vW,.022,.001))*.34+(1.-soft(uTopMap,uTop,vW,.1,.002))*.3; s*=1.-smoothstep(.45,.62,r);
  vec3 c=pow(uBg,vec3(2.2)); c+=uTable*vec3(.034,.034,.037)*pow(1.-smoothstep(0.,.6,r),1.6); c*=mix(vec3(1.),c*.35+.12,s*(1.+uTable*.9)); c+=uGrid*(.035*ruled(vW.xy/10.)+.05*ruled(vW.xy/50.))*(1.-smoothstep(.12,.5,r)); o=vec4(pow(c,vec3(1./2.2))+(ign(gl_FragCoord.xy)-.5)/255.,1.); }`;

class View {
  constructor(canvas, keep) {
    const gl = this.gl = canvas.getContext('webgl2', {antialias: true, preserveDrawingBuffer: !!keep, alpha: false, stencil: true, powerPreference: 'high-performance'});
    if (!gl) throw new Error('no webgl2');
    this.canvas = canvas; this.models = {}; this.detail = 1; this.slow = 0;
    this.P = {surf: this.prog(SURF_V, surfF(false)), cut: this.prog(SURF_V, surfF(true)), depth: this.prog(DEPTH_V, DEPTH_F), cap: this.prog(CAP_V, CAP_F), edge: this.prog(EDGE_V, EDGE_F), floor: this.prog(FLOOR_V, FLOOR_F)};
    this.size = 2048; this.maps = [0, 1].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.size, this.size);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]);
      return {t, f};
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.empty = gl.createVertexArray();
    gl.enable(gl.DEPTH_TEST);
  }
  prog(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return {p, u};
  }
  async load(name) {
    if (this.models[name]) return this.models[name];
    const {head, buf} = await loadModel(name), gl = this.gl, m = {lo: head.lo, scale: head.scale, parts: {}};
    const vb = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    for (const q of head.parts) {
      const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 12, q.v);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, q.v + 8);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.b32 ? new Uint32Array(buf, q.i, q.ni) : new Uint16Array(buf, q.i, q.ni), gl.STATIC_DRAW);
      const ea = gl.createVertexArray(); gl.bindVertexArray(ea); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.UNSIGNED_SHORT, false, 16, q.e + k * 8); gl.vertexAttribDivisor(k, 1); }
      gl.bindVertexArray(null);
      m.parts[q.id] = {...q, va, ea, type: q.b32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT};
    }
    return this.models[name] = m;
  }
  // s: {cam:{yaw,pitch,dist,fov,at,sx,sy}, model, items:[{id,col,gloss,ink,pivot,pos,ang}], radius, floor, grid, clip, layer, ghost}
  render(s) {
    const gl = this.gl, c = this.canvas, dpr = s.px ? 1 : Math.min(devicePixelRatio || 1, 2) * this.detail, w = s.px ? s.px[0] : Math.round(c.clientWidth * dpr), h = s.px ? s.px[1] : Math.round(c.clientHeight * dpr);
    if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const {yaw, pitch, dist, fov, at, sx = 0, sy = 0} = s.cam, cp = Math.cos(pitch), eye = [at[0] + Math.cos(yaw) * cp * dist, at[1] + Math.sin(yaw) * cp * dist, at[2] + Math.sin(pitch) * dist];
    const up = [-Math.cos(yaw) * Math.sin(pitch), -Math.sin(yaw) * Math.sin(pitch), cp];
    const vp = this.vp = M.mul(M.persp(fov, w / h, Math.max(dist - s.radius * 6, dist * .04), dist + s.radius * 8, sx, sy), M.look(eye, at, up));
    const R = s.radius * 1.12, mid = s.mid || [0, 0, 0], light = (d, u) => M.mul(M.ortho(R, 0, R * 4), M.look([0, 1, 2].map(i => mid[i] + d[i] * R * 2), mid, u));
    const key = light(norm([.55, -.62, .78]), [0, 0, 1]), top = light([0, 0, 1], [0, 1, 0]), clip = s.clip || [0, 0, 1, 1e9], model = s.model;
    const put = (P, it) => {
      const own = it.model || model; gl.uniform3fv(P.u.uLo, own.lo); gl.uniform1f(P.u.uScale, own.scale); gl.uniform3fv(P.u.uPivot, it.pivot || [0, 0, 0]);
      gl.uniform3fv(P.u.uPos, it.pos || [0, 0, 0]); const c = Math.cos(it.ang || 0), n = Math.sin(it.ang || 0); gl.uniformMatrix3fv(P.u.uTurn, false, it.turn || [c, n, 0, -n, c, 0, 0, 0, 1]); gl.uniform1f(P.u.uTall, it.tall ?? 1);
    };
    let P = this.P.depth; gl.useProgram(P.p); gl.uniform4fv(P.u.uClip, clip); gl.viewport(0, 0, this.size, this.size);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    [key, top].forEach((m, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.maps[i].f); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(P.u.uVP, false, m);
      for (const it of s.items) { const q = (it.model || model).parts[it.id]; put(P, it); gl.bindVertexArray(q.va); gl.drawElements(gl.TRIANGLES, q.ni, q.type, 0); }
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(...s.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    this.maps.forEach((m, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, m.t); });
    const shade = P => { gl.uniform1i(P.u.uKeyMap, 0); gl.uniform1i(P.u.uTopMap, 1); gl.uniformMatrix4fv(P.u.uKey, false, key); gl.uniformMatrix4fv(P.u.uTop, false, top); gl.uniformMatrix4fv(P.u.uVP, false, vp); };
    P = s.clip ? this.P.cut : this.P.surf; gl.useProgram(P.p); shade(P); gl.uniform3fv(P.u.uEye, eye); gl.uniform3fv(P.u.uBg, s.bg); gl.uniform1f(P.u.uLayer, s.layer || 0); gl.uniform1i(P.u.uPic, 2); gl.uniform4f(P.u.uPool, mid[0], mid[1], 0, s.radius); if (s.clip) gl.uniform4fv(P.u.uClip, clip);
    for (const it of s.items) { const q = (it.model || model).parts[it.id]; put(P, it); gl.uniform3fv(P.u.uCol, it.col); gl.uniform1f(P.u.uGloss, it.gloss ?? .5); gl.uniform1f(P.u.uShow, it.pic ? it.show : -1); if (it.pic) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, it.pic); gl.uniform4fv(P.u.uFrame, it.frame); } gl.bindVertexArray(q.va); gl.drawElements(gl.TRIANGLES, q.ni, q.type, 0); }
    if (s.clip) for (const it of s.items) {
      const q = (it.model || model).parts[it.id]; P = this.P.depth; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.uniform4fv(P.u.uClip, clip); put(P, it);
      gl.enable(gl.STENCIL_TEST); gl.colorMask(false, false, false, false); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.stencilFunc(gl.ALWAYS, 0, 255);
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
      gl.bindVertexArray(q.va); gl.drawElements(gl.TRIANGLES, q.ni, q.type, 0);
      gl.colorMask(true, true, true, true); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.stencilFunc(gl.NOTEQUAL, 0, 255); gl.stencilOp(gl.ZERO, gl.ZERO, gl.ZERO);
      P = this.P.cap; gl.useProgram(P.p); shade(P); gl.uniform4fv(P.u.uClip, clip); gl.uniform3fv(P.u.uCol, it.col); gl.uniform3fv(P.u.uMid, mid); gl.uniform1f(P.u.uR, s.radius * 2);
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.STENCIL_TEST);
    }
    P = this.P.floor; gl.useProgram(P.p); shade(P); gl.uniform3fv(P.u.uMid, [at[0], at[1], s.floor || 0]); gl.uniform3fv(P.u.uBg, s.bg); gl.uniform1f(P.u.uR, s.radius * 3.6); gl.uniform1f(P.u.uTable, s.table || 0); gl.uniform1f(P.u.uGrid, s.grid || 0);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    P = this.P.edge; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.uniform2f(P.u.uPx, 2 / w, 2 / h); gl.uniform1f(P.u.uW, s.line || .55 * dpr); gl.uniform4fv(P.u.uClip, clip);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const g of s.ghost ? [0, 1] : [0]) {
      gl.uniform1f(P.u.uGhost, g); if (g) gl.disable(gl.DEPTH_TEST);
      for (const it of s.items) { const q = (it.model || model).parts[it.id]; put(P, it); gl.uniform4fv(P.u.uInk, g ? [...(s.ghostInk || [0, 0, 0]), s.ghost] : it.ink || [0, 0, 0, .6]); gl.bindVertexArray(q.ea); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.ne); }
    }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  // a drawn canvas that can lie on a part (item.pic with item.frame: left, bottom, width, height in mm)
  picture(canvas, t = this.gl.createTexture()) {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  }
  // called with the time between two frames: on a slow machine draw fewer pixels
  pace(ms) {
    if (ms <= 0 || ms > 250) return;
    this.slow = ms > 30 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 12 && this.detail > .5) { this.detail = Math.max(.5, this.detail * .8); this.slow = 0; }
  }
}
window.SolidryView = View;
})();
