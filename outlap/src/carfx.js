// Cars: paint, carbon, tyres, instanced parts with detail levels, contact shadows.
import { THREE, U, phys, std, raw, rep, tex, Q } from './gfx.js';
import { TEAMS } from './teams.js';
import { dents } from './crash.js';
const V3 = THREE.Vector3, M4 = THREE.Matrix4, DYN = THREE.DynamicDrawUsage, PIV = new V3(0, .8308, 2.0924);
export const MAXC = 20;
const LIV = /* glsl */`
uniform vec3 uTc[30]; uniform vec4 uTs[10]; uniform sampler2D uLogos,tDig,tArm; varying vec4 vA,vB; varying vec3 vCP,vCN; float gPaint=0.,gCC=0.;
float sdA(float d){float w=max(fwidth(d),.003);return clamp((d-.502)/w+.5,0.,1.);}
float logoA(float i,vec2 u){if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;float rl=floor((i+.5)/4.);vec2 c=vec2(floor(i+.5)-4.*rl,rl);return sdA(texture2D(uLogos,(c+clamp(u,.01,.99))*vec2(.25,.33333333)).r);}
float digA(float i,vec2 u){if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return 0.;float rl=floor((i+.5)/5.);vec2 c=vec2(floor(i+.5)-5.*rl,rl);return sdA(texture2D(tDig,(c+clamp(u,.01,.99))*vec2(.2,.5)).r);}
float numA(vec2 u){float n=floor(vA.y+.5);float t=floor((n+.5)/10.),o=n-t*10.;if(t<.5)return digA(o,vec2((u.x-.25)*2.,u.y));return max(digA(t,vec2(u.x*2.+.06,u.y)),digA(o,vec2(u.x*2.-1.06,u.y)));}
// colour zones are a function of the position on the car, so they flow over every panel
vec3 livery(vec3 p,vec3 n,int T,out float acc){vec3 a=uTc[T*3],b=uTc[T*3+1],c=uTc[T*3+2];int st=int(uTs[T].x+.5);vec3 k=a;acc=0.;float ax=abs(p.x),f=.006;
 #define SS(x) smoothstep(-f,f,x)
 if(st==0){ // spine stripe and swept flank
  float w=mix(.055,.16,smoothstep(-2.9,-1.0,p.z))*mix(1.,.55,smoothstep(-.1,1.2,p.z));float top=SS(w-ax)*smoothstep(.15,.45,n.y);k=mix(k,b,top);float fl=p.y-(.245+.20*smoothstep(-.7,1.25,p.z)+.05*sin(p.z*1.7));float lo=SS(-fl)*step(-1.45,p.z);k=mix(k,b,lo);float ln=SS(.011-abs(fl-.022))*step(-1.45,p.z);k=mix(k,c,ln);k=mix(k,c,SS(.010-abs(ax-w-.018))*smoothstep(.15,.45,n.y));
 }else if(st==1){ // hard diagonal split
  float d=p.z+.95*p.y-.62;k=mix(a,b,SS(d));float s=d+.075;k=mix(k,c,SS(.030-abs(s)));k=mix(k,c,SS(.014-abs(s+.075)));float ns=p.z+2.36+.5*ax;k=mix(k,b,SS(-ns));k=mix(k,c,SS(.02-abs(ns)));
 }else if(st==2){ // dark car, bright blade
  float d=p.y-(.60-.24*smoothstep(-.6,1.3,p.z));float bl=SS(d)*SS(.115-d)*step(-.72,p.z);k=mix(k,b,bl);k=mix(k,c,SS(.008-abs(d-.133))*step(-.72,p.z));float nz=SS(ax-(.065+.05*smoothstep(-2.8,-1.2,p.z)))*step(p.z,-1.02)*SS(p.y-(.26+.24*smoothstep(-2.8,-1.2,p.z)));k=mix(k,b,nz);k=mix(k,b,SS(p.y-.985)*step(-.3,p.z));
 }else if(st==3){ // slashes
  float d=p.z*.80-p.y;float s=fract((d+.03)/.205);float on=step(-.02,p.z)*step(p.z,1.30)*step(d,.62)*step(-.30,d);k=mix(k,b,on*SS(.40*smoothstep(-.35,.6,d)-s*.9+.02));k=mix(k,b,SS(p.y-.80+.12*p.z)*step(-.3,p.z));k=mix(k,c,SS(.010-abs(p.y-.785+.12*p.z))*step(-.3,p.z));k=mix(k,b,SS(-2.18-p.z));k=mix(k,c,SS(.014-abs(p.z+2.155)));
 }else{ // wave
  float d=p.y-(.40+.115*sin(p.z*2.35+.5));k=mix(k,b,SS(-d)*step(-1.5,p.z));k=mix(k,c,SS(.017-abs(d-.030))*step(-1.5,p.z));float w=.045+.075*smoothstep(-2.9,-1.1,p.z);k=mix(k,b,SS(ax-w)*step(p.z,-1.5)*smoothstep(-.2,.3,n.y));k=mix(k,b,SS(p.y-.93)*step(-.25,p.z)); }
 return k;}
vec3 carAlbedo(vec3 base,float mask,out float rough,out float metal,float r0){
 int T=int(vA.x+.5);vec3 p=vCP,n=normalize(vCN);float ax=abs(p.x);float acc;
 float ep=step(1.72,p.z)*step(.505,ax)*step(.50,p.y),fe=step(p.z,-2.28)*step(.862,ax)*step(.13,p.y),rf=step(1.78,p.z)*step(ax,.505)*step(.842,p.y);float pm=max(mask,max(max(ep,fe),rf*.98));
 vec3 L=livery(p,n,T,acc),a=uTc[T*3],b=uTc[T*3+1],c=uTc[T*3+2];if(ep>.5)L=mix(a,b,smoothstep(-.004,.004,p.y-.74+.5*(p.z-2.05)));if(rf>.5)L=int(uTs[T].x+.5)==2?b:a;if(fe>.5)L=mix(a,c,smoothstep(-.004,.004,p.z+2.46));
 float lum=dot(L,vec3(.3,.6,.1));vec3 ink=lum>.22?min(b,min(a,c)):vec3(.86,.85,.82);ink=lum>.22?mix(ink,vec3(.015),.55):ink;
 float d=0.;float side=p.x>0.?1.:-1.;
 #ifdef DECALS
 if(abs(n.x)>.42){ float q=side<0.?1.:-1.;
  vec2 u=vec2((p.z-.245)*q/1.36+.5,.5-(p.y-.415)/.68);if(p.y>.2&&ax>.42&&p.z<1.2)d=max(d,logoA(uTs[T].y,u));
  u=vec2((p.z-.62)*q/.70+.5,.5-(p.y-.80)/.35);if(p.y>.62&&p.z>.1&&p.z<1.1)d=max(d,logoA(uTs[T].z,u));
  u=vec2((p.z-.08)*q/.25+.5,.5-(p.y-.935)/.19);if(p.y>.82&&p.z<.3&&p.z>-.12)d=max(d,numA(u));
  u=vec2((p.z+2.56)*q/.40+.5,.5-(p.y-.255)/.20);if(fe>.5)d=max(d,logoA(0.,u));
  u=vec2((p.z-2.04)*q/.46+.5,.5-(p.y-.655)/.23);if(ep>.5)d=max(d,logoA(uTs[T].w,u));
  u=vec2((p.z+1.33)*q/.62+.5,.5-(p.y-.60)/.31);if(p.z<-.98&&p.z>-1.7&&p.y>.45)d=max(d,logoA(uTs[T].w,u)); }
 if(p.z<-1.6&&n.y>.45&&ax<.16)d=max(d,numA(vec2(.5-p.x/.235,(p.z+2.42)/.235+.5)));
 if(rf>.5){ if(n.z>.1)d=max(d,logoA(uTs[T].y,vec2(p.x/.62+.5,.5-(p.y-.892)/.31)));else if(n.y>0.)d=max(d,logoA(uTs[T].y,vec2(.5-p.x/.62,.5-(p.y-.892)/.31))); }
 #endif
 vec3 pc=mix(L,ink,d)*base;
 // carbon twill
 vec3 an=abs(n);vec2 q=(an.y>an.x&&an.y>an.z)?p.xz:(an.x>an.z?p.zy:p.xy);q*=165.;float fw=max(fwidth(q.x),fwidth(q.y));float tw=step(.5,fract((floor(q.x)+floor(q.y))*.25));float wk=smoothstep(.9,.25,fw);vec3 cb=base*.82*(1.+(tw-.5)*.75*wk)+.0025;
 rough=mix(clamp(r0*.8+.20+(tw-.5)*.10*wk,.40,.85),.34,pm);metal=mix(0.,.18,pm*(1.-d));gPaint=pm;gCC=mix(.16,1.,pm);
 vec3 col=mix(cb,pc,pm);col=mix(col,vec3(.10,.085,.065),vB.z*.55*smoothstep(.55,.12,p.y)*(.6+.4*h12(floor(p.zy*60.))));return col;}
`;
const VI = '#include <common>\nattribute vec4 iA,iB;varying vec4 vA,vB;varying vec3 vCP,vCN;uniform vec3 uOff;';
// damage: vA.z holds flags (1/2 front wing halves, 8 rear wing, 16.. wheels, 1024 dents), uDent the deepest dents of every car
const DV = /* glsl */`
#ifdef DENT
uniform highp sampler2D uDent;varying float vDm;float hv(vec3 p){return fract(sin(dot(floor(p),vec3(12.98,78.23,37.7)))*43758.5453);}
#endif
`, DV2 = /* glsl */`
#ifdef DENT
 vDm=0.;if(iA.z>1023.){int cr=int(iB.w+.5);for(int k=0;k<5;k++){vec4 a=texelFetch(uDent,ivec2(k*2,cr),0);if(a.w<=0.)break;vec4 b=texelFetch(uDent,ivec2(k*2+1,cr),0);float q=length(position-a.xyz)/a.w;if(q<1.){q=1.-q*q;q*=q;transformed+=b.xyz*q*(.72+.56*hv(position*11.))+normal*(hv(position*17.+3.)-.5)*.055*q*min(1.,length(b.xyz)*5.);vDm=max(vDm,q*min(1.,length(b.xyz)*4.5));}}}
#endif
`, DF = /* glsl */`
#ifdef DENT
 {int fl=int(vA.z+.5);if(fl>0){vec3 p=vCP;float n=(vn(p.xy*23.)+vn(p.zy*29.)-1.)*.055,ax=abs(p.x);bool rt=p.x>0.;
  if(p.z<-2.33+n&&p.y<.43&&ax>.155+n&&(fl&(rt?2:1))!=0)discard;
  if((fl&8)!=0&&p.z>1.70+n&&p.y>.56+n)discard;
  if(p.z<-1.55&&p.z>-2.27&&ax>.34+n*1.6&&(fl&(rt?32:16))!=0)discard;
  if(p.z>1.16&&p.z<1.92&&ax>.33+n*1.6&&p.y<.66&&(fl&(rt?128:64))!=0)discard;}}
#endif
`, DN = /* glsl */`
#ifdef DENT
 if(vDm>.02){vec3 q=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(dot(q,normal)<0.)q=-q;vec3 g=vec3(vn(vCP.yz*21.),vn(vCP.zx*19.),vn(vCP.xy*23.))-.5;normal=normalize(mix(normal,q,clamp(vDm*1.5,0.,.8))+g*vDm*.9);}
#endif
`;
function carPatch(sh) {
  rep(sh, 'v', '#include <common>', VI + DV); rep(sh, 'v', '#include <begin_vertex>', '#include <begin_vertex>\nvA=iA;vB=iB;vCP=position+uOff;vCN=normal;' + DV2); rep(sh, 'f', '#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + LIV + 'float gR,gMt;\n#ifdef DENT\nvarying float vDm;\n#endif\n#ifdef PROBE\nuniform samplerCube uProbe;uniform float uProbeK;\n#endif\n');
  rep(sh, 'f', '#include <map_fragment>', DF + `vec4 arm=texture2D(tArm,vMapUv);gAO=arm.r;if(vB.y>.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5)discard;diffuseColor.rgb=carAlbedo(texture2D(map,vMapUv).rgb,arm.b,gR,gMt,arm.g);gMask=vA.w;gR=mix(gR,gR*.7,uWet);
#ifdef DENT
 if(vDm>.02){float sc=vn(vCP.zy*vec2(14.,64.))*.6+vn(vCP.xz*vec2(38.,9.))*.4,k=smoothstep(.62,.40,sc+.22-vDm*.62);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013)+.05*step(.965,h12(floor(vCP.zy*260.))),k*.92);gR=mix(gR,.72,k);gMt*=1.-k;gCC*=1.-k*.85;}
#endif
`); rep(sh, 'f', '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + DN); rep(sh, 'f', '#include <roughnessmap_fragment>', 'float roughnessFactor=gR;'); rep(sh, 'f', '#include <metalnessmap_fragment>', 'float metalnessFactor=gMt;');
  if (sh.fragmentShader.includes('#include <clearcoat_normal_fragment_maps>')) rep(sh, 'f', '#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#if defined(DENT)&&defined(USE_CLEARCOAT)\nif(vDm>.02)clearcoatNormal=normal;\n#endif'); if (sh.fragmentShader.includes('#ifdef USE_CLEARCOAT')) { rep(sh, 'f', '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=gCC;\n#endif'); }
  rep(sh, 'f', '#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
   #if defined(PROBE)&&defined(USE_CLEARCOAT)
   {vec3 rw=toWorldDir(reflect(-geometryViewDir,geometryClearcoatNormal));vec3 pc=textureLod(uProbe,rw,.6).rgb;pc=pc/max(1.-max(pc.r,max(pc.g,pc.b))*.25,.05);clearcoatRadiance=mix(clearcoatRadiance,min(pc,vec3(14.)),uProbeK);
    vec3 rr=toWorldDir(reflect(-geometryViewDir,geometryNormal));vec3 pr=textureLod(uProbe,rr,3.4).rgb;pr=pr/max(1.-max(pr.r,max(pr.g,pr.b))*.25,.05);radiance=mix(radiance,min(pr,vec3(10.)),uProbeK*.7);}
   #endif`);
}
// a part of a mesh as its own mesh
function cut(g, f) { const P = g.attributes.position.array, I = g.index.array, mp = new Map(), ix = [], src = []; for (let i = 0; i < I.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const j = I[i + k] * 3; x += P[j] / 3; y += P[j + 1] / 3; z += P[j + 2] / 3; } if (!f(x, y, z)) continue; for (let k = 0; k < 3; k++) { const j = I[i + k]; let q = mp.get(j); if (q === undefined) { q = src.length; mp.set(j, q); src.push(j); } ix.push(q); } } const o = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) { const a = g.attributes[n], s = a.itemSize, A = new a.array.constructor(src.length * s); if (a.isInterleavedBufferAttribute) { const F = new Float32Array(src.length * s); src.forEach((j, q) => { for (let k = 0; k < s; k++) F[q * s + k] = a.getComponent(j, k); }); o.setAttribute(n, new THREE.BufferAttribute(F, s)); continue; } src.forEach((j, q) => { for (let k = 0; k < s; k++) A[q * s + k] = a.array[j * s + k]; }); o.setAttribute(n, new THREE.BufferAttribute(A, s, a.normalized)); } o.setIndex(ix); o.computeBoundingSphere(); return o; }
const WV = '#include <common>\nattribute vec4 iA,iB;varying vec4 vA,vB;varying vec3 vWP;';
function wheelPatch(sh) {
  rep(sh, 'v', '#include <common>', WV); rep(sh, 'v', '#include <begin_vertex>', '#include <begin_vertex>\nvA=iA;vB=iB;vWP=position;'); rep(sh, 'f', '#include <lights_pars_begin>', '#include <lights_pars_begin>\nvarying vec4 vA,vB;varying vec3 vWP;uniform sampler2D tMr,tBl,uLogos;uniform mat3 normalMatrix;float gR,gMt,gRim;vec3 gEm;');
  rep(sh, 'f', '#include <map_fragment>', /* glsl */`
   if(vB.y>.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5)discard;float r=length(vWP.yz),sx=vWP.x/.4524,spin=vA.x,ang=atan(-vWP.z,vWP.y);vec3 mr=texture2D(tMr,vMapUv).rgb;vec3 c=texture2D(map,vMapUv).rgb;vec3 bl=texture2D(tBl,vec2(vWP.z*.5+.5,.5-vWP.y*.5)).rgb;float rim=smoothstep(.672,.660,r);gRim=rim;
   c=mix(c,bl*1.05,spin*rim);gR=mix(mr.g*.85+.08,.42,spin*rim);gMt=mr.b*rim*.8;
   float tr=smoothstep(.945,.965,r),n1=vn(vec2(sx*46.,ang*2.)),n2=vn(vec2(sx*17.+4.,ang*(18.-16.*spin)));vec3 rub=vec3(.017,.0165,.016);vec3 tread=vec3(.040,.038,.036)*(.72+.38*n1+.28*n2);tread=mix(tread,vec3(.085,.078,.066),vB.z*.6*n2);vec3 t=mix(rub*(.9+.3*n2),tread,tr);
   // sidewall print
   if(sx>.55&&r>.66&&r<.95){vec3 cc=vA.y<.5?vec3(.62,.035,.03):vA.y<1.5?vec3(.75,.50,.03):vA.y<2.5?vec3(.72):vec3(.03,.20,.48);float a2=mod(ang+3.14159,3.14159)-1.5708;vec2 u=vec2(a2*.80/1.16+.5,.5-(r-.812)/.58);float d=0.;if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float s=texture2D(uLogos,u*vec2(.25,.33333333)).r;d=clamp((s-.502)/max(fwidth(s),.004)+.5,0.,1.);}float band=smoothstep(.70,.72,r)*smoothstep(.925,.905,r);d=mix(d,band*.20,spin);float ring=smoothstep(.006+fwidth(r),.0,abs(r-.700)-.006)*mix(step(abs(a2),1.05),.72,spin);t=mix(t,cc,max(d,ring)*.92);}
   c=mix(t,c,rim);gR=mix(mix(.62,.86,tr)-.10*n2*tr-.25*uWet,gR,rim);gMt*=rim;gAO=mix(.55+.45*smoothstep(.1,.9,abs(sx)),1.,1.-rim)*(rim>.5?.8:1.);
   gEm=vec3(0.);float in_=smoothstep(.60,.52,r)*smoothstep(.20,.30,r)*smoothstep(.62,.30,sx);gEm=vec3(9.,1.5,.12)*vB.x*vB.x*in_*2.2;gMask=vA.w;diffuseColor.rgb=c;`);
  rep(sh, 'f', '#include <roughnessmap_fragment>', 'float roughnessFactor=gR;'); rep(sh, 'f', '#include <metalnessmap_fragment>', 'float metalnessFactor=gMt;'); rep(sh, 'f', '#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm;');
}
export class Cars {
  constructor(scene, shadows, q) { this.scene = scene; this.sh = shadows; this.q = q; this.info = []; }
  async load(gltf, prog) {
    const [alb, arm, wh, mr, bl, dig] = await Promise.all([tex('tex/car_alb.jpg', { srgb: true, repeat: false, max: 2048 }), tex('tex/car_arm.jpg', { repeat: false, max: 2048 }), tex('tex/wheel.jpg', { srgb: true, repeat: false }), tex('tex/wheel_mr.jpg', { repeat: false }), tex('tex/wheel_blur.jpg', { srgb: true, repeat: false }), tex('tex/digits.png', { repeat: false })]); prog && prog();
    const geo = n => { const o = gltf.scene.getObjectByName(n); o.updateWorldMatrix(true, false); const s = (o.isMesh ? o : o.children[0]), g = s.geometry, p = g.attributes.position, P = new Float32Array(p.count * 3), v = new V3(), m = s.matrixWorld; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; } const o2 = new THREE.BufferGeometry(); o2.setAttribute('position', new THREE.BufferAttribute(P, 3)); o2.setAttribute('normal', g.attributes.normal); o2.setAttribute('uv', g.attributes.uv); o2.setIndex(g.index); o2.computeBoundingSphere(); return o2; };
    const tc = [], ts = []; for (const t of TEAMS) { for (const h of t.c) { const c = new THREE.Color(h); tc.push(new V3(c.r, c.g, c.b)); } ts.push(new THREE.Vector4(t.style, ...t.sp)); }
    this.dT = new THREE.DataTexture(new Float32Array(10 * MAXC * 4), 10, MAXC, THREE.RGBAFormat, THREE.FloatType); this.dT.needsUpdate = true; this.dK = new Map(); const mkMat = (off, dec, cc, dn) => { const o = { map: alb, roughness: .3, metalness: 0 }, ex = { uTc: { value: tc }, uTs: { value: ts }, tDig: { value: dig }, tArm: { value: arm }, uOff: { value: off }, uDent: { value: this.dT } }; const m = cc ? phys({ ...o, clearcoat: 1, clearcoatRoughness: .035 }, carPatch, ex, 'car' + dec + cc + this.q.probe + dn) : std(o, carPatch, ex, 'car' + dec + cc + dn); m.defines = { ...m.defines, ...(dec ? { DECALS: '' } : {}), ...(this.q.probe && cc ? { PROBE: '' } : {}), ...(dn ? { DENT: '' } : {}) }; return m; };
    const O = new V3(), hi = mkMat(O, 1, this.q.clearcoat, 1), lo = mkMat(O, 1, 0, 1), hf = mkMat(PIV, 1, this.q.clearcoat, 0), lf = mkMat(PIV, 1, 0, 0); const hm = std({ map: alb, roughness: .2, metalness: 0 }, helmetPatch, { uTc: { value: tc }, tArm: { value: arm } }, 'helmet'), wm = std({ map: wh, roughness: 1, metalness: 0 }, wheelPatch, { tMr: { value: mr }, tBl: { value: bl } }, 'wheel');
    const inst = (g, m, n, ro) => { const G = g.clone(); G.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DYN)); G.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DYN)); const x = new THREE.InstancedMesh(G, m, n); x.instanceMatrix.setUsage(DYN); x.frustumCulled = false; x.count = 0; x.renderOrder = ro || -5; this.scene.add(x); return x; };
    const b = [0, 1, 2].map(i => geo('body' + i)), f = [0, 1].map(i => geo('flap' + i)), h = [0, 1].map(i => geo('helmet' + i)), w = [0, 1, 2].map(i => geo('wheel' + i)); this.geo = { b, f, h, w };
    this.B = [inst(b[0], hi, 4), inst(b[1], hi, MAXC), inst(b[2], lo, MAXC)]; this.F = [inst(f[0], hf, MAXC), inst(f[1], lf, MAXC)]; this.H = [inst(h[0], hm, 4), inst(h[1], hm, MAXC)]; this.W = [inst(w[0], wm, 16), inst(w[1], wm, MAXC * 4), inst(w[2], wm, MAXC * 4)];
    // wings that can break off: cut out of the same model
    const zone = { 1: (x, y, z) => z < -2.33 && y < .43 && x < -.155, 2: (x, y, z) => z < -2.33 && y < .43 && x > .155, 8: (x, y, z) => z > 1.70 && y > .56 }; this.P = {}; for (const k in zone) this.P[k] = inst(cut(b[1], zone[k]), hi, 6); for (const k in this.P) this.P[k].material.side = THREE.DoubleSide; this.loose = [];
    const S = (g, n) => { const m = new THREE.InstancedMesh(g, this.sh.dep, n); m.instanceMatrix.setUsage(DYN); m.frustumCulled = false; m.count = 0; this.sh.dyn.add(m); return m; }; const cy = new THREE.CylinderGeometry(1, 1, .9048, 26); cy.rotateZ(Math.PI / 2); this.S = { b0: S(b[this.q.lite ? 2 : 1], 2), b: S(b[2], MAXC), w: S(cy, MAXC * 4), f: S(f[1], MAXC), h: S(h[1], MAXC) }; this.nr = {};
    // soft contact shade below every car
    const ag = new THREE.PlaneGeometry(3.1, 7.2); ag.rotateX(-Math.PI / 2); ag.translate(0, 0, -.2); const am = raw({ uniforms: {}, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP;float bx(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}void main(){float a=.86*smoothstep(.62,-.42,bx(vP-vec2(0.,.05),vec2(.80,2.05),.35));a=max(a,.55*smoothstep(.45,-.2,bx(vP-vec2(0.,-2.62),vec2(.95,.30),.2)));for(int i=0;i<4;i++){vec2 c=vec2(i<2?.80:.775,i<2?-1.835:1.531);if(i==1||i==3)c.x=-c.x;a=max(a,.92*smoothstep(.34,-.14,bx(vP-c,vec2(.16,.16),.05)));}gl_FragColor=vec4(0.,0.,0.,a*.92);}', blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); this.A = new THREE.InstancedMesh(ag, am, MAXC); this.A.instanceMatrix.setUsage(DYN); this.A.frustumCulled = false; this.A.renderOrder = 9; this.scene.add(this.A);
    // rear light
    const lg = new THREE.BoxGeometry(.10, .16, .03); this.R = new THREE.InstancedMesh(lg, raw({ uniforms: {}, vertexShader: 'attribute float k;varying float vK;varying vec2 vP;varying float vD;void main(){vK=k;vP=position.xy/vec2(.10,.16);vec4 p=viewMatrix*instanceMatrix*vec4(position,1.);vD=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float vK;varying vec2 vP;varying float vD;void main(){vec2 g=fract((vP+.5)*vec2(5.,8.))-.5;float led=smoothstep(.46,.16,length(g)),f=smoothstep(9.,2.5,vD);float m=mix(.62,.16+1.25*led,f);vec3 c=vec3(5.2,.010,.004)*vK*m+vec3(.035,.002,.002)*(1.+.6*led*f);c+=vec3(1.6,.22,.10)*vK*led*led*f;c/=1.+max(c.r,max(c.g,c.b))*.25;gl_FragColor=vec4(c,.15);}' }), MAXC); lg.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(MAXC), 1).setUsage(DYN)); this.R.frustumCulled = false; this.scene.add(this.R);
  }
  // list: [{ pose:{p,q,hub[4],rot[4],steer,flap}, team, num, mask, brake, light, dirt, compound, spin[4], dist, player, hideHelmet }]
  update(list) {
    const cn = { B: [0, 0, 0], F: [0, 0], H: [0, 0], W: [0, 0, 0] }, sn = { b0: 0, b: 0, w: 0, f: 0, h: 0 }; let na = 0; const C = this._C || (this._C = new M4()), P = new M4(), L = new M4(), q = new THREE.Quaternion(), v = new V3(), s1 = new V3(1, 1, 1), e = new THREE.Euler(), q2 = new THREE.Quaternion(), T = new M4(), sc = new V3();
    const put = (m, k, M, a, b) => { M.toArray(m.instanceMatrix.array, k * 16); if (a) { m.geometry.attributes.iA.array.set(a, k * 4); m.geometry.attributes.iB.array.set(b, k * 4); } };
    const cam = this.cam, fw = cam ? cam.getWorldDirection(new V3()) : null; list.sort((a, b) => (b.player ? 1 : 0) - (a.player ? 1 : 0) || a.fd - b.fd); this.nr = null;
    for (const c of list) {
      const o = c.pose; const seen = !fw || c.player || ((o.p[0] - cam.position.x) * fw.x + (o.p[1] - cam.position.y) * fw.y + (o.p[2] - cam.position.z) * fw.z) > -5; if (!this.nr && c.fd > 11) this.nr = { ...sn }; q.set(o.q[0], o.q[1], o.q[2], o.q[3]); C.compose(v.set(o.p[0], o.p[1], o.p[2]), q, s1); C.multiply(T.makeTranslation(0, -.295, 0)); const d = c.dist, l = this.q.lite ? (c.player || d < this.q.carD[1] ? 1 : 2) : c.player || d < this.q.carD[0] ? 0 : d < this.q.carD[1] ? 1 : 2; let bl = l; if (bl === 0 && cn.B[0] >= 4) bl = 1; const S = c.o && c.o.sim, lost = S ? S.lost : 0, a = [c.team, c.num, lost + (S && this.dent(S, c.i) ? 1024 : 0), c.mask], b = [c.brake, c.ghost ? 1 : 0, c.dirt || 0, c.i];
      if (seen) { put(this.B[bl], cn.B[bl]++, C, a, b); const fl = l ? 1 : 0; if (!(lost & 8)) { P.copy(C).multiply(L.makeTranslation(PIV.x, PIV.y, PIV.z)).multiply(T.makeRotationX(o.flap * .62)); put(this.F[fl], cn.F[fl]++, P, a, b); } if (!c.hideHelmet) { const hl = l === 0 && cn.H[0] < 4 ? 0 : 1; const hp = L.makeTranslation(0, .60, -.36); P.copy(C).multiply(hp).multiply(T.makeRotationFromEuler(e.set(c.nod || 0, o.steer * 1.1, (c.roll || 0), 'YXZ'))).multiply(L.makeTranslation(0, -.60, .36)); put(this.H[hl], cn.H[hl]++, P, a, b); } }
      if (c.fd < 100 && !c.ghost) { put(this.S.h, sn.h++, C); if (!(lost & 8)) { P.copy(C).multiply(L.makeTranslation(PIV.x, PIV.y, PIV.z)).multiply(T.makeRotationX(o.flap * .62)); put(this.S.f, sn.f++, P); } if (c.player && sn.b0 < 2) put(this.S.b0, sn.b0++, C); else put(this.S.b, sn.b++, C); }
      for (let i = 0; i < 4; i++) { if (lost & (16 << i)) continue; const f = i < 2, left = !(i & 1), sg = left ? -1 : 1, su = S ? S.wh[i].camb : 0, x = sg * ((f ? .805 : .774) - su * .055), z = (f ? -1.8354 : 1.5307) + su * .05; q2.setFromEuler(e.set(0, (f ? o.steer : 0) + (S ? S.wh[i].toe * 1.8 : 0) + (left ? Math.PI : 0), su * .20 * (left ? 1 : 1), 'ZYX')); L.compose(v.set(x, .36 + o.hub[i] + su * .03, z), q2, s1); P.copy(C).multiply(L).multiply(T.makeRotationX((left ? 1 : -1) * o.rot[i])).multiply(L.makeScale(.36 * (f ? 1.0 : 1.19), .36, .36)); const wl = l === 0 && cn.W[0] < 16 ? 0 : l === 2 ? 2 : 1; if (seen) put(this.W[wl], cn.W[wl]++, P, [c.spin[i], c.compound, 0, c.mask], [f ? c.brake : c.brake * .7, c.ghost ? 1 : 0, c.dirt || 0, 0]); if (c.fd < 100 && !c.ghost) put(this.S.w, sn.w++, P); }
      const G = c.ground; if (G && !(c.up < .55)) { L.makeBasis(v.set(G.rx, G.ry, G.rz), new V3(G.nx, G.ny, G.nz), new V3(G.bx, G.by, G.bz)); L.setPosition(o.p[0] - G.nx * G.h, o.p[1] - G.ny * G.h + .004, o.p[2] - G.nz * G.h); put(this.A, na, L); P.copy(C).multiply(T.makeTranslation(0, .40, 2.16)); put(this.R, na, P); this.R.geometry.attributes.k.array[na] = c.light || 0; na++; }
    }
    // loose wheels and wings
    for (const p of this.loose) { if (p.i >= 0) { const near = p.d < this.q.carD[1], wl = near ? 1 : 2; if (cn.W[wl] < MAXC * 4) put(this.W[wl], cn.W[wl]++, p.M, [p.spin || 0, p.compound, 0, .16], [0, 0, p.dirt || 0, 0]); if (sn.w < MAXC * 4 && p.d < 90) put(this.S.w, sn.w++, p.M); } else { const m = this.P[p.bit]; m._n = m._n || 0; if (m._n < 6) put(m, m._n++, p.M, [p.team, p.num, 0, .16], [0, 0, .2, 0]); } }
    const fin = (m, n) => { m.count = n; m.visible = n > 0; const x = m.instanceMatrix; x.clearUpdateRanges(); x.addUpdateRange(0, n * 16); x.needsUpdate = true; for (const k of ['iA', 'iB', 'k']) { const y = m.geometry.attributes[k]; if (y && y.isInstancedBufferAttribute) y.needsUpdate = true; } }; for (const k of ['B', 'F', 'H', 'W']) this[k].forEach((m, i) => fin(m, cn[k][i])); for (const k in this.P) { fin(this.P[k], this.P[k]._n || 0); this.P[k]._n = 0; } for (const k in this.S) fin(this.S[k], sn[k]); fin(this.A, na); fin(this.R, na); this.sn = sn; this.nr ||= { ...sn };
  }
  // dents of one car, written to the texture only when they changed
  dent(c, i) { if (this.dK.get(i) !== c.dk) { this.dK.set(i, c.dk); const w = this._dw || (this._dw = new Float32Array(40)); c.dentN = dents(c, w, 5); this.dT.image.data.set(w, i * 40); this.dT.needsUpdate = true; } return c.dentN > 0; }
  // which cars go into the close and the wide shadow map
  shadowSet(k) { const n = k === 'A' ? this.nr : this.sn; for (const i in this.S) { this.S[i].count = n[i]; this.S[i].visible = n[i] > 0; } }
}
function helmetPatch(sh) {
  rep(sh, 'v', '#include <common>', '#include <common>\nattribute vec4 iA,iB;varying vec4 vA,vB;varying vec3 vCP;'); rep(sh, 'v', '#include <begin_vertex>', '#include <begin_vertex>\nvA=iA;vB=iB;vCP=position;'); rep(sh, 'f', '#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform vec3 uTc[30];uniform sampler2D tArm;varying vec4 vA,vB;varying vec3 vCP;float gR;');
  rep(sh, 'f', '#include <map_fragment>', /* glsl */`vec4 arm=texture2D(tArm,vMapUv);if(vB.y>.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5)discard;vec3 b0=texture2D(map,vMapUv).rgb;gAO=arm.r;int T=int(vA.x+.5);float id=vB.w,h=h12(vec2(id,3.));vec3 a=uTc[T*3+(h>.5?0:1)],b=uTc[T*3+2],c=h12(vec2(id,9.))>.5?vec3(.80,.79,.76):vec3(.02);vec3 p=(vCP-vec3(0.,.76,-.40))/vec3(.135,.155,.185);float ax=abs(p.x);vec3 k=a;float st=smoothstep(-.02,.02,.22-ax);k=mix(k,c,st*step(.0,p.y));k=mix(k,b,smoothstep(.03,.0,abs(ax-.27)-.03)*step(.0,p.y));float lo=smoothstep(-.02,.02,-.30-p.y+.35*p.z);k=mix(k,b,lo);float vis=smoothstep(-.02,.03,-p.z-.36+.12*p.y)*smoothstep(.03,-.02,abs(p.y-.02)-.31);float fr=smoothstep(-.02,.02,-p.z-.30+.12*p.y)*smoothstep(.02,-.02,abs(p.y-.02)-.37);k=mix(k,vec3(.015),fr);float pm=smoothstep(.2,.6,arm.b);vec3 col=mix(b0,k*(.6+.4*dot(b0,vec3(.33))/.5),pm);gR=mix(.6,.16,pm);col=mix(col,vec3(.010,.009,.012),vis);gR=mix(gR,.05,vis);diffuseColor.rgb=col;gMask=vA.w;`); rep(sh, 'f', '#include <roughnessmap_fragment>', 'float roughnessFactor=gR;');
}
