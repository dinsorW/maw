// The desert: a height field of dunes shared by the picture and the rules, sand that keeps the furrows worms plough, haze, sky, rock and storm.
import * as THREE from 'three';
export const SIZE = 2560, ARENA = 1000, SUN = new THREE.Vector3(-.62, .33, -.71).normalize(), GN = 1024;
const TAU = Math.PI * 2, CELL = SIZE / GN, W = GN - 1;
export const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// one haze for everything: warm towards the sun, dusty rose away from it
export const HAZE = `vec3 haze(vec3 d){float s=max(dot(d,vec3(${SUN.toArray().map(v => v.toFixed(5))})),0.);return mix(vec3(.47,.285,.185),vec3(.92,.55,.29),pow(s,2.5))+vec3(1.,.66,.33)*pow(s,14.)*.55;}`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvec4 fw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nfw=instanceMatrix*fw;\n#endif\nvFogW=(modelMatrix*fw).xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vFogW;\n' + HAZE + '\n#endif';
C.fog_fragment = '#ifdef USE_FOG\nif(!(dot(gl_FragColor.rgb,vec3(1.))<60.))gl_FragColor.rgb=vec3(.12,.07,.045);\nvec3 fgd=vFogW-cameraPosition;float fgl=length(fgd);fgd/=fgl;gl_FragColor.rgb=mix(gl_FragColor.rgb,haze(fgd),1.-exp(-pow(fgl*fogDensity*(.45+.75*exp(-max(vFogW.y,0.)*.016)),1.25)));\n#endif';

