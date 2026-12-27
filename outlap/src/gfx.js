// Renderer core: shared uniforms, patched three.js shader chunks (sun shadows, aerial haze, blur mask), sky and image based light.
import * as THREE from '../vendor/three.module.js';
export { THREE };
function noiseTex() { const n = 256, a = new Uint8Array(n * n); let s = 77; for (let i = 0; i < n * n; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s >>> 24; } const t = new THREE.DataTexture(a, n, n, THREE.RedFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-.74, .24, -.62) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uWet: { value: 0 }, uRain: { value: 0 },
  uShF: { value: null }, uShS: { value: null }, uShA: { value: null }, uShB: { value: null }, uMF: { value: new THREE.Matrix4() }, uMS: { value: new THREE.Matrix4() }, uMA: { value: new THREE.Matrix4() }, uMB: { value: new THREE.Matrix4() }, uShTx: { value: new THREE.Vector4(1, 1, 1, 1) },
  uFogTex: { value: null }, uFog: { value: new THREE.Vector4(.00016, .012, 20, 1) }, uSkyOff: { value: 0 }, uTrk: { value: null }, uTrkI: { value: new THREE.Vector4() }, uLogos: { value: null }, uProbe: { value: null }, uProbeK: { value: 0 }, uPlayer: { value: new THREE.Vector3() }, uLine: { value: new THREE.Vector4() }, uNz: { value: null }, uNq: { value: null }, uOct: { value: null }, uFogOct: { value: null }, uFlT: { value: null }, uPc: { value: null }, uPd: { value: null }, uPvp: { value: new THREE.Matrix4() }, uSsr: { value: 0 }, uFlP: { value: new THREE.Vector4(0, 0, 0, 0) },
};
U.uNz.value = noiseTex();
const C = THREE.ShaderChunk;
export const GLSL_NOISE = /* glsl */`
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
#ifdef LITE
uniform sampler2D uNq;
float vn(vec2 p){return texture2D(uNq,p*.015625).r;}
float fbm(vec2 p){return texture2D(uNq,p*.03125).g;}
#else
uniform sampler2D uNz;
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uNz,(i+f+.5)*.00390625,0.).r;}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s/.9375;}
#endif
`;
export const GLSL_FOG = /* glsl */`
uniform vec4 uFog;
#ifdef LITE
uniform sampler2D uFogOct;
vec3 fogColor3(vec3 v){v/=abs(v.x)+abs(v.y)+abs(v.z);vec2 p=v.y>=0.?v.xz:(1.-abs(v.zx))*vec2(v.x>=0.?1.:-1.,v.z>=0.?1.:-1.);return textureLod(uFogOct,p*.5+.5,0.).rgb;}
#else
uniform sampler2D uFogTex; uniform float uSkyOff;
vec3 fogColor3(vec3 v){return texture2D(uFogTex,vec2(atan(v.z,v.x)*.15915494+uSkyOff,clamp(asin(clamp(v.y,-1.,1.))*.63661977,.03,.97))).rgb;}
#endif
vec3 haze(vec3 col,vec3 wp,vec3 cam){vec3 d=wp-cam;float L=length(d);vec3 v=d/max(L,1e-4);float q=d.y*uFog.y;float h0=exp(-uFog.y*max(cam.y-uFog.z,-20.));float t=abs(q)>1e-3?(1.-exp(-q))/q:1.;float f=1.-exp(-uFog.x*L*h0*t);return mix(col,fogColor3(v),clamp(f*uFog.w,0.,1.));}
`;
export const GLSL_SHADOW = /* glsl */`
uniform highp sampler2DShadow uShF,uShS,uShA,uShB; uniform mat4 uMF,uMS,uMA,uMB; uniform vec4 uShTx; uniform vec3 uSunDir;
float pcf9(highp sampler2DShadow m,vec3 c,float t){float s=0.;s+=texture(m,c)*4.;s+=(texture(m,c+vec3(t,0,0))+texture(m,c-vec3(t,0,0))+texture(m,c+vec3(0,t,0))+texture(m,c-vec3(0,t,0)))*2.;s+=texture(m,c+vec3(t,t,0))+texture(m,c+vec3(-t,t,0))+texture(m,c+vec3(t,-t,0))+texture(m,c+vec3(-t,-t,0));return s*.0625;}
float pcf4(highp sampler2DShadow m,vec3 c,float t){t*=.6;return (texture(m,c+vec3(t,t*.4,0))+texture(m,c+vec3(-t*.4,t,0))+texture(m,c+vec3(-t,-t*.4,0))+texture(m,c+vec3(t*.4,-t,0)))*.25;}
#ifdef LITE
#define PS pcf4
#define PF(m,c,t) texture(m,c)
#else
#define PS pcf9
#define PF pcf4
#endif
float sunShadow(vec3 wp,vec3 n,float extra){
#if defined(LITE)&&!defined(TRANS)
  if(dot(n,uSunDir)<=0.)return 0.;
#endif
  float nl=clamp(dot(n,uSunDir),0.,1.),so=sqrt(1.-nl*nl);
  vec3 c=(uMS*vec4(wp+n*(.10+.16*so)+uSunDir*extra,1.)).xyz;vec2 e=abs(c.xy-.5)*2.;float k=smoothstep(.99,.88,max(e.x,e.y)),s=1.;
  if(k>0.)s=PS(uShS,c,uShTx.y*1.15);
  if(k<1.){vec3 f=(uMF*vec4(wp+n*(.5+.8*so)+uSunDir*extra,1.)).xyz;e=abs(f.xy-.5)*2.;float sf=max(e.x,e.y)<1.?PF(uShF,f,uShTx.x*1.6):1.;s=mix(sf,s,k);}
#ifndef NO_DYN_SHADOW
  c=(uMA*vec4(wp+n*(.012+.03*so),1.)).xyz;e=abs(c.xy-.5)*2.;float ka=smoothstep(1.,.86,max(e.x,e.y)),d=1.;
  if(ka>0.&&c.z<1.)d=PS(uShA,c,uShTx.z*1.3);
  if(ka<1.){vec3 b=(uMB*vec4(wp+n*(.05+.12*so),1.)).xyz;e=abs(b.xy-.5)*2.;float sb=max(e.x,e.y)<1.?PF(uShB,b,uShTx.w*1.6):1.;d=mix(sb,d,ka);}
  s=min(s,d);
#endif
  return s;}
`;
// every lit material goes through these
C.fog_pars_fragment = /* glsl */`
#ifdef STANDARD
uniform float uTime,uWet,uRain; vec3 wpos,wgn; float gShadow=1.,gAO=1.,gMask=1.,gTrans=0.,gShX=0.,gSpec=0.; vec3 gTransCol=vec3(0.);
${GLSL_NOISE}${GLSL_FOG}${GLSL_SHADOW}
uniform sampler2D uFlT;uniform vec4 uFlP;
float flood(vec3 p){return uFlP.w<.5?1.:textureLod(uFlT,(p.xz-uFlP.xy)*uFlP.z+.5,0.).r;}
vec3 toWorldDir(vec3 v){return (vec4(v,0.)*viewMatrix).xyz;}
vec3 toViewDir(vec3 v){return (viewMatrix*vec4(v,0.)).xyz;}
#endif
`;
C.fog_pars_vertex = ''; C.fog_vertex = '';
C.logdepthbuf_fragment = C.logdepthbuf_fragment + /* glsl */`
#ifdef STANDARD
 wpos=cameraPosition+toWorldDir(-vViewPosition);
#endif
`;
C.fog_fragment = /* glsl */`
#ifdef STANDARD
 gl_FragColor.rgb=haze(min(gl_FragColor.rgb,vec3(60.)),wpos,cameraPosition);gl_FragColor.rgb/=1.+max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b))*.25;gl_FragColor.a*=gMask;
#endif
`;
C.lights_fragment_begin = C.lights_fragment_begin.replace('IncidentLight directLight;', /* glsl */`IncidentLight directLight;
 wgn=toWorldDir(geometryNormal); gShadow=sunShadow(wpos,wgn,gShX);`).replace('getDirectionalLightInfo( directionalLight, directLight );', /* glsl */`getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=gShadow*flood(wpos);
 #ifdef TRANS
 { float bk=clamp(-dot(geometryNormal,directLight.direction),0.,1.), fw=pow(clamp(dot(-geometryViewDir,directLight.direction),0.,1.),5.); reflectedLight.directDiffuse+=directLight.color*gTransCol*(bk*.42+.10+fw*.55)*gTrans*RECIPROCAL_PI; }
 #endif`);
