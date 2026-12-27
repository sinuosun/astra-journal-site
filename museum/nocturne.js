import * as THREE from 'three';

// Shared Circadian Celestial Light Uniforms (时间的光影)
// Allows real-time transitions between Nocturne (子夜星海), Dawn (破晓微光), and Dusk (黄昏余晖).
export const CIRCADIAN_PRESETS = {
  nocturne: {
    label: '子夜星海',
    sky: [0.40, 0.68, 1.02],
    warm: [1.0, 0.44, 0.14],
    slope: [0.196, -0.18],
    coolGain: 1.05,
    warmGain: 1.04,
    shaftGain: 0.011,
    fog: 0x1a2c44
  },
  dawn: {
    label: '破晓微光',
    sky: [0.64, 0.80, 1.0],
    warm: [1.0, 0.62, 0.34],
    slope: [0.27, -0.14],
    coolGain: 1.24,
    warmGain: 0.82,
    shaftGain: 0.025,
    fog: 0x2f435d
  },
  dusk: {
    label: '黄昏余晖',
    sky: [0.56, 0.64, 0.96],
    warm: [1.08, 0.50, 0.18],
    slope: [-0.26, -0.16],
    coolGain: 0.82,
    warmGain: 1.32,
    shaftGain: 0.028,
    fog: 0x2b2c43
  }
};

export const circadianUniforms = {
  uSkyTint: { value: new THREE.Vector3(...CIRCADIAN_PRESETS.nocturne.sky) },
  uWarmTint: { value: new THREE.Vector3(...CIRCADIAN_PRESETS.nocturne.warm) },
  uBeamSlope: { value: new THREE.Vector2(...CIRCADIAN_PRESETS.nocturne.slope) },
  uCoolGain: { value: CIRCADIAN_PRESETS.nocturne.coolGain },
  uWarmGain: { value: CIRCADIAN_PRESETS.nocturne.warmGain },
  uShaftGain: { value: CIRCADIAN_PRESETS.nocturne.shaftGain }
};

export function resolveAutoCircadianMode() {
  const h = new Date().getHours();
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 17 && h < 21) return 'dusk';
  return 'nocturne';
}

export function applyCircadianPreset(mode, scene) {
  const resolved = mode === 'auto' ? resolveAutoCircadianMode() : mode;
  const p = CIRCADIAN_PRESETS[resolved] || CIRCADIAN_PRESETS.nocturne;
  circadianUniforms.uSkyTint.value.set(...p.sky);
  circadianUniforms.uWarmTint.value.set(...p.warm);
  circadianUniforms.uBeamSlope.value.set(...p.slope);
  circadianUniforms.uCoolGain.value = p.coolGain;
  circadianUniforms.uWarmGain.value = p.warmGain;
  circadianUniforms.uShaftGain.value = p.shaftGain;
  if (scene && scene.fog) {
    scene.fog.color.setHex(p.fog);
  }
  if (scene && scene.background && scene.background.isColor) {
    scene.background.setHex(p.fog);
  }
  return resolved;
}