// ---- dunes ----
const H = new Float32Array(GN * GN);
const k0 = TAU / SIZE, wave = (x, z) => { // all frequencies are whole numbers per tile, so the desert repeats without a seam
  const X = x * k0, Z = z * k0, w1 = .55 * Math.sin(X * 3 + Math.sin(Z * 2) * 1.2) + .32 * Math.sin(X * 7 + Z * 3 + 1.3) + .13 * Math.sin(X * 15 - Z * 4 + .6);
  const duneline = (n, ph, wp) => { const f = Z * n / TAU + w1 * wp + ph, q = f - Math.floor(f); return q < .7 ? (q / .7) ** 1.7 : (.5 + .5 * Math.cos((q - .7) / .3 * Math.PI)) ** 1.15; };
  const a = .55 + .45 * Math.sin(X * 4 + Math.sin(Z * 3 + 1) * 1.5) * Math.cos(Z * 2 + X), big = 9 * Math.sin(X * 2 + 1) * Math.sin(Z * 3 + X) + 6 * Math.sin(Z * 2 - X * 3 + 2);
  return big + 27 * a * duneline(9, 0, .9) + 8 * (1.1 - a) * duneline(23, .37, 1.7) + 1.1 * Math.sin(X * 41 + Math.sin(Z * 37) * 2) * Math.sin(Z * 33);
};
for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) H[j * GN + i] = wave(i * CELL, j * CELL);
export function height(x, z) { const u = x / CELL, v = z / CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (p, r) => H[(r & W) * GN + (p & W)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }
const field = (() => { // height, slope, and how much sun a spot gets past the dune in front of it
  const d = new Uint16Array(GN * GN * 4), hf = THREE.DataUtils.toHalfFloat, sl = Math.hypot(SUN.x, SUN.z), sx = SUN.x / sl / CELL, sz = SUN.z / sl / CELL, up = SUN.y / sl;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const n = j * GN + i, h = H[n]; let s = 9; for (let q = 4; q < 150; q *= 1.22) { const g = h + q * up + .4 - H[(Math.round(j + sz * q) & W) * GN + (Math.round(i + sx * q) & W)], v = g / q; if (v < s) s = v; if (s < -.03) break; }
    d[n * 4] = hf(h); d[n * 4 + 1] = hf((H[j * GN + (i + 1 & W)] - H[j * GN + (i - 1 & W)]) / (2 * CELL)); d[n * 4 + 2] = hf((H[(j + 1 & W) * GN + i] - H[(j - 1 & W) * GN + i]) / (2 * CELL)); d[n * 4 + 3] = hf(Math.min(1, Math.max(0, (s + .025) / .07))); }
  const t = new THREE.DataTexture(d, GN, GN, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
export const noiseTex = (() => { // four octaves of tiling value noise, one lone and one grain per channel
  const n = 256, d = new Uint8Array(n * n * 4), vn = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (q, r) => hash(((q % p) + p) % p + s * 17, ((r % p) + p) % p + s); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; let f = 0, a = .5; for (let q = 4; q < 128; q *= 2) { f += a * vn(x * q / n, y * q / n, q, q); a *= .5; } d[o] = f * 255; d[o + 1] = vn(x / 8, y / 8, 32, 3) * 255; d[o + 2] = vn(x / 2, y / 2, 128, 5) * 255; d[o + 3] = hash(x, y) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();
export const uni = { tH: { value: field }, tN: { value: noiseTex }, tT: { value: null }, uT: { value: 0 }, uC: { value: new THREE.Vector2() } };
export const SUNLIT = 'uniform sampler2D tH;float sunlit(vec3 p){float g=texture2D(tH,p.xz/' + SIZE.toFixed(1) + '+' + (.5 / GN).toFixed(6) + ').a;return g;}';

// ---- furrows: worms press a trench with raised banks into a texture that covers the whole arena, and the wind slowly fills it in ----
export function makeTracks(R, low, max) {
  const n = low ? 1024 : 2048, rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false }); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; uni.tT.value = rt.texture;
  const cam = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, -1, 1), sc = new THREE.Scene(), g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), ad = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', at); g.setAttribute('d', ad);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `attribute vec4 a;attribute vec2 d;varying vec2 v;varying float k;void main(){v=position.xy*vec2(2.1,1.);k=a.w;vec2 f=d,r=vec2(-d.y,d.x);vec2 p=a.xy+r*v.x*a.z+f*v.y*a.z*.7;gl_Position=projectionMatrix*vec4(p.x,p.y,0.,1.);}`,
    fragmentShader: 'varying vec2 v;varying float k;void main(){float x=abs(v.x),h=x<1.?-(1.-x*x)*1.15:0.;h+=.62*exp(-pow((x-1.22)/.26,2.));float e=smoothstep(2.1,1.6,x)*smoothstep(1.,.4,abs(v.y));gl_FragColor=vec4(h*k,1.,0.,e);}' })); m.frustumCulled = false; sc.add(m);
  const fs = new THREE.Scene(), fm = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .03, depthTest: false, fog: false })); fs.add(fm); let nf = 0, first = true;
  return { stamp(list, dt) { let i = 0; for (const [x, z, r, dx, dz, k] of list) { if (i >= max) break; at.setXYZW(i, x, z, r, k); ad.setXY(i, dx, dz); i++; } g.instanceCount = i; at.needsUpdate = ad.needsUpdate = true; const ac = R.autoClear; R.autoClear = false; R.setRenderTarget(rt); if (first) { R.setClearColor(0, 0); R.clear(); first = false; } if ((nf += dt) > .7) { nf = 0; R.render(fs, cam); } if (i) R.render(sc, cam); R.setRenderTarget(null); R.autoClear = ac; }, clear() { first = true; } };
}
// ---- sand ----
export function makeSand(low) {
  const n = low ? 150 : 256, p = new Float32Array((n + 1) ** 2 * 3), ix = new Uint32Array(n * n * 6); let o = 0; const wp = u => Math.sign(u) * (.1 * Math.abs(u) + .9 * Math.abs(u) ** 2.6) * 1500;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { p[o++] = wp(i / n * 2 - 1); p[o++] = 0; p[o++] = wp(j / n * 2 - 1); } o = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix[o++] = a; ix[o++] = b; ix[o++] = a + 1; ix[o++] = b; ix[o++] = b + 1; ix[o++] = a + 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .93, metalness: 0 }); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni); const S = SIZE.toFixed(1), hf = (.5 / GN).toFixed(6);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D tH,tT;uniform vec2 uC;varying vec3 vW;`).replace('#include <begin_vertex>', `vec3 transformed=position;transformed.xz+=uC;transformed.y=texture2D(tH,transformed.xz/${S}+${hf}).r;{float f=smoothstep(420.,200.,length(position.xz));if(f>0.)transformed.y+=texture2D(tT,transformed.xz/${S}+.5).r*4.2*f;}vW=transformed;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tH,tT,tN;uniform float uT;varying vec3 vW;vec4 gF,gK;`)
      .replace('#include <map_fragment>', `gF=texture2D(tH,vW.xz/${S}+${hf});gK=texture2D(tT,vW.xz/${S}+.5);float n0=texture2D(tN,vW.xz*.0031).r,n1=texture2D(tN,vW.xz*.021).r,gr=texture2D(tN,vW.xz*.9).a;
        vec3 sc=mix(vec3(.60,.355,.19),vec3(.80,.52,.29),smoothstep(.25,.75,n0*.6+n1*.4));sc*=mix(1.,.72,clamp(-gK.r,0.,1.)*.8+clamp(gK.g,0.,1.)*.12);sc*=.93+.14*gr;diffuseColor.rgb=sc;`)
      .replace('#include <normal_fragment_maps>', `{float ds=length(vViewPosition);vec2 g=gF.gb;float e=1.25/${S};vec2 q=vW.xz/${S}+.5;g+=vec2(texture2D(tT,q+vec2(e,0.)).r-texture2D(tT,q-vec2(e,0.)).r,texture2D(tT,q+vec2(0.,e)).r-texture2D(tT,q-vec2(0.,e)).r)*1.68;
        float un=1.-clamp(gK.g*1.6,0.,1.),wr=texture2D(tN,vW.xz*.006).g*9.+texture2D(tN,vW.xz*.03).r*4.;vec2 rd=normalize(vec2(.35,1.));float f1=exp(-ds*.012),f2=exp(-ds*.05);
        g+=rd*cos(dot(vW.xz,rd)*2.1+wr)*.16*f1*un*(.4+n1);g+=vec2(.8,.6)*cos(dot(vW.xz,vec2(.8,.6))*.42+wr*1.4)*.07*exp(-ds*.004)*un;
        vec2 c=vW.xz*.35;g+=(vec2(texture2D(tN,c).b,texture2D(tN,c+.37).b)-.5)*(.34*f2+.5*gK.g*f1);normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directDiffuse*=gF.a;reflectedLight.directSpecular*=gF.a;{vec3 vd=normalize(vViewPosition);float gl=step(.985,gr)*pow(max(dot(normalize(reflect(-vd,normal)+texture2D(tN,vW.xz*.5).rgb-.5),directLight.direction),0.),10.);reflectedLight.directSpecular+=vec3(1.,.8,.5)*gl*gF.a*1.6*exp(-length(vViewPosition)*.02);}`);
  };
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; return me;
}
// ---- sky and the storm that rings the arena ----
export function makeSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: uni, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tN;uniform float uT;varying vec3 v;${HAZE}void main(){vec3 d=normalize(v);float y=max(d.y,0.),s=max(dot(d,vec3(${SUN.toArray().map(q => q.toFixed(5))})),0.);vec3 c=mix(haze(d),vec3(.30,.235,.225),smoothstep(0.,.75,pow(y,.7)));
      vec2 q=d.xz/(y+.16);float a=texture2D(tN,q*vec2(.03,.09)+uT*.0012).r,b=texture2D(tN,q*vec2(.07,.24)-uT*.002).r;c+=vec3(.26,.15,.08)*smoothstep(.42,.8,a*.65+b*.4)*smoothstep(.02,.2,y)*(.5+1.6*pow(s,3.));
      c+=vec3(1.,.75,.45)*(pow(s,180.)*2.2+smoothstep(.99935,.9996,s)*14.);gl_FragColor=vec4(c,1.);}` }));
}
export function makeStorm() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(ARENA + 210, ARENA + 60, 520, 96, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: uni, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `uniform sampler2D tN;uniform float uT;varying vec2 u;varying vec3 w;${HAZE}void main(){vec2 q=vec2(u.x*14.,u.y*1.4);float a=texture2D(tN,q+vec2(uT*.012,-uT*.006)).r,b=texture2D(tN,q*2.5+vec2(uT*.03,-uT*.014)+a*.3).r,n=a*.65+b*.4;float e=smoothstep(.95,.35,u.y+(.5-n)*1.1);vec3 d=w-cameraPosition;float l=length(d);vec3 c=mix(vec3(.19,.105,.066),vec3(.62,.36,.2),smoothstep(.32,.72,n));c=mix(c,haze(d/l),1.-exp(-pow(l*.00085,1.4)));gl_FragColor=vec4(c,e*.96);}` })); m.position.y = 190; m.renderOrder = 1; m.frustumCulled = false; return m;
}
// ---- rock: leaning stacks of strata ----
export const rocks = []; for (let i = 0; i < 17; i++) { const a = i * 2.4 + hash(i) * .8, d = 230 + 700 * Math.sqrt((i + .5) / 17) * (.85 + .15 * hash(i, 2)); rocks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 15 + 17 * hash(i, 3) }); }
export function makeRocks() {
  const g = new THREE.IcosahedronGeometry(1, 5), P = [], N = []; const q = new THREE.Vector3();
  rocks.forEach((k, i) => { const n = 3 + (i % 3); for (let j = 0; j < n; j++) { const a = j * 2.2 + i, off = j ? k.r * .75 : 0, s = k.r * (j ? .35 + .4 * hash(i, j) : 1), hh = s * (j ? 1.2 : 2.1 + 1.6 * hash(i, 9)), cx = k.x + Math.cos(a) * off, cz = k.z + Math.sin(a) * off, y0 = height(cx, cz) - s * .3, p = g.attributes.position;
      const f = (x, y, z, o) => { q.set(x, y, z); const an = Math.atan2(z, x), ly = y * 6 + i, st = .1 * Math.sin(ly * 2.3) + .06 * Math.sin(ly * 5.1), m = Math.max(.25, Math.hypot(x, z)), sq = Math.min(1.25, 1 / Math.max(.8, m)) * (1 + st + .13 * Math.sin(an * 3 + i) + .09 * Math.sin(an * 7 + y * 3 + j) + .05 * Math.sin(an * 17 + y * 9)); o.push(cx + x * sq * s + y * s * .18 * Math.cos(i), y0 + (Math.sign(y) * Math.abs(y) ** .7) * hh, cz + z * sq * s + y * s * .18 * Math.sin(i)); };
      for (let v = 0; v < p.count; v++) f(p.getX(v), p.getY(v), p.getZ(v), P); } });
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: .95 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN;varying vec3 vW;').replace('#include <map_fragment>', 'float st=texture2D(tN,vec2(vW.y*.045,(vW.x+vW.z)*.002)).r,ro=texture2D(tN,(vW.xz+vW.yy)*.05).r;diffuseColor.rgb*=.55+.9*st*ro*2.;').replace('#include <normal_fragment_maps>', '{vec3 k=vec3(texture2D(tN,vW.xy*.07).r,texture2D(tN,vW.yz*.07).r,texture2D(tN,vW.zx*.07).r)-.5;normal=normalize(normal+k*1.1);float up=smoothstep(.45,.8,(vec4(normal,0.)*viewMatrix).y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.44,.24),up*.8);}'); };
  const o = new THREE.Mesh(b, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
}