C.aomap_fragment = C.aomap_fragment + /* glsl */`
#ifdef STANDARD
 reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=mix(gAO,1.,.25)*mix(1.,gShadow*.45+.55,.6);
 #ifdef USE_CLEARCOAT
 clearcoatSpecularIndirect*=mix(gAO,1.,.3);
 #endif
#endif
`;
C.lights_physical_fragment = C.lights_physical_fragment + /* glsl */`
#ifdef TRANS
 material.specularF90=mix(.12,1.,gSpec);material.specularColor*=mix(.35,1.,gSpec);
#endif
`;
let pid = 0; const keys = new Map();
export function hook(m, patch, extra = {}, name) {
  const key = name || (patch ? 'p' + (keys.get(patch) || (keys.set(patch, ++pid), pid)) : 'std'); m.userData.u = extra;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, extra); if (patch) patch(sh); m.userData.sh = sh; }; m.customProgramCacheKey = () => key; return m;
}
export const std = (o, patch, extra, name) => hook(new THREE.MeshStandardMaterial(o), patch, extra, name);
export const phys = (o, patch, extra, name) => hook(new THREE.MeshPhysicalMaterial(o), patch, extra, name);
export const rep = (sh, where, a, b) => { const k = where === 'v' ? 'vertexShader' : 'fragmentShader'; if (!sh[k].includes(a)) throw new Error('shader hook not found: ' + a); sh[k] = sh[k].replace(a, b); };
export const raw = o => { const m = new THREE.ShaderMaterial({ ...o, ...(Q.lite ? { defines: { ...o.defines, LITE: '' } } : {}), uniforms: { ...o.uniforms } }); for (const k in U) if (new RegExp('\\b' + k + '\\b').test(o.fragmentShader + o.vertexShader)) m.uniforms[k] = U[k]; return m; };
// ---------------------------------------------------------------- textures
const loader = new THREE.ImageLoader();
export const Q = { tex: 1, aniso: 8 }; // quality switches set by main
// ---------------------------------------------------------------- light shaders for phones: baked noise, small shadow filters, one lookup for ambient light and reflections
export function setLite() {
  Q.lite = true; C.common = '#define LITE\n' + C.common;
  // R: value noise (64 cells), G, B: four octaves of it (32 cells), A: broad value noise (16 cells)
  const n = 512, a = new Uint8Array(n * n * 4), rnd = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 8) / 16777216; }, S = f => f * f * (3 - 2 * f);
  const layer = (cells, seed, amp, out) => { const r = rnd(seed), L = new Float32Array(cells * cells), k = cells / n; for (let i = 0; i < 40; i++) r(); for (let i = 0; i < L.length; i++) L[i] = r(); const X = new Int32Array(n), F = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i + .5) * k; X[i] = p | 0; F[i] = S(p - X[i]); } for (let y = 0; y < n; y++) { const y0 = X[y] * cells, y1 = (X[y] + 1) % cells * cells, fy = F[y]; for (let x = 0; x < n; x++) { const x0 = X[x], x1 = (x0 + 1) % cells, fx = F[x], p = L[y0 + x0] + (L[y0 + x1] - L[y0 + x0]) * fx, q = L[y1 + x0] + (L[y1 + x1] - L[y1 + x0]) * fx; out[y * n + x] += amp * (p + (q - p) * fy); } } };
  const ch = [[[64, 11, 1]], [[32, 23, .5333], [64, 31, .2667], [128, 47, .1333], [256, 59, .0667]], [[32, 71, .5333], [64, 83, .2667], [128, 97, .1333], [256, 103, .0667]], [[16, 127, 1]]]; ch.forEach((l, c) => { const f = new Float32Array(n * n); for (const [cells, seed, amp] of l) layer(cells, seed, amp, f); for (let i = 0; i < f.length; i++) a[i * 4 + c] = f[i] * 255; });
  const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; U.uNq.value = t;
  C.envmap_physical_pars_fragment = /* glsl */`
#ifdef USE_ENVMAP
 uniform sampler2D uOct;
 vec3 octL(vec3 d,float l){d=inverseTransformDirection(d,viewMatrix);d/=abs(d.x)+abs(d.y)+abs(d.z);vec2 p=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);return textureLod(uOct,p*.5+.5,l).rgb*envMapIntensity;}
 vec3 getIBLIrradiance(const in vec3 normal){return PI*octL(normal,5.);}
 vec3 getIBLRadiance(const in vec3 viewDir,const in vec3 normal,const in float roughness){return octL(normalize(mix(reflect(-viewDir,normal),normal,roughness*roughness)),roughness*5.);}
#endif
`;
}
// the blurred sky light of three.js, unfolded onto one square whose mip levels are the roughness
function octEnv(r, env) {
  const S = 512, h = env.image?.height || env.source?.data?.height || 1024, mm = Math.log2(h) - 2, f = x => { const s = String(x); return /[.e]/.test(s) ? s : s + '.0'; }, rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const m = new THREE.ShaderMaterial({ uniforms: { e: { value: env }, k: { value: 0 } }, defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: f(1 / (3 * Math.max(2 ** mm, 112))), CUBEUV_TEXEL_HEIGHT: f(1 / h), CUBEUV_MAX_MIP: f(mm) }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: '#include <common>\n#include <cube_uv_reflection_fragment>\nuniform sampler2D e;uniform float k;varying vec2 v;void main(){vec2 p=v*2.-1.;vec3 d=vec3(p.x,1.-abs(p.x)-abs(p.y),p.y);if(d.y<0.)d.xz=(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);gl_FragColor=vec4(textureCubeUV(e,normalize(d),k).rgb,1.);}', depthTest: false, depthWrite: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), o = r.getRenderTarget(); q.frustumCulled = false; s.add(q); for (let l = 0; l < 6; l++) { m.uniforms.k.value = l / 5; rt.viewport.set(0, 0, S >> l, S >> l); r.setRenderTarget(rt, 0, l); r.render(s, c); rt.texture.generateMipmaps = false; } r.setRenderTarget(o); m.dispose(); q.geometry.dispose(); return rt;
}
export async function tex(url, { srgb = false, repeat = true, max = 4096, aniso, flipY = false, mips = true, filter } = {}) {
  if (Q.phone && /steering\.|village|pits\./.test(url)) max = Math.min(max, 1024); let img = await loader.loadAsync(url); const lim = Math.max(64, max * Q.tex); if (img.width > lim) { const c = document.createElement('canvas'); c.width = lim; c.height = Math.round(img.height * lim / img.width); const x = c.getContext('2d', { alpha: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); img = c; }
  const t = new THREE.Texture(img); t.flipY = flipY; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso ?? Q.aniso; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t;
}
// several images in one sampler (keeps the road shader within 16 texture units)
export async function texArray(urls, { srgb = false, size = 1024 } = {}) {
  const S = Math.round(size * Q.tex), a = new Uint8Array(S * S * 4 * urls.length); const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const im = await Promise.all(urls.map(u => loader.loadAsync(u))); im.forEach((m, i) => { x.drawImage(m, 0, 0, S, S); a.set(x.getImageData(0, 0, S, S).data, S * S * 4 * i); });
  const t = new THREE.DataArrayTexture(a, S, S, urls.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Q.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// ---------------------------------------------------------------- moods
export const MOODS = {
  golden: { sky: 'sky_golden', u: .5244, vis: 6.7, az: 142, el: 15, sun: [1.0, .71, .43], sunI: 6.4, amb: 1.0, exp: 1.0, skyI: 1.0, hdr: 4.5, fog: [.00013, .012, 18, .94], glow: 1, wb: [.915, 1.0, 1.15], sat: 1.26, name: 'Golden hour' },
  midday: { sky: 'sky_midday', u: .5408, az: 142, el: 52, sun: [1.0, .93, .82], sunI: 8.6, amb: 1.05, exp: .86, skyI: 1.25, hdr: 4, fog: [.00010, .010, 18, .93], glow: .5, wb: [1.0, 1.0, 1.0], sat: 1.26, name: 'Midday' },
  storm: { sky: 'sky_storm', u: .7075, az: 142, el: 40, sun: [.90, .95, 1.0], sunI: .9, amb: 1.25, exp: 1.25, skyI: 1.0, hdr: 1.6, fog: [.00072, .009, 18, .99], glow: 0, wet: 1, rain: 1, wb: [1.0, 1.0, 1.0], sat: 1.3, name: 'Heavy rain' },
  night: { sky: 'sky_dusk', u: .7083, vis: 4, az: 142, sa: 235, el: 63, sun: [1.0, .955, .87], sunI: 6.2, amb: 1.7, exp: 1.0, skyI: 1.25, hdr: 1.5, fog: [.00010, .011, 18, .94], glow: 0, flood: 1, wb: [1.0, 1.0, .97], sat: 1.12, key: .19, name: 'Night race' },
};
const SKY_FS = /* glsl */`
uniform sampler2D uSky; uniform float uSkyOff,uHdr,uGlow,uSkyI,uClip,uEnc; uniform vec3 uSunVis,uSunCol; varying vec3 vD;
vec3 tx(vec2 uv){vec2 sz=vec2(textureSize(uSky,0));vec2 p=uv*sz-.5,f=fract(p),i=floor(p);vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,o=w2/w12;
 vec2 a=(i-.5)/sz,b=(i+.5+o)/sz,c=(i+2.5)/sz;vec3 r=textureLod(uSky,vec2(b.x,a.y),0.).rgb*w12.x*w0.y+textureLod(uSky,vec2(a.x,b.y),0.).rgb*w0.x*w12.y+textureLod(uSky,b,0.).rgb*w12.x*w12.y+textureLod(uSky,vec2(c.x,b.y),0.).rgb*w3.x*w12.y+textureLod(uSky,vec2(b.x,c.y),0.).rgb*w12.x*w3.y;return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.);}
void main(){vec3 d=normalize(vD);float el=asin(clamp(d.y,-1.,1.))*.63661977;vec3 c=pow(tx(vec2(atan(d.z,d.x)*.15915494+uSkyOff,1.-clamp(el,.002,.998))),vec3(2.2));
 float l=dot(c,vec3(.3,.6,.1));c*=1.+uHdr*pow(smoothstep(.45,1.,l),1.5);c*=uSkyI;
 float m=max(dot(d,uSunVis),0.);c+=uSunCol*uGlow*(pow(m,10.)*.035+pow(m,90.)*.12+pow(m,1400.)*1.6+smoothstep(.99985,.99993,m)*60.);
 if(d.y<0.)c=mix(c,vec3(.16,.15,.10)*uClip,smoothstep(0.,-.03,d.y)*step(.001,uClip));
 c=min(c,vec3(90.));if(uEnc>.5)c/=1.+max(c.r,max(c.g,c.b))*.25;gl_FragColor=vec4(c,1.);}`;
export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.u = { uSky: { value: null }, uHdr: { value: 5 }, uGlow: { value: 1 }, uSkyI: { value: 1 }, uClip: { value: 0 }, uEnc: { value: 1 } };
    this.mat = raw({ uniforms: this.u, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth });
    this.mat.uniforms.uSkyOff = U.uSkyOff; this.mat.uniforms.uSunVis = { value: new THREE.Vector3() }; this.mat.uniforms.uSunCol = U.uSunCol; this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(this.sun, this.sun.target); this.pm = new THREE.PMREMGenerator(renderer); this.cache = {};
  }
  async set(name) {
    const m = MOODS[name]; this.mood = m; this.name = name; if (!this.cache[name]) this.cache[name] = await tex(`tex/${m.sky}.jpg`, { mips: false, repeat: true, aniso: 1 }); const t = this.cache[name]; t.wrapT = THREE.ClampToEdgeWrapping; this.u.uSky.value = t;
    const a = m.az * Math.PI / 180, e = m.el * Math.PI / 180, sa = (m.sa ?? m.az) * Math.PI / 180; U.uSunDir.value.set(Math.cos(sa) * Math.cos(e), Math.sin(e), -Math.sin(sa) * Math.cos(e)); U.uFlP.value.w = m.flood ? 1 : 0; U.uSkyOff.value = m.u - Math.atan2(-Math.sin(a), Math.cos(a)) / (2 * Math.PI); const ev = (m.vis ?? m.el) * Math.PI / 180; this.mat.uniforms.uSunVis.value.set(Math.cos(a) * Math.cos(ev), Math.sin(ev), -Math.sin(a) * Math.cos(ev));
    U.uSunCol.value.setRGB(...m.sun).multiplyScalar(m.sunI); this.sun.color.setRGB(...m.sun); this.sun.intensity = m.sunI; this.sun.position.copy(U.uSunDir.value).multiplyScalar(100); this.u.uHdr.value = m.hdr; this.u.uGlow.value = m.glow; this.u.uSkyI.value = m.skyI; U.uFog.value.set(...m.fog); U.uWet.value = m.wet || 0; U.uRain.value = m.rain || 0;
    // ambient light + reflections from the sky itself
    const s = new THREE.Scene(), k = this.mesh.clone(); this.u.uClip.value = m.sunI * (m.flood ? .05 : .16) * Math.sin(e) + .22 * m.skyI; const g = this.u.uGlow.value; this.u.uGlow.value = g * .25; this.u.uEnc.value = 0; s.add(k); if (this.env) this.env.dispose(); this.env = this.pm.fromScene(s, .012, .1, 1000); this.u.uGlow.value = g; this.u.uClip.value = 0; this.u.uEnc.value = 1; this.scene.environment = this.env.texture; this.scene.environmentIntensity = m.amb; if (Q.lite) { this.oct?.dispose(); this.oct = octEnv(this.r, this.env.texture); U.uOct.value = this.oct.texture; }
    // small blurred copy of the sky for the haze colour
    const W = 64, H = 16, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const c2 = document.createElement('canvas'); c2.width = 256; c2.height = 64; const y = c2.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(t.image, 0, 0, 256, 64); x.drawImage(c2, 0, 0, W, H); const px = x.getImageData(0, 0, W, H).data, f = new Float32Array(W * H * 4), sd = U.uSunDir.value, sc = U.uSunCol.value;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let r = 0, gg = 0, b = 0, n = 0; const J = H - 1 - j; for (let dj = -1; dj <= 1; dj++) for (let di = -2; di <= 2; di++) { const q = ((Math.min(H - 1, Math.max(0, J + dj))) * W + (i + di + W) % W) * 4; r += (px[q] / 255) ** 2.2; gg += (px[q + 1] / 255) ** 2.2; b += (px[q + 2] / 255) ** 2.2; n++; } const el = (j + .5) / H * Math.PI / 2, az = ((i + .5) / W - U.uSkyOff.value) * 2 * Math.PI, mm = Math.max(0, Math.cos(az) * Math.cos(el) * sd.x + Math.sin(el) * sd.y + Math.sin(az) * Math.cos(el) * sd.z), gl = m.glow * (mm ** 6 * .05 + mm ** 24 * .10), o = (j * W + i) * 4; f[o] = (r / n * m.skyI + sc.r * gl); f[o + 1] = (gg / n * m.skyI + sc.g * gl); f[o + 2] = (b / n * m.skyI + sc.b * gl); f[o + 3] = 1; }
    const hf = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(f[i]); if (U.uFogTex.value) U.uFogTex.value.dispose(); const ft = new THREE.DataTexture(hf, W, H, THREE.RGBAFormat, THREE.HalfFloatType); ft.wrapS = THREE.RepeatWrapping; ft.magFilter = ft.minFilter = THREE.LinearFilter; ft.needsUpdate = true; U.uFogTex.value = ft;
    if (Q.lite) { const n = 64, g = new Uint16Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let X = (i + .5) / n * 2 - 1, Z = (j + .5) / n * 2 - 1, Y = 1 - Math.abs(X) - Math.abs(Z); if (Y < 0) { const x = X; X = (1 - Math.abs(Z)) * (x >= 0 ? 1 : -1); Z = (1 - Math.abs(x)) * (Z >= 0 ? 1 : -1); } const l = Math.hypot(X, Y, Z), u = (((Math.atan2(Z, X) / (2 * Math.PI) + U.uSkyOff.value) % 1 + 1) % 1) * W - .5, v = Math.min(.97, Math.max(.03, Math.asin(Y / l) * 2 / Math.PI)) * H - .5, x0 = Math.floor(u), y0 = Math.max(0, Math.floor(v)), fx = u - x0, fy = Math.max(0, v - y0), y1 = Math.min(H - 1, y0 + 1), at = (x, y, k) => f[(y * W + (x + W) % W) * 4 + k]; for (let k = 0; k < 3; k++) g[(j * n + i) * 4 + k] = THREE.DataUtils.toHalfFloat((at(x0, y0, k) * (1 - fx) + at(x0 + 1, y0, k) * fx) * (1 - fy) + (at(x0, y1, k) * (1 - fx) + at(x0 + 1, y1, k) * fx) * fy); g[(j * n + i) * 4 + 3] = 15360; } if (U.uFogOct.value) U.uFogOct.value.dispose(); const o = new THREE.DataTexture(g, n, n, THREE.RGBAFormat, THREE.HalfFloatType); o.magFilter = o.minFilter = THREE.LinearFilter; o.needsUpdate = true; U.uFogOct.value = o; }
    return m;
  }
}
// ---------------------------------------------------------------- sun shadows
// F: whole circuit, once. S: static things near the camera, refreshed while moving. A/B: cars only, every frame.
export class Shadows {
  constructor(renderer, q) {
    this.r = renderer; this.stat = new THREE.Scene(); this.dyn = new THREE.Scene(); this.stat.matrixWorldAutoUpdate = true; const mk = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, colorSpace: THREE.NoColorSpace, format: THREE.RedFormat, type: THREE.UnsignedByteType }); const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.depthTexture = d; return t; };
    this.F = mk(q.far, q.far); this.S = mk(q.near, q.near); this.S2 = mk(q.near, q.near); this.A = mk(q.car, q.car); this.B = mk(q.car, q.car); U.uShTx.value.set(1 / q.far, 1 / q.near, 1 / q.car, 1 / q.car); U.uShF.value = this.F.depthTexture; U.uShS.value = this.S.depthTexture; U.uShA.value = this.A.depthTexture; U.uShB.value = this.B.depthTexture; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.last = new THREE.Vector3(1e9, 0, 0); this.R = q.range || 115; this.lite = !!q.lite;
    this.dep = raw({ vertexShader: 'void main(){vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p;}', fragmentShader: 'void main(){gl_FragColor=vec4(1.);}', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.2, polygonOffsetUnits: 3 });
  }
  frame(mat, center, rx, ry, h) { // ortho box: rx across, ry = ground radius along the light
    const s = U.uSunDir.value, c = this.cam, e = s.y, v = ry * e + h; c.left = -rx; c.right = rx; c.top = v; c.bottom = -v; const D = ry * Math.sqrt(1 - e * e) + h * 6 + 80; c.near = 0; c.far = D * 2; c.position.copy(center).addScaledVector(s, D); c.up.set(0, 1, 0); c.lookAt(center.x, center.y, center.z); c.updateMatrixWorld(true); c.updateProjectionMatrix();
    mat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); return c;
  }
  snap(center, rx, size) { const c = this.cam, s = U.uSunDir.value; const r = new THREE.Vector3(0, 1, 0).cross(s).normalize(), u = new THREE.Vector3().crossVectors(s, r), t = rx * 2 / size * 4; const a = center.dot(r), b = center.dot(u); return center.clone().addScaledVector(r, Math.round(a / t) * t - a).addScaledVector(u, Math.round(b / t) * t - b); }
  draw(rt, scene) { const r = this.r, o = r.getRenderTarget(); r.setRenderTarget(rt); r.clear(true, true, false); r.render(scene, this.cam); r.setRenderTarget(o); }
  full(center, radius, prep) { if (prep) prep(null); this.frame(U.uMF.value, center, radius, radius, 60); this.draw(this.F, this.stat); this.last.set(1e9, 0, 0); }
  near(pos, prep) { const d = pos.distanceTo(this.last); if (d < this.R * .16) return false; this.last.copy(pos); const c = this.snap(pos, this.R, this.S.width); if (prep) prep(c, this.R); const m = this._m || (this._m = new THREE.Matrix4()); this.frame(m, c, this.R, this.R, 26); this.draw(this.S2, this.stat);[this.S, this.S2] = [this.S2, this.S]; U.uShS.value = this.S.depthTexture; U.uMS.value.copy(m); return true; }
  cars(pos, set) { set && set('A'); const a = this.snap(pos, 9, this.A.width); this.frame(U.uMA.value, a, 9, 14, 1.5); this.draw(this.A, this.dyn); if (this.lite && (this.odd = (this.odd || 0) + 1) % 2 === 0) return; set && set('B'); const b = this.snap(pos, 85, this.B.width); this.frame(U.uMB.value, b, 85, 95, 3); this.draw(this.B, this.dyn); }
}