// In metres, in the same frame as the shell and the shadow camera.
// Compute the optical path to each visible fragment with circadian sky/warm balance,
// richer chiaroscuro occlusion, and museum picture-light cones in the Gallery.
const lighting = `
varying vec3 vHall;
uniform vec3 uSkyTint;
uniform vec3 uWarmTint;
uniform vec2 uBeamSlope;
uniform float uCoolGain;
uniform float uWarmGain;
uniform float uShaftGain;
vec2 projectEye(vec3 p){ return p.xz + uBeamSlope*(29.23-p.y); }
float pool(float x){ return 1./(1.+x*x); }
float scatter(vec3 p){
  vec2 a=projectEye(cameraPosition);
  vec2 d=projectEye(p)-a;
  float l2=max(dot(d,d),.00001);
  float t=-dot(a,d)/l2;
  float r2=dot(a+t*d,a+t*d);
  float halfChord=sqrt(max(0.,(16.90-r2)/l2));
  float len=max(0.,min(1.,t+halfChord)-max(0.,t-halfChord));
  float h=mix(cameraPosition.y,p.y,clamp(t,0.,1.));
  float rays=.78+.14*sin(r2*1.5)+.08*sin(r2*3.2);
  return rays*min(9.5,len*distance(cameraPosition,p))*(1.-smoothstep(4.8,14.5,r2))
    *smoothstep(0.9,3.4,h)*(1.-smoothstep(26.5,29.5,h));
}
vec3 nocturne(vec3 light, vec3 pigment, vec3 p, float metal){
  float r=length(p.xz), y=p.y, x=abs(p.x);
  vec3 amber=uWarmTint*uWarmGain, moon=uSkyTint*uCoolGain;
  float warm=0., cool=0., gain=.74;
  if(r<18.9){
    vec2 q=projectEye(p);
    float u=length(q);
    float az=atan(p.z,x+.0001);
    float col=length(vec2(r-14.2,14.2*mod(az+.392699,.392699)-2.78817));
    float h=min(abs(y-3.35),abs(y-11.65));
    float bay=abs(mod(az,1.570796)-.785398);
    float dx=min(bay,abs(bay-.40693))*17.55;
    warm=1.72*pool(dx*1.92)*pool(h*.71)*pool((r-17.58)*1.5);
    warm+=pool((r-14.25)*1.25)*(.32*pool((y-1.)*.76)+.24*pool((y-9.7)*.8));
    warm+=smoothstep(10.,14.,r)*(.58*pool((y-7.64)*3.4)+.70*pool((y-15.48)*3.8));
    warm+=.42*pool(r*.26)*pool(y*.6);
    warm*=.55+.45*smoothstep(0.,.65,abs(y-8.8));
    float contact=1.-.87*pool(max(0.,r-1.65)*2.)*pool(y*6.);
    gain=.28+.35*smoothstep(7.,24.,y);
    gain*=contact;
    gain*=1.-.78*pool(col*1.35)*pool(y*2.);
    float spoke=abs(sin(atan(q.y,q.x+.001)*8.))*u;
    float pane=smoothstep(.03,.48,spoke)*smoothstep(.01,.34,abs(u-7.3));
    cool=2.65*(1.-smoothstep(3.58,4.6,u))+
      (.06+.36*pane)*(1.-smoothstep(9.,12.5,u));
    cool*=smoothstep(1.35,2.85,r+y);
    cool+=.26*smoothstep(13.,23.,y);
    // Subtle polished marble floor Fresnel bounce under the oculus light shaft
    if(y<.08){
      float sheen=(1.-smoothstep(2.4,10.5,u))*.28;
      cool+=sheen;
    }
  } else if(p.z>17.){
    float cx=abs(mod(p.x,3.5)-1.75);
    float axis=pool(cx*1.54)*pool((p.z-23.2)*1.2);
    warm=axis*(2.3*pool((y-.95)*.66)+1.0*pool((y-7.65)*1.7));
    warm+=2.7*pool((x-3.35)*.86)*pool((y-3.25)*.55)*pool((p.z-18.7)*.84);
    warm+=.85*pool((y-8.55)*3.)*smoothstep(17.,22.,p.z)*pool((p.z-22.)*.44);
    warm+=.90*pool((x-14.35)*.52)*pool((y-1.5)*.55)*pool((p.z-20.4)*2.);
    warm+=1.75*pool((x-4.02)*1.6)*pool((mod(p.z-23.8,6.4)-3.2)*.85)*pool((y+.7)*1.7);
    gain=.48+.26*smoothstep(0.,12.,y);
  } else if(p.z < -18. && p.z > -66.){
    float skylightHeight=11.26-y;
    vec2 lantern=p.xz+uBeamSlope*skylightHeight;
    float bayOffset=mod(lantern.y+27.25,7.5)-3.75;
    float across=abs(lantern.x);
    float lengthwise=abs(bayOffset);
    float edge=(1.-smoothstep(2.85,3.55,across))*(1.-smoothstep(2.65,3.25,lengthwise));
    float mullions=mix(.52,1.,smoothstep(.03,.17,min(abs(across-1.85),across)));
    mullions*=mix(.52,1.,smoothstep(.04,.19,min(abs(lengthwise-1.65),lengthwise)));
    cool=.52*edge*mullions*pool(y*.88);
    // Warm museum picture-light cones washing down across every framed artwork
    float pictureBay=abs(mod(p.z+27.25,7.5)-3.75);
    float pictureCone=pool(pictureBay*.56)*pool((y-3.85)*.62)*pool((x-6.42)*1.95);
    float pictureTop=pool(pictureBay*.92)*pool((y-4.95)*1.45)*pool((x-6.42)*2.6);
    warm=.68*pictureCone+.42*pictureTop+.64*pool((y-7.48)*1.8)*smoothstep(4.8,6.5,x);
    warm+=.22*pool(pictureBay*.48)*pool((x-4.04)*.85)*pool(y*2.1);
    float benchZ=abs(mod(p.z+34.75,15.)-7.5);
    float shadow=1.-.87*pool(x*2.65)*pool(benchZ*.88)*pool(y*12.);
    gain=.64*shadow;
    cool*=shadow;
  }
  vec3 fill=(moon*cool+amber*warm)*pigment;
  vec3 result=mix(light*gain+fill,light*1.28+fill*.32,metal);
  if(abs(p.z)<80. && abs(cameraPosition.z)<80.)
    result+=moon*uShaftGain*scatter(p);
  return result;
}
`;

