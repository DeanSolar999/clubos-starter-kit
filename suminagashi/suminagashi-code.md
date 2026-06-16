# 墨流し · Suminagashi 互動水墨網頁

日式墨流（水墨marbling）風格的互動網頁。點擊滴墨、拖曳攪動水流，下方可換墨色、開關自動演出、洗い流す。

純前端、單一檔案，使用 WebGL2。把下面的程式碼存成 `index.html`，用瀏覽器打開即可。

```html
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>墨流し · Suminagashi</title>
<style>
  :root { color-scheme: light; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: #ece7da;
    font-family: "Hiragino Mincho ProN", "Noto Serif TC", "Songti TC", serif;
    -webkit-tap-highlight-color: transparent;
  }
  #c { display: block; width: 100vw; height: 100vh; touch-action: none; }

  /* 底部控制列：低調的半透明膠囊 */
  #bar {
    position: fixed; left: 50%; bottom: max(18px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    display: flex; align-items: center; gap: 10px;
    padding: 8px 12px;
    background: rgba(250, 248, 242, 0.55);
    backdrop-filter: blur(12px) saturate(1.1);
    -webkit-backdrop-filter: blur(12px) saturate(1.1);
    border: 1px solid rgba(120, 110, 90, 0.18);
    border-radius: 999px;
    box-shadow: 0 6px 22px rgba(60, 50, 30, 0.12);
    max-width: calc(100vw - 24px);
    box-sizing: border-box;
    user-select: none; -webkit-user-select: none;
  }
  .swatch {
    width: 22px; height: 22px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.6);
    box-shadow: 0 1px 3px rgba(0,0,0,0.25);
    cursor: pointer; flex: 0 0 auto;
    transition: transform .15s ease, box-shadow .15s ease;
  }
  .swatch.active { transform: scale(1.18); box-shadow: 0 0 0 2px rgba(80,60,30,0.5), 0 1px 4px rgba(0,0,0,0.3); }
  .sep { width: 1px; height: 22px; background: rgba(120,110,90,0.25); margin: 0 2px; flex: 0 0 auto; }
  .btn {
    font-size: 14px; color: #4a4233; white-space: nowrap;
    padding: 4px 10px; border-radius: 999px; cursor: pointer; flex: 0 0 auto;
    transition: background .15s ease, color .15s ease;
  }
  .btn:hover { background: rgba(120,110,90,0.12); }
  .btn.on { background: rgba(74,66,51,0.9); color: #f5f1e7; }
  @media (max-width: 420px) {
    #bar { gap: 7px; padding: 7px 9px; }
    .swatch { width: 19px; height: 19px; }
    .btn { font-size: 13px; padding: 4px 8px; }
  }
  #fallback {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    text-align: center; padding: 24px; color: #5a5040; font-size: 16px; line-height: 1.7;
  }
</style>
</head>
<body>
<canvas id="c"></canvas>

<div id="bar">
  <div class="swatch" data-ink="black" style="background:#1a1714"></div>
  <div class="swatch" data-ink="blue"  style="background:#1f3a5f"></div>
  <div class="swatch" data-ink="red"   style="background:#a3302a"></div>
  <div class="swatch" data-ink="green" style="background:#2f5134"></div>
  <div class="sep"></div>
  <div class="btn" id="cycle">巡り</div>
  <div class="btn on" id="auto">自動</div>
  <div class="btn" id="wash">洗い流す</div>
</div>

<div id="fallback">您的瀏覽器不支援 WebGL 2，<br>請改用較新的 Chrome / Safari / Edge 開啟。</div>

<script>
"use strict";
const canvas = document.getElementById('c');

// ---- 墨色定義：值代表「吸收量」，用 Beer-Lambert 讓墨像染進紙裡 ----
// black 吸收全部；其他保留自己的色相
const INKS = {
  black: [1.00, 1.05, 1.10],
  blue:  [1.20, 0.95, 0.25],
  red:   [0.25, 1.05, 1.15],
  green: [1.05, 0.30, 1.05],
};
const INK_ORDER = ['black', 'blue', 'red', 'green'];
let currentInk = 'black';
let cycleMode = false;
let cycleIdx = 0;
let autoMode = true;
let washing = 0;

// ---------------- WebGL 初始化 ----------------
const params = { alpha:false, depth:false, stencil:false, antialias:false, preserveDrawingBuffer:false };
const gl = canvas.getContext('webgl2', params);
if (!gl) { document.getElementById('fallback').style.display = 'flex'; document.getElementById('bar').style.display='none'; throw new Error('no webgl2'); }
gl.getExtension('EXT_color_buffer_float');
const supportLinear = gl.getExtension('OES_texture_float_linear');

const config = {
  SIM_RESOLUTION: 140,
  DYE_RESOLUTION: 1024,
  DENSITY_DISSIPATION: 0.12,   // 墨幾乎不褪，慢慢沉澱
  VELOCITY_DISSIPATION: 0.6,   // 水流會慢慢靜止
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 22,
  CURL: 24,                    // 漩渦強度
  SPLAT_RADIUS: 0.30,
  SPLAT_FORCE: 5200,
};

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s), src);
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
  return p;
}
function uniforms(p) {
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i=0;i<n;i++){ const name = gl.getActiveUniform(p,i).name; u[name]=gl.getUniformLocation(p,name); }
  return u;
}
class Program {
  constructor(vs, fs){ this.program = program(vs, fs); this.uniforms = uniforms(this.program); }
  bind(){ gl.useProgram(this.program); }
}

const baseVS = compile(gl.VERTEX_SHADER, `#version 300 es
precision highp float;
in vec2 aPosition; out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;
uniform vec2 texelSize;
void main(){
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`);

const fs = (src) => compile(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n' + src);

const clearFS = fs(`in vec2 vUv; uniform sampler2D uTexture; uniform float value; out vec4 o;
void main(){ o = value * texture(uTexture, vUv); }`);

const splatFS = fs(`in vec2 vUv; uniform sampler2D uTarget; uniform float aspectRatio;
uniform vec3 color; uniform vec2 point; uniform float radius; out vec4 o;
void main(){
  vec2 p = vUv - point.xy; p.x *= aspectRatio;
  vec3 splat = exp(-dot(p,p)/radius) * color;
  vec3 base = texture(uTarget, vUv).xyz;
  o = vec4(base + splat, 1.0);
}`);

const advectionFS = fs(`in vec2 vUv; uniform sampler2D uVelocity; uniform sampler2D uSource;
uniform vec2 texelSize; uniform float dt; uniform float dissipation; out vec4 o;
void main(){
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
  o = texture(uSource, coord) / (1.0 + dissipation * dt);
}`);

const divergenceFS = fs(`in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
uniform sampler2D uVelocity; out vec4 o;
void main(){
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`);

const curlFS = fs(`in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
uniform sampler2D uVelocity; out vec4 o;
void main(){
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  o = vec4(0.5 * ((R - L) - (T - B)), 0.0, 0.0, 1.0);
}`);

const vorticityFS = fs(`in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt; out vec4 o;
void main(){
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 vel = texture(uVelocity, vUv).xy;
  vel += force * dt;
  vel = clamp(vel, -1000.0, 1000.0);
  o = vec4(vel, 0.0, 1.0);
}`);

const pressureFS = fs(`in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
uniform sampler2D uPressure; uniform sampler2D uDivergence; out vec4 o;
void main(){
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float divergence = texture(uDivergence, vUv).x;
  o = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}`);

const gradientFS = fs(`in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
uniform sampler2D uPressure; uniform sampler2D uVelocity; out vec4 o;
void main(){
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 vel = texture(uVelocity, vUv).xy;
  vel.xy -= vec2(R - L, T - B);
  o = vec4(vel, 0.0, 1.0);
}`);

// ---- 顯示：把「吸收量」染進淡米色和紙，加上纖維、顆粒、暗角 ----
const displayFS = fs(`in vec2 vUv; uniform sampler2D uDye; uniform vec2 uResolution; out vec4 o;
float hash(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p+34.345); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y);
}
void main(){
  vec3 absorb = texture(uDye, vUv).rgb;
  // 淡米色和紙基底
  vec3 paper = vec3(0.918, 0.890, 0.815);
  // 纖維紋理（橫向細線）+ 顆粒
  float fiber = noise(vec2(vUv.x*420.0, vUv.y*60.0)) * 0.035;
  float grain = (hash(vUv*uResolution) - 0.5) * 0.025;
  paper += fiber - grain;
  // 墨染進紙裡
  vec3 col = paper * exp(-absorb * 1.35);
  // 墨緣稍微加深，模擬聚墨
  float edge = clamp(length(absorb), 0.0, 1.0);
  col *= 1.0 - edge * 0.04;
  // 很淡的邊緣暗角
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q,q) * 0.45;
  o = vec4(col, 1.0);
}`);

const blit = (() => {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, -1,1, 1,1, 1,-1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0,1,2, 0,2,3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  return (target) => {
    if (target == null) { gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    else { gl.viewport(0,0,target.width,target.height); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };
})();

function createFBO(w, h, internalFormat, format, type, filter) {
  gl.activeTexture(gl.TEXTURE0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0,0,w,h); gl.clear(gl.COLOR_BUFFER_BIT);
  const texelX = 1.0/w, texelY = 1.0/h;
  return { texture, fbo, width:w, height:h, texelX, texelY,
    attach(id){ gl.activeTexture(gl.TEXTURE0+id); gl.bindTexture(gl.TEXTURE_2D, texture); return id; } };
}
function createDoubleFBO(w,h,ifmt,fmt,type,filter){
  let fbo1 = createFBO(w,h,ifmt,fmt,type,filter);
  let fbo2 = createFBO(w,h,ifmt,fmt,type,filter);
  return { width:w, height:h, texelX:fbo1.texelX, texelY:fbo1.texelY,
    get read(){return fbo1;}, set read(v){fbo1=v;},
    get write(){return fbo2;}, set write(v){fbo2=v;},
    swap(){ const t=fbo1; fbo1=fbo2; fbo2=t; } };
}

const clearProg = new Program(baseVS, clearFS);
const splatProg = new Program(baseVS, splatFS);
const advectionProg = new Program(baseVS, advectionFS);
const divergenceProg = new Program(baseVS, divergenceFS);
const curlProg = new Program(baseVS, curlFS);
const vorticityProg = new Program(baseVS, vorticityFS);
const pressureProg = new Program(baseVS, pressureFS);
const gradientProg = new Program(baseVS, gradientFS);
const displayProg = new Program(baseVS, displayFS);

let dye, velocity, divergence, curlFBO, pressure;
const filtering = supportLinear ? gl.LINEAR : gl.NEAREST;

function getResolution(res){
  let aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
  if (aspect < 1) aspect = 1/aspect;
  const min = Math.round(res), max = Math.round(res*aspect);
  return gl.drawingBufferWidth > gl.drawingBufferHeight ? {width:max,height:min} : {width:min,height:max};
}
function initFramebuffers(){
  const simRes = getResolution(config.SIM_RESOLUTION);
  const dyeRes = getResolution(config.DYE_RESOLUTION);
  const rgba = { ifmt: gl.RGBA16F, fmt: gl.RGBA };
  const rg   = { ifmt: gl.RG16F, fmt: gl.RG };
  const r    = { ifmt: gl.R16F, fmt: gl.RED };
  const t = gl.HALF_FLOAT;
  dye = createDoubleFBO(dyeRes.width, dyeRes.height, rgba.ifmt, rgba.fmt, t, filtering);
  velocity = createDoubleFBO(simRes.width, simRes.height, rg.ifmt, rg.fmt, t, filtering);
  divergence = createFBO(simRes.width, simRes.height, r.ifmt, r.fmt, t, gl.NEAREST);
  curlFBO = createFBO(simRes.width, simRes.height, r.ifmt, r.fmt, t, gl.NEAREST);
  pressure = createDoubleFBO(simRes.width, simRes.height, r.ifmt, r.fmt, t, gl.NEAREST);
}

function resize(){
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.floor(window.innerWidth * dpr);
  const h = Math.floor(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
    initFramebuffers();
  }
}
resize();
window.addEventListener('resize', resize);

// ---------------- 模擬步進 ----------------
let lastTime = Date.now();
function step(dt){
  gl.disable(gl.BLEND);

  curlProg.bind();
  gl.uniform2f(curlProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(curlProg.uniforms.uVelocity, velocity.read.attach(0));
  blit(curlFBO);

  vorticityProg.bind();
  gl.uniform2f(vorticityProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(vorticityProg.uniforms.uVelocity, velocity.read.attach(0));
  gl.uniform1i(vorticityProg.uniforms.uCurl, curlFBO.attach(1));
  gl.uniform1f(vorticityProg.uniforms.curl, config.CURL);
  gl.uniform1f(vorticityProg.uniforms.dt, dt);
  blit(velocity.write); velocity.swap();

  divergenceProg.bind();
  gl.uniform2f(divergenceProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(divergenceProg.uniforms.uVelocity, velocity.read.attach(0));
  blit(divergence);

  clearProg.bind();
  gl.uniform1i(clearProg.uniforms.uTexture, pressure.read.attach(0));
  gl.uniform1f(clearProg.uniforms.value, config.PRESSURE);
  blit(pressure.write); pressure.swap();

  pressureProg.bind();
  gl.uniform2f(pressureProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(pressureProg.uniforms.uDivergence, divergence.attach(0));
  for (let i=0;i<config.PRESSURE_ITERATIONS;i++){
    gl.uniform1i(pressureProg.uniforms.uPressure, pressure.read.attach(1));
    blit(pressure.write); pressure.swap();
  }

  gradientProg.bind();
  gl.uniform2f(gradientProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(gradientProg.uniforms.uPressure, pressure.read.attach(0));
  gl.uniform1i(gradientProg.uniforms.uVelocity, velocity.read.attach(1));
  blit(velocity.write); velocity.swap();

  advectionProg.bind();
  gl.uniform2f(advectionProg.uniforms.texelSize, velocity.texelX, velocity.texelY);
  gl.uniform1i(advectionProg.uniforms.uVelocity, velocity.read.attach(0));
  gl.uniform1i(advectionProg.uniforms.uSource, velocity.read.attach(0));
  gl.uniform1f(advectionProg.uniforms.dt, dt);
  gl.uniform1f(advectionProg.uniforms.dissipation, config.VELOCITY_DISSIPATION);
  blit(velocity.write); velocity.swap();

  gl.uniform1i(advectionProg.uniforms.uVelocity, velocity.read.attach(0));
  gl.uniform1i(advectionProg.uniforms.uSource, dye.read.attach(1));
  gl.uniform2f(advectionProg.uniforms.texelSize, dye.texelX, dye.texelY);
  let diss = config.DENSITY_DISSIPATION;
  if (washing > 0) { diss = 3.2; washing -= dt; }   // 洗い流す：墨跡快速淡化
  gl.uniform1f(advectionProg.uniforms.dissipation, diss);
  blit(dye.write); dye.swap();
}

function render(){
  displayProg.bind();
  gl.uniform1i(displayProg.uniforms.uDye, dye.read.attach(0));
  gl.uniform2f(displayProg.uniforms.uResolution, canvas.width, canvas.height);
  blit(null);
}

// ---------------- 互動：滴墨 / 攪動 ----------------
function inkColor(name){ const c = INKS[name]; const s = 0.55; return [c[0]*s, c[1]*s, c[2]*s]; }

function splat(x, y, dx, dy, color){
  splatProg.bind();
  gl.uniform1i(splatProg.uniforms.uTarget, velocity.read.attach(0));
  gl.uniform1f(splatProg.uniforms.aspectRatio, canvas.width/canvas.height);
  gl.uniform2f(splatProg.uniforms.point, x, y);
  gl.uniform3f(splatProg.uniforms.color, dx, dy, 0.0);
  gl.uniform1f(splatProg.uniforms.radius, config.SPLAT_RADIUS/100.0);
  blit(velocity.write); velocity.swap();

  gl.uniform1i(splatProg.uniforms.uTarget, dye.read.attach(0));
  gl.uniform3f(splatProg.uniforms.color, color[0], color[1], color[2]);
  blit(dye.write); dye.swap();
}

function pickColor(){
  if (cycleMode){ const name = INK_ORDER[cycleIdx % INK_ORDER.length]; cycleIdx++; return inkColor(name); }
  return inkColor(currentInk);
}

let pointerDown = false, lastX = 0, lastY = 0, moved = false;
function toUV(e){
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left)/rect.width, y: 1.0 - (e.clientY - rect.top)/rect.height };
}
canvas.addEventListener('pointerdown', (e) => {
  pointerDown = true; moved = false;
  const p = toUV(e); lastX = p.x; lastY = p.y;
  // 點擊＝滴一滴墨（給一點點向下的初速，像墨落入水面）
  splat(p.x, p.y, 0, -12, pickColor());
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  const p = toUV(e);
  const dx = (p.x - lastX) * config.SPLAT_FORCE;
  const dy = (p.y - lastY) * config.SPLAT_FORCE;
  lastX = p.x; lastY = p.y; moved = true;
  splat(p.x, p.y, dx, dy, pickColor());
});
window.addEventListener('pointerup', () => { pointerDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------------- 自動演出 ----------------
let autoTimer = 0, autoInterval = 1.6;
function autoStep(dt){
  if (!autoMode) return;
  autoTimer += dt;
  if (autoTimer >= autoInterval){
    autoTimer = 0; autoInterval = 1.0 + Math.random()*1.8;
    const x = 0.2 + Math.random()*0.6, y = 0.2 + Math.random()*0.6;
    const a = Math.random()*Math.PI*2, mag = 1500 + Math.random()*2500;
    splat(x, y, Math.cos(a)*mag, Math.sin(a)*mag, pickColor());
  }
}

// ---------------- 主迴圈 ----------------
function loop(){
  const now = Date.now();
  let dt = (now - lastTime)/1000; if (dt > 0.0166) dt = 0.0166; if (dt <= 0) dt = 0.0166;
  lastTime = now;
  autoStep(dt);
  step(dt);
  render();
  requestAnimationFrame(loop);
}

// 開場：自動滴幾滴，畫面不會一片空白
function intro(){
  const seeds = [
    [0.5, 0.55, 0, -10, 'black'],
    [0.42, 0.48, 600, 300, 'blue'],
    [0.6, 0.5, -700, 200, 'red'],
  ];
  seeds.forEach((s,i)=> setTimeout(()=> splat(s[0], s[1], s[2], s[3], inkColor(s[4])), i*350));
}

// ---------------- 控制列 ----------------
const swatches = document.querySelectorAll('.swatch');
function setActiveSwatch(){
  swatches.forEach(sw => sw.classList.toggle('active', !cycleMode && sw.dataset.ink === currentInk));
}
swatches.forEach(sw => sw.addEventListener('click', () => {
  currentInk = sw.dataset.ink; cycleMode = false;
  document.getElementById('cycle').classList.remove('on');
  setActiveSwatch();
}));
document.getElementById('cycle').addEventListener('click', (e) => {
  cycleMode = !cycleMode; e.target.classList.toggle('on', cycleMode); setActiveSwatch();
});
document.getElementById('auto').addEventListener('click', (e) => {
  autoMode = !autoMode; e.target.classList.toggle('on', autoMode);
});
document.getElementById('wash').addEventListener('click', () => { washing = 1.4; });

setActiveSwatch();
intro();
loop();
</script>
</body>
</html>

```