export function lightStone(mats) {
  for (const mat of new Set(Object.values(mats))) {
    if (!mat.isMeshStandardMaterial || mat.transparent || mat.emissive.getHex()) continue;
    mat.customProgramCacheKey = () => 'astra-nocturne-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSkyTint = circadianUniforms.uSkyTint;
      shader.uniforms.uWarmTint = circadianUniforms.uWarmTint;
      shader.uniforms.uBeamSlope = circadianUniforms.uBeamSlope;
      shader.uniforms.uCoolGain = circadianUniforms.uCoolGain;
      shader.uniforms.uWarmGain = circadianUniforms.uWarmGain;
      shader.uniforms.uShaftGain = circadianUniforms.uShaftGain;
      shader.vertexShader = 'varying vec3 vHall;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 ptHall=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          ptHall=instanceMatrix*ptHall;
        #endif
        vHall=(modelMatrix*ptHall).xyz;
      `);
      shader.fragmentShader = lighting + shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight=nocturne(outgoingLight,diffuseColor.rgb,vHall,metalnessFactor);
        #include <opaque_fragment>
      `);
    };
  }
  mats.carraraFloor.roughness = 0.56;
  mats.agedBrass.roughness = 0.64;
  mats.parquetFloor.roughness = 0.76;
}

// Deep blue enamel with engraved stereographic arcs. One shared atlas,
// one set of mouldings, baked by the existing zone batcher.
export function addAstrolabe(group, m) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createRadialGradient(224, 385, 20, 256, 465, 570);
  sky.addColorStop(0, '#366289'); sky.addColorStop(0.65, '#152f51'); sky.addColorStop(1, '#070f20');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 1024);
  let seed = 42;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.fillStyle = '#fff4ce';
  for (let i = 0; i < 1250; i++) {
    const s = rand() ** 7 * 2 + 0.6;
    ctx.globalAlpha = 0.3 + rand() * 0.7; ctx.fillRect(rand() * 512, rand() * 1024, s, s);
  }
  ctx.globalAlpha = 0.64; ctx.strokeStyle = '#ebc681'; ctx.translate(256, 444);
  function circle(r, width = 1.4) {
    ctx.lineWidth = width; ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI); ctx.stroke();
  }
  for (const r of [155, 192, 199]) circle(r);
  for (let i = 0; i < 120; i++) {
    ctx.rotate(Math.PI / 60); ctx.fillRect(-1, 201, 2, i % 5 ? 5 : 13);
  }
  ctx.globalAlpha = 0.54;
  for (const y of [-305, 305]) {
    ctx.fillRect(-1, y - 72, 2, 144);
    ctx.beginPath(); ctx.moveTo(0, y - 34); ctx.lineTo(11, y); ctx.lineTo(0, y + 34); ctx.lineTo(-11, y); ctx.fill();
  }
  const atlas = document.createElement('canvas');
  atlas.width = 2048; atlas.height = 2048;
  const pen = atlas.getContext('2d');
  for (let phase = 0; phase < 8; phase++) {
    pen.save();
    pen.translate(phase % 4 * 512, Math.floor(phase / 4) * 1024);
    pen.drawImage(canvas, 0, 0);
    pen.translate(256, 444);
    const angle = (phase + 0.5) * Math.PI / 4;
    const moon = pen.getImageData(phase % 4 * 512 + 124, Math.floor(phase / 4) * 1024 + 312, 264, 264);
    for (let i = 0; i < 264 * 264; i++) {
      const x = (i % 264 - 131.5) / 132, y = (Math.floor(i / 264) - 131.5) / 132;
      if (x * x + y * y > 1) continue;
      const z = Math.sqrt(1 - x * x - y * y);
      const brightness = Math.pow(Math.max(0, x * Math.sin(angle) - z * Math.cos(angle)), 0.32) * (0.88 + 0.12 * rand());
      moon.data.set([21 + 234 * brightness, 35 + 193 * brightness, 56 + 129 * brightness, 255], 4 * i);
    }
    pen.putImageData(moon, phase % 4 * 512 + 124, Math.floor(phase / 4) * 1024 + 312);
    pen.fillStyle = '#d3b586'; pen.font = '32px Georgia'; pen.textAlign = 'center';
    pen.fillText(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][phase], 0, 434);
    pen.restore();
  }
  const tex = new THREE.CanvasTexture(atlas); tex.colorSpace = THREE.SRGBColorSpace;
  const enamel = new THREE.MeshBasicMaterial({ map: tex });
  const face = new THREE.Shape();
  face.moveTo(-1.36, 0); face.lineTo(1.36, 0);
  face.absarc(0, 3.94, 1.36, 0, Math.PI, false); face.closePath();
  const geo = new THREE.ShapeGeometry(face, 32);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 2.72 + 0.5, position.getY(i) / 5.3);
  function place(parent, g, mat, x, y, z) {
    const obj = new THREE.Mesh(g, mat); obj.position.set(x, y, z); parent.add(obj); return obj;
  }
  for (let q = 0; q < 4; q++) for (const delta of [0.582, 0.989]) for (const y of [1.04, 9.48]) {
    const a = q * Math.PI / 2 + delta;
    if (y < 2 && Math.cos(a) > 0) continue;
    const bay = new THREE.Group();
    bay.rotation.y = a + Math.PI; bay.position.set(17.82 * Math.sin(a), y, 17.82 * Math.cos(a)); group.add(bay);
    const phase = (q * 2 + Number(delta > 0.8) + (y < 2 ? 4 : 0)) % 8;
    const panel = geo.clone(), coords = panel.attributes.uv;
    for (let i = 0; i < coords.count; i++) coords.setXY(i, (coords.getX(i) + phase % 4) / 4, (coords.getY(i) + 1 - Math.floor(phase / 4)) / 2);
    place(bay, panel, enamel, 0, 0, 0);
    for (const [r, t, mat] of [[1.43, 0.104, m.darkMarble], [1.34, 0.034, m.gildedBronze], [1.54, 0.026, m.agedBrass]]) {
      place(bay, new THREE.TorusGeometry(r, t, 8, 36, Math.PI), mat, 0, 3.94, 0.055);
      for (const sign of [-1, 1]) place(bay, new THREE.CylinderGeometry(t, t, 3.94, 8), mat, r * sign, 1.97, 0.055);
    }
    place(bay, new THREE.BoxGeometry(3.27, 0.18, 0.32), m.darkMarble, 0, 0, 0.04);
    place(bay, new THREE.BoxGeometry(3.30, 0.038, 0.34), m.gildedBronze, 0, 0.096, 0.04);
  }
  for (const [r, w, mat] of [[5.91, 0.04, m.agedBrass], [6, 0.46, m.darkMarble], [6.46, 0.055, m.gildedBronze], [6.63, 0.024, m.agedBrass], [12.9, 0.06, m.darkMarble]]) {
    place(group, new THREE.RingGeometry(r, r + w, 160), mat, 0, 0.013, 0).rotation.x = -Math.PI / 2;
  }
  for (let i = 0; i < 180; i++) {
    const a = i * Math.PI / 90, l = i % 15 === 0 ? 0.4 : i % 5 === 0 ? 0.25 : 0.1;
    place(group, new THREE.BoxGeometry(i % 5 ? 0.016 : 0.042, 0.009, l), m.gildedBronze,
      (6.44 - l / 2) * Math.sin(a), 0.02, (6.44 - l / 2) * Math.cos(a)).rotation.y = a;
  }
}
