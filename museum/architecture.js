import {paintVault} from './fresco.js?v=vault1';
import {createFirmament} from './firmament.js';
import {lightStone, addAstrolabe} from './nocturne.js';
/**
 * ASTRA — MUSEUM OF ETERNITY
 * Full Metric Neoclassical 3D Architecture, GLB Instancing, Per-Zone Static Batching,
 * Pooled Dynamic Museum Lighting, Bespoke 3D Framing & Cosmos (`architecture.js`)
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { computeFramingScheme } from './curator-data.js';
import {
  STAIR_THETA_START,
  STAIR_THETA_END,
  STAIR_R_INNER,
  STAIR_R_OUTER,
  MEZZANINE_Y
} from './collision.js';

/**
 * Safely merges an array of BufferGeometries (handling mixed indexed & non-indexed extrusions).
 */
function mergeGeometriesSafe(geos) {
  if (!geos || geos.length === 0) return null;
  if (geos.length === 1) {
    const single = geos[0].clone();
    single.computeBoundingSphere();
    return single;
  }
  const allIndexed = geos.every((g) => g.index !== null);
  const normalized = geos.map((g) => {
    const c = (!allIndexed && g.index) ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(c.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') {
        c.deleteAttribute(name);
      }
    }
    if (!c.attributes.uv) {
      const count = c.attributes.position.count;
      c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return c;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (merged) merged.computeBoundingSphere();
  return merged;
}

export class MuseumArchitectureBuilder {
  constructor(scene, matLib, quality = 'balanced') {
    this.scene = scene;
    this.matLib = matLib;
    this.mats = matLib.materials;
    this.quality = quality;
    this.gltfLoader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();

    this.root = new THREE.Group();
    this.root.name = 'AstraMuseumArchitecture';
    this.scene.add(this.root);

    this.cosmosGroup = new THREE.Group();
    this.cosmosGroup.name = 'AstraCosmosEnvironment';
    this.scene.add(this.cosmosGroup);

    // Interactive & Collision Registries
    this.interactables = [];
    this.walkableFloors = [];
    this.exhibitNodes = [];
    this.folioNodes = [];
    this.telescopeNode = null;
    this.armillaryAnim = {};

    // Global Instancing Accumulators (flushed once after zone construction)
    this._columnTransforms = { portico: [], atrium: [] };
    this._sconceTransforms = [];
    this._torchereTransforms = [];
    this._balusterTransforms = [];
    this._warmDecalTransforms = []; // Soft 2700K/3000K radial light-wash decals

    // Constant Dynamic Light Pool (Zero runtime shader recompiles!)
    this.virtualPointAnchors = [];
    this.pointPool = [];
    this.spotPool = [];

    this.cinemaState = {
      inRoom: false,
      playing: true,
      dimFactor: 1.0,
      cinemaAnchor: null,
      screenAnchor: null,
      filmCanvas: null,
      filmCtx: null,
      filmTexture: null,
      videoElement: null
    };
    this.glbPrototypes = {};
  }

  async buildAll(curatorialData, onProgress) {
    await this._loadGLBAssets((p) => onProgress && onProgress(p * 0.42));

    this._initDynamicLightPools();
    lightStone(this.mats);
    this._buildCosmosEnvironment();
    onProgress && onProgress(0.52);

    this._buildThresholdExterior();
    onProgress && onProgress(0.64);

    this._buildCelestialAtrium();
    onProgress && onProgress(0.76);

    await this._buildGalleryOfMemories(curatorialData.mappedExhibits);
    onProgress && onProgress(0.88);

    this._buildArchiveOfTime(curatorialData.essays);
    this._buildCelestialCinema(curatorialData.videoExhibits);
    this._buildObservatoryTerrace();

    this._flushGlobalInstancedProps();
    onProgress && onProgress(1.0);
  }

  async _loadGLBAssets(onProgress) {
    const files = [
      ['colHigh', './models/corinthian_column_high.glb'],
      ['colLod1', './models/corinthian_column_lod1.glb'],
      ['armillary', './models/eternal_armillary_sphere.glb'],
      ['torchere', './models/bronze_torchere.glb'],
      ['bench', './models/museum_bench.glb'],
      ['telescope', './models/observatory_telescope.glb'],
      ['spiralStair', './models/library_spiral_stair.glb']
    ];
    let loaded = 0;
    await Promise.all(
      files.map(([key, url]) =>
        new Promise((resolve, reject) => {
          this.gltfLoader.load(
            url,
            (gltf) => {
              this.glbPrototypes[key] = gltf.scene;
              loaded++;
              onProgress && onProgress(loaded / files.length);
              resolve();
            },
            undefined,
            (err) => reject(err)
          );
        })
      )
    );
  }

  /**
   * Allocates a fixed-size pool of dynamic lights (3 PointLights + 2 SpotLights in High/Balanced,
   * 2 PointLights + 0 SpotLights in Eco) so active shader light count NEVER exceeds 7 and NEVER recompiles.
   */
  _initDynamicLightPools() {
    const nPoints = this.quality === 'eco' ? 2 : 3;
    for (let i = 0; i < nPoints; i++) {
      const pt = new THREE.PointLight(0xffd294, 0.0, 18.0, 1.5);
      pt.position.set(0, -100, 0);
      this.root.add(pt);
      this.pointPool.push({ light: pt, boundAnchor: null });
    }

    const nSpots = this.quality === 'eco' ? 0 : 2;
    for (let i = 0; i < nSpots; i++) {
      const sp = new THREE.SpotLight(0xfff0d4, 0.0, 12.5, 0.52, 0.84, 1.35);
      sp.position.set(0, -100, 0);
      const tgt = new THREE.Object3D();
      tgt.position.set(0, -100, -1);
      this.root.add(sp, tgt);
      sp.target = tgt;
      this.spotPool.push({ light: sp, target: tgt, boundExhibit: null });
    }
  }

  /**
   * Merges static single-material child meshes within `zoneGroup` per material/shadow bucket,
   * preserving tight per-zone frustum culling while slashing hundreds of draw calls per hall down to ~6-9.
   */
  _batchStaticZoneMeshes(zoneGroup) {
    zoneGroup.updateMatrixWorld(true);
    const invZone = new THREE.Matrix4().copy(zoneGroup.matrixWorld).invert();
    const interactSet = new Set(this.interactables);
    const floorSet = new Set(this.walkableFloors);

    const buckets = new Map();
    const toRemove = [];

    zoneGroup.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      if (obj.userData.noBatch || interactSet.has(obj) || floorSet.has(obj)) return;
      if (Array.isArray(obj.material) || !obj.material) return;

      const mat = obj.material;
      const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.userData.ignoreWhitebox ? 1 : 0}|${obj.userData.hideInWhitebox ? 1 : 0}`;
      if (!buckets.has(key)) {
        buckets.set(key, {
          mat,
          castShadow: obj.castShadow,
          receiveShadow: obj.receiveShadow,
          ignoreWhitebox: !!obj.userData.ignoreWhitebox,
          hideInWhitebox: !!obj.userData.hideInWhitebox,
          geos: []
        });
      }
      const relMat = new THREE.Matrix4().multiplyMatrices(invZone, obj.matrixWorld);
      const g = obj.geometry.clone();
      g.applyMatrix4(relMat);
      buckets.get(key).geos.push(g);
      toRemove.push(obj);
    });

    for (const m of toRemove) {
      if (m.parent) m.parent.remove(m);
    }

    for (const b of buckets.values()) {
      const merged = mergeGeometriesSafe(b.geos);
      b.geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const batchedMesh = new THREE.Mesh(merged, b.mat);
      batchedMesh.castShadow = b.castShadow;
      batchedMesh.receiveShadow = b.receiveShadow;
      batchedMesh.userData.ignoreWhitebox = b.ignoreWhitebox;
      batchedMesh.userData.hideInWhitebox = b.hideInWhitebox;
      zoneGroup.add(batchedMesh);
    }
  }

  _flushGlobalInstancedProps() {
    const dummy = new THREE.Object3D();

    // 1. All 38 Corinthian Columns -> 1 or 2 InstancedMeshes!
    const colProto = this.quality === 'eco' ? this.glbPrototypes.colLod1 : this.glbPrototypes.colHigh;
    let colGeo = null;
    colProto.traverse((m) => {
      if (m.isMesh && !colGeo) colGeo = m.geometry;
    });
    if (colGeo) {
      const allCols = [...this._columnTransforms.portico, ...this._columnTransforms.atrium];
      const colInst = new THREE.InstancedMesh(colGeo, this.mats.carrara, allCols.length);
      colInst.castShadow = true;
      colInst.receiveShadow = true;
      allCols.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.rotY || 0, 0);
        dummy.scale.set(c.sxz, c.sy, c.sxz);
        dummy.updateMatrix();
        colInst.setMatrixAt(i, dummy.matrix);
      });
      colInst.instanceMatrix.needsUpdate = true;
      this.root.add(colInst);
    }

    // 2. All Turned Stone Balusters across Bridge, Wings & Observatory Terrace -> 1 InstancedMesh!
    if (this._balusterTransforms.length > 0) {
      const balInst = new THREE.InstancedMesh(this._createBalusterGeometry(), this.mats.limestoneFine, this._balusterTransforms.length);
      balInst.castShadow = true;
      balInst.receiveShadow = true;
      this._balusterTransforms.forEach((m4, i) => balInst.setMatrixAt(i, m4));
      balInst.instanceMatrix.needsUpdate = true;
      this.root.add(balInst);
    }

    // 3. All 8 Star-Bridge Palais Garnier Bronze Torchères -> 2 InstancedMeshes (BronzeFrame + GlowGlass)
    if (this._torchereTransforms.length > 0) {
      let frameGeo = null, glowGeo = null;
      this.glbPrototypes.torchere.traverse((m) => {
        if (!m.isMesh) return;
        if (m.name.includes('Glow')) glowGeo = m.geometry;
        else frameGeo = m.geometry;
      });
      if (frameGeo && glowGeo) {
        const nT = this._torchereTransforms.length;
        const fInst = new THREE.InstancedMesh(frameGeo, this.mats.darkBronze, nT);
        fInst.castShadow = true;
        const gInst = new THREE.InstancedMesh(glowGeo, this.mats.warmLampGlow, nT);
        gInst.userData.ignoreWhitebox = true;
        this._torchereTransforms.forEach((t, i) => {
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          fInst.setMatrixAt(i, dummy.matrix);
          gInst.setMatrixAt(i, dummy.matrix);
        });
        this.root.add(fInst, gInst);
      }
    }

    // 4. All Wall Sconces -> 3 InstancedMeshes (Bracket + Cup + 2700K Frosted Bulb)
    if (this._sconceTransforms.length > 0) {
      const bp = new THREE.CylinderGeometry(0.11, 0.13, 0.04, 12);
      bp.rotateX(Math.PI * 0.5);
      const arm = new THREE.BoxGeometry(0.035, 0.035, 0.24);
      arm.translate(0, -0.02, 0.12);
      const bracketGeo = mergeGeometriesSafe([bp, arm]);

      const cupGeo = new THREE.CylinderGeometry(0.075, 0.04, 0.07, 12);
      cupGeo.translate(0, 0.02, 0.22);

      const bulbGeo = new THREE.SphereGeometry(0.078, 12, 10);
      bulbGeo.translate(0, 0.11, 0.22);

      const nS = this._sconceTransforms.length;
      const brkInst = new THREE.InstancedMesh(bracketGeo, this.mats.agedBrass, nS);
      const cupInst = new THREE.InstancedMesh(cupGeo, this.mats.gildedBronze, nS);
      const blbInst = new THREE.InstancedMesh(bulbGeo, this.mats.warmLampGlow, nS);
      blbInst.userData.ignoreWhitebox = true;

      this._sconceTransforms.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        brkInst.setMatrixAt(i, dummy.matrix);
        cupInst.setMatrixAt(i, dummy.matrix);
        blbInst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(brkInst, cupInst, blbInst);
    }

    // 5. Soft Analytic 2700K/3000K Radial Light-Pool Decals (Sconces, Bridge Lamps & Distant Paintings!)
    if (this._warmDecalTransforms.length > 0) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(255, 224, 168, 0.42)');
      g.addColorStop(0.42, 'rgba(255, 206, 134, 0.16)');
      g.addColorStop(1.0, 'rgba(255, 190, 110, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(c);
      glowTex.colorSpace = THREE.SRGBColorSpace;

      const decalMat = new THREE.MeshBasicMaterial({
        map: glowTex, opacity: .19,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      });
      const nD = this._warmDecalTransforms.length;
      const decInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), decalMat, nD);
      decInst.userData.ignoreWhitebox = true;
      decInst.userData.hideInWhitebox = true;

      this._warmDecalTransforms.forEach((d, i) => {
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(d.rx || 0, d.ry || 0, d.rz || 0);
        dummy.scale.set(d.sx, d.sy, 1);
        dummy.updateMatrix();
        decInst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(decInst);
    }
  }

  // ==========================================================================
  // Shared Architectural Geometry Helpers
  // ==========================================================================

  _createBalusterGeometry() {
    if (this._balusterGeo) return this._balusterGeo;
    const pts = [
      new THREE.Vector2(0.085, 0.00),
      new THREE.Vector2(0.085, 0.08),
      new THREE.Vector2(0.052, 0.14),
      new THREE.Vector2(0.042, 0.24),
      new THREE.Vector2(0.092, 0.40),
      new THREE.Vector2(0.074, 0.54),
      new THREE.Vector2(0.038, 0.68),
      new THREE.Vector2(0.064, 0.77),
      new THREE.Vector2(0.082, 0.84),
      new THREE.Vector2(0.082, 0.90)
    ];
    this._balusterGeo = new THREE.LatheGeometry(pts, 12);
    return this._balusterGeo;
  }

  _addStraightBalustrade(parent, x0, z0, x1, z1, yBase, mat = this.mats.limestoneFine, topBrass = false) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;

    const grp = new THREE.Group();
    grp.position.set(mx, yBase, mz);
    grp.rotation.y = ang;

    const bot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, len), mat);
    bot.position.y = 0.07;
    bot.castShadow = true;
    bot.receiveShadow = true;
    grp.add(bot);

    const top = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, len + 0.04), topBrass ? this.mats.agedBrass : mat);
    top.position.y = 1.03;
    top.castShadow = true;
    top.receiveShadow = true;
    grp.add(top);

    const sub = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, len), mat);
    sub.position.y = 0.96;
    grp.add(sub);

    parent.add(grp);
    grp.updateMatrixWorld(true);

    const count = Math.max(2, Math.floor(len / 0.35));
    const localDummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      localDummy.position.set(0, 0.12, t * (len - 0.25));
      localDummy.scale.set(1, 0.92, 1);
      localDummy.updateMatrix();
      const worldM4 = new THREE.Matrix4().multiplyMatrices(grp.matrixWorld, localDummy.matrix);
      this._balusterTransforms.push(worldM4);
    }
    return grp;
  }

  _registerWallSconce(x, y, z, rotY, { addWallHalo = true, addVirtualLight = false, lightIntensity = 2.4, lightDist = 13.0 } = {}) {
    this._sconceTransforms.push({ x, y, z, rotY });
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    if (addWallHalo) {
      this._warmDecalTransforms.push({
        x: x + nx * 0.03,
        y: y + 0.12,
        z: z + nz * 0.03,
        rx: 0,
        ry: rotY,
        rz: 0,
        sx: 1.85,
        sy: 2.35
      });
    }
    if (addVirtualLight) {
      // Offset 0.68m out from wall so irradiance never creates a nuclear bloom circle on limestone!
      const anchor = {
        pos: new THREE.Vector3(x + nx * 0.68, y + 0.18, z + nz * 0.68),
        color: 0xffd190,
        intensity: lightIntensity,
        currentIntensity: lightIntensity,
        distance: lightDist
      };
      this.virtualPointAnchors.push(anchor);
      return anchor;
    }
    return null;
  }

  _buildClassicalArchPortal({ width = 4.6, clearHeight = 7.6, totalWidth = 7.0, totalHeight = 8.8, depth = 1.4, mat = this.mats.limestoneFine }) {
    const grp = new THREE.Group();
    const r = width * 0.5;
    const springY = clearHeight - r;
    const pierW = (totalWidth - width) * 0.5;

    for (const s of [-1, 1]) {
      const px = s * (r + pierW * 0.5);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, springY, depth), mat);
      pier.position.set(px, springY * 0.5, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      grp.add(pier);

      const base = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.12, 0.36, depth + 0.12), this.mats.carrara);
      base.position.set(px, 0.18, 0);
      grp.add(base);

      const impost = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.18, 0.22, depth + 0.18), this.mats.carrara);
      impost.position.set(px, springY - 0.05, 0);
      grp.add(impost);
    }

    const shape = new THREE.Shape();
    shape.moveTo(-totalWidth * 0.5, springY);
    shape.lineTo(-r, springY);
    shape.absarc(0, springY, r, Math.PI, 0, true);
    shape.lineTo(totalWidth * 0.5, springY);
    shape.lineTo(totalWidth * 0.5, totalHeight);
    shape.lineTo(-totalWidth * 0.5, totalHeight);
    shape.closePath();

    const spandrelGeo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
    spandrelGeo.translate(0, 0, -depth * 0.5);
    const spandrel = new THREE.Mesh(spandrelGeo, mat);
    spandrel.castShadow = true;
    spandrel.receiveShadow = true;
    grp.add(spandrel);

    const nVoussoirs = 13;
    for (let i = 0; i < nVoussoirs; i++) {
      const isKeystone = i === 6;
      const a0 = Math.PI - ((i + 0.06) / nVoussoirs) * Math.PI;
      const a1 = Math.PI - ((i + 0.94) / nVoussoirs) * Math.PI;
      const vShape = new THREE.Shape();
      const rIn = r - 0.02;
      const rOut = r + (isKeystone ? 0.54 : 0.35);
      vShape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      vShape.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
      vShape.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      vShape.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
      vShape.closePath();

      const vDepth = depth + (isKeystone ? 0.22 : 0.12);
      const vGeo = new THREE.ExtrudeGeometry(vShape, {
        depth: vDepth,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.014,
        bevelSegments: 1
      });
      vGeo.translate(0, springY, -vDepth * 0.5);
      const vMesh = new THREE.Mesh(vGeo, isKeystone ? this.mats.carrara : mat);
      grp.add(vMesh);
    }

    return grp;
  }

  _makeInscriptionTexture({ lines, width = 1024, height = 192, bg = '#2b2117', fg = '#e8c98f', border = '#a9844c', align = 'center' }) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(2, Math.round(height * 0.025));
    ctx.strokeRect(8, 8, width - 16, height - 16);

    ctx.fillStyle = fg;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    lines.forEach((line) => {
      ctx.font = line.font;
      ctx.fillStyle = line.color || fg;
      const x = align === 'center' ? width * 0.5 : 34;
      ctx.fillText(line.text, x, line.y * height);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // ==========================================================================
  // 0. Cosmic Environment (#091521 Deep Ink Sky, Milky Way & Shadowed Saturnian Planet)
  // ==========================================================================

  _buildCosmosEnvironment() {
    this.skyMesh = createFirmament(this.matLib.textures.cosmos_panorama);
    this.cosmosGroup.add(this.skyMesh);

    // 3. Telescopic Ringed Gas Giant with Champagne-Ochre Cloud Bands, Limb Darkening & Planet-on-Ring Shadow!
    const planetPivot = new THREE.Group();
    planetPivot.position.set(-42, 75, -245);
    planetPivot.scale.setScalar(.64);
    planetPivot.rotation.set(0.34, 0.22, -0.36);

    const sunDirWorld = new THREE.Vector3(0.82, 0.36, 0.44).normalize();
    const planetMat = new THREE.ShaderMaterial({
      transparent: false,
      fog: false,
      uniforms: {
        uSunDir: { value: sunDirWorld }
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec2 vUv;
        void main() {
          float ndl = dot(vNormalW, uSunDir);
          float lit = smoothstep(-0.10, 0.62, ndl);
          float ndv = max(dot(vNormalW, vViewDir), 0.0);
          float limbDark = pow(ndv, 0.42);

          float b1 = sin(vUv.y * 36.0 + 0.4 * sin(vUv.y * 11.0));
          float b2 = cos(vUv.y * 74.0);
          vec3 eqCream = vec3(0.38, 0.33, 0.25);
          vec3 beltOchre = vec3(0.26, 0.21, 0.16);
          vec3 polarSlate = vec3(0.18, 0.20, 0.23);
          vec3 albedo = mix(beltOchre, eqCream, 0.5 + 0.42 * b1 + 0.08 * b2);
          albedo = mix(albedo, polarSlate, smoothstep(0.32, 0.50, abs(vUv.y - 0.5)));

          float atmoRim = pow(1.0 - ndv, 3.2) * smoothstep(-0.08, 0.45, ndl);
          vec3 skyInk = vec3(.002,.004,.009);
          vec3 col = mix(skyInk, albedo * limbDark, lit) + vec3(0.32, 0.48, 0.68) * atmoRim * 0.32;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const planetRadius = 17.5;
    const planetBody = new THREE.Mesh(new THREE.SphereGeometry(planetRadius, 48, 36), planetMat);
    planetBody.userData.ignoreWhitebox = true;
    planetPivot.add(planetBody);

    // Analytic Ring Shader with Cassini Division & Real Planet Shadow Occlusion!
    const ringGeo = new THREE.RingGeometry(23.0, 41.5, 84);
    const ringMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: sunDirWorld },
        uPlanetCenter: { value: planetPivot.position },
        uPlanetRadius: { value: planetRadius * planetPivot.scale.x }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uPlanetCenter;
        uniform float uPlanetRadius;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        void main() {
          float r = length(vLocalPos.xy);
          float t = clamp((r - 23.0) / (41.5 - 23.0), 0.0, 1.0);
          // Cassini division & fine ring ringlets
          float cassini = 1.0 - 0.88 * exp(-pow(abs(t - 0.61) / 0.032, 2.0));
          float innerC = smoothstep(0.0, 0.18, t);
          float outerF = 1.0 - smoothstep(.86,1.,t);
          float ringlets = 0.72 + 0.28 * sin(t * 68.0) * cos(t * 29.0);
          float density = innerC * outerF * cassini * ringlets;

          // Analytic ray-sphere shadow cast by the planet onto the ring!
          vec3 rel = vWorldPos - uPlanetCenter;
          float proj = dot(rel, uSunDir);
          float perpSq = dot(rel, rel) - proj * proj;
          float inShadow = (proj < 0.0) ? smoothstep(uPlanetRadius * uPlanetRadius * 0.90, uPlanetRadius * uPlanetRadius * 1.06, perpSq) : 1.0;

          vec3 ringCol = mix(vec3(0.03, 0.06, 0.09), vec3(0.46, 0.41, 0.33), 0.15 + 0.85 * inShadow);
          gl_FragColor = vec4(ringCol, density * (0.10 + 0.34 * inShadow));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const planetRings = new THREE.Mesh(ringGeo, ringMat);
    planetRings.rotation.x = Math.PI * 0.5;
    planetRings.userData.ignoreWhitebox = true;
    planetPivot.add(planetRings);

    this.cosmosGroup.add(planetPivot);
    this.distantPlanet = planetPivot;
  }

  // ==========================================================================
  // A. 永恒之门 — The Threshold (Star-Bridge & Recalibrated Hexastyle Portico)
  // ==========================================================================

  _buildThresholdExterior() {
    const grp = new THREE.Group();
    grp.name = 'ZoneA_TheThreshold';

    // 1. Star-Bridge Deck (z: +26.1 -> +48.0m, width 8.4m, deck top at y = -0.90m)
    const bridgeLen = 21.9;
    const bridgeCenterZ = 26.1 + bridgeLen * 0.5;
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.55, bridgeLen), this.mats.limestone);
    bridgeDeck.position.set(0, -0.90 - 0.275, bridgeCenterZ);
    bridgeDeck.receiveShadow = true;
    grp.add(bridgeDeck);
    this.walkableFloors.push(bridgeDeck);

    // Non-overlapping Ceremonial Walkway Carpet Inlay (`y = -0.892m` & `-0.888m` with polygonOffset)
    const walkwayBorder = new THREE.Mesh(new THREE.PlaneGeometry(4.6, bridgeLen - 0.4), this.mats.darkMarble);
    walkwayBorder.rotation.x = -Math.PI * 0.5;
    walkwayBorder.position.set(0, -0.892, bridgeCenterZ);
    walkwayBorder.receiveShadow = true;
    grp.add(walkwayBorder);

    const walkwayInner = new THREE.Mesh(new THREE.PlaneGeometry(4.06, bridgeLen - 0.8), this.mats.carraraFloor);
    walkwayInner.rotation.x = -Math.PI * 0.5;
    walkwayInner.position.set(0, -0.886, bridgeCenterZ);
    walkwayInner.receiveShadow = true;
    grp.add(walkwayInner);

    for (const pz of [28.5, 34.0, 39.5, 45.0]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.6, 1.45), this.mats.limestone);
      pier.position.set(0, -3.25, pz);
      grp.add(pier);
    }
    const bridgeSoffit = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.1, bridgeLen - 0.4), this.mats.limestoneFine);
    bridgeSoffit.position.set(0, -2.0, bridgeCenterZ);
    grp.add(bridgeSoffit);

    // Bridge Balustrades, Astronomical Relief Piers & 8 Instanced Bronze Torchères
    const pierZs = [27.0, 33.4, 39.8, 46.2];
    for (const side of [-1, 1]) {
      const bx = side * 4.02;
      for (let i = 0; i < pierZs.length - 1; i++) {
        this._addStraightBalustrade(grp, bx, pierZs[i] + 0.48, bx, pierZs[i + 1] - 0.48, -0.90, this.mats.limestoneFine);
      }
      pierZs.forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.16, 0.76), this.mats.limestoneFine);
        post.position.set(bx, -0.90 + 0.58, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        grp.add(post);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.86), this.mats.carrara);
        cap.position.set(bx, -0.90 + 1.18, pz);
        grp.add(cap);

        const relief = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 16), this.mats.gildedBronze);
        relief.rotation.z = Math.PI * 0.5;
        relief.position.set(bx - side * 0.39, -0.90 + 0.62, pz);
        grp.add(relief);

        this._torchereTransforms.push({ x: bx, y: -0.90 + 1.24, z: pz, scale: 0.88 });
        // Warm 2700K pool decal on stone bridge deck around each torchère
        this._warmDecalTransforms.push({
          x: bx - side * 1.15,
          y: -0.882,
          z: pz,
          rx: -Math.PI * 0.5,
          ry: 0,
          rz: 0,
          sx: 4.8,
          sy: 4.8
        });
      });
    }
    // Virtual dynamic bridge lights centered along bridge axis
    for (const bz of [29.5, 39.5]) {
      this.virtualPointAnchors.push({
        pos: new THREE.Vector3(0, 2.6, bz),
        color: 0xffcf88,
        intensity: 5.2,
        currentIntensity: 5.2,
        distance: 18.0
      });
    }

    this._addStraightBalustrade(grp, -3.6, 47.82, 3.6, 47.82, -0.90, this.mats.limestoneFine);

    // 2. Monumental 5-Step Portico Stairway (Merged into 1 walkable mesh!)
    const stepGeos = [];
    const nSteps = 5;
    for (let s = 0; s < nSteps; s++) {
      const stepTop = -0.90 + ((s + 1) / nSteps) * 0.90;
      const zFront = 26.1 - s * (2.1 / nSteps);
      const depth = zFront - 23.9;
      const g = new THREE.BoxGeometry(14.4, 0.22, depth);
      g.translate(0, stepTop - 0.11, 23.9 + depth * 0.5);
      stepGeos.push(g);
    }
    const stepsMerged = new THREE.Mesh(mergeGeometriesSafe(stepGeos), this.mats.carrara);
    stepGeos.forEach((g) => g.dispose());
    stepsMerged.receiveShadow = true;
    stepsMerged.castShadow = true;
    grp.add(stepsMerged);
    this.walkableFloors.push(stepsMerged);

    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 2.5), this.mats.limestoneFine);
      cheek.position.set(side * 7.65, -0.25, 25.05);
      cheek.castShadow = true;
      grp.add(cheek);
    }

    // 3. Podium Substructure & Stylobate Deck
    const podiumSub = new THREE.Mesh(new THREE.BoxGeometry(39.2, 4.5, 9.0), this.mats.limestone);
    podiumSub.position.set(0, -2.26, 20.5);
    grp.add(podiumSub);

    const porticoDeck = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.32, 6.2), this.mats.carraraFloor);
    porticoDeck.position.set(0, -0.16, 21.1);
    porticoDeck.receiveShadow = true;
    grp.add(porticoDeck);
    this.walkableFloors.push(porticoDeck);

    // 4. Recalibrated Vitruvian Hexastyle Corinthian Portico (`H_col = 8.20m` — entire Pediment & Crest visible from Star-Bridge!)
    const H_PORTICO_COL = 8.20;
    const porticoColXs = [-8.75, -5.25, -1.75, 1.75, 5.25, 8.75];
    for (const cx of porticoColXs) {
      this._columnTransforms.portico.push({
        x: cx, y: 0, z: 23.2, rotY: 0,
        sy: H_PORTICO_COL / 8.0,
        sxz: 1.04
      });
    }

    // Stepped 3-Fascia Classical Architrave (`y: 8.20 -> 8.78m`, width `19.08m`)
    const archLow = new THREE.Mesh(new THREE.BoxGeometry(18.92, 0.24, 5.56), this.mats.carrara);
    archLow.position.set(0, 8.32, 20.85);
    archLow.castShadow = true;
    grp.add(archLow);

    const archHigh = new THREE.Mesh(new THREE.BoxGeometry(19.08, 0.26, 5.68), this.mats.limestoneFine);
    archHigh.position.set(0, 8.57, 20.85);
    archHigh.castShadow = true;
    grp.add(archHigh);

    const archTaenia = new THREE.Mesh(new THREE.BoxGeometry(19.24, 0.08, 5.78), this.mats.carrara);
    archTaenia.position.set(0, 8.74, 20.85);
    grp.add(archTaenia);

    // Sculpted Limestone Frieze (`y: 8.78 -> 9.46m`) + Inscribed Gilded Plaque
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(18.96, 0.68, 5.52), this.mats.limestone);
    frieze.position.set(0, 9.12, 20.85);
    grp.add(frieze);

    const friezeTex = this._makeInscriptionTexture({
      width: 2048,
      height: 180,
      bg: '#dfd7c7',
      fg: '#8a6835',
      border: '#b99762',
      lines: [
        { text: 'A S T R A   ·   M U S E U M   O F   E T E R N I T Y', font: '600 66px Georgia, serif', y: 0.52 }
      ]
    });
    const friezeBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(16.4, 0.58),
      new THREE.MeshStandardMaterial({ map: friezeTex, roughness: 0.48, metalness: 0.25 })
    );
    friezeBoard.position.set(0, 9.12, 23.63);
    friezeBoard.userData.noBatch = true;
    grp.add(friezeBoard);

    // Dentil Course + Geison Cornice (`y: 9.46 -> 9.94m`)
    const dentilCount = 42;
    for (let i = 0; i < dentilCount; i++) {
      const dent = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.24), this.mats.carrara);
      dent.position.set(-9.3 + (i / (dentilCount - 1)) * 18.6, 9.53, 23.68);
      grp.add(dent);
    }

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.34, 6.25), this.mats.carrara);
    cornice.position.set(0, 9.77, 20.92);
    cornice.castShadow = true;
    grp.add(cornice);

    // True 3D Coffered Portico Ceiling Soffit (`y = 8.22m` — zero capital clipping, rich architectural relief!)
    const porticoCeiling = new THREE.Mesh(new THREE.BoxGeometry(18.76, 0.18, 5.36), this.mats.limestoneFine);
    porticoCeiling.position.set(0, 8.31, 20.72);
    porticoCeiling.receiveShadow = true;
    grp.add(porticoCeiling);

    for (const bx of porticoColXs) {
      const tBeam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 5.32), this.mats.carrara);
      tBeam.position.set(bx, 8.21, 20.72);
      grp.add(tBeam);
    }
    for (const bz of [18.28, 20.72, 23.16]) {
      const lBeam = new THREE.Mesh(new THREE.BoxGeometry(18.76, 0.16, 0.44), this.mats.carrara);
      lBeam.position.set(0, 8.21, bz);
      grp.add(lBeam);
    }
    for (let bi = 0; bi < porticoColXs.length - 1; bi++) {
      const midX = (porticoColXs[bi] + porticoColXs[bi + 1]) * 0.5;
      for (const midZ of [19.50, 21.94]) {
        const cof = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.08, 1.72), this.mats.carrara);
        cof.position.set(midX, 8.24, midZ);
        grp.add(cof);
        const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 12), this.mats.gildedBronze);
        ros.position.set(midX, 8.20, midZ);
        grp.add(ros);
      }
    }

    // 5. Classical Triangular Pediment (`y: 9.94 -> 12.86m`, 16.2-deg temple pitch) + Gilded Armillary Crest
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-10.15, 0);
    pedShape.lineTo(10.15, 0);
    pedShape.lineTo(0, 2.92);
    pedShape.closePath();
    const pedOuter = new THREE.Mesh(
      new THREE.ExtrudeGeometry(pedShape, { depth: 1.32, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }),
      this.mats.carrara
    );
    pedOuter.position.set(0, 9.94, 22.62);
    pedOuter.castShadow = true;
    grp.add(pedOuter);

    const tympShape = new THREE.Shape();
    tympShape.moveTo(-8.45, 0.24);
    tympShape.lineTo(8.45, 0.24);
    tympShape.lineTo(0, 2.46);
    tympShape.closePath();
    const tymp = new THREE.Mesh(new THREE.ExtrudeGeometry(tympShape, { depth: 0.32, bevelEnabled: false }), this.mats.limestone);
    tymp.position.set(0, 9.94, 23.74);
    grp.add(tymp);

    const crest = new THREE.Group();
    crest.position.set(0, 11.12, 24.12);
    crest.add(new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 12, 32), this.mats.gildedBronze));
    const cr1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 10, 28), this.mats.gildedBronze);
    cr1.rotation.z = 0.55;
    cr1.scale.set(1, 0.42, 1);
    crest.add(cr1);
    const cr2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 10, 28), this.mats.gildedBronze);
    cr2.rotation.z = -0.55;
    cr2.scale.set(1, 0.42, 1);
    crest.add(cr2);
    crest.add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), this.mats.gildedBronze));
    grp.add(crest);

    // 6. Flanking Symmetrical Neoclassical Facade Wings aligned cleanly to Portico Cornice (`y = 9.94m`)
    for (const side of [-1, 1]) {
      const wx = side * 14.35;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(9.7, 9.60, 3.2), this.mats.limestone);
      wing.position.set(wx, 4.80, 18.8);
      wing.castShadow = true;
      wing.receiveShadow = true;
      grp.add(wing);

      const wingBase = new THREE.Mesh(new THREE.BoxGeometry(9.86, 0.36, 3.36), this.mats.carrara);
      wingBase.position.set(wx, 0.18, 18.8);
      grp.add(wingBase);

      const wingCornice = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.34, 3.6), this.mats.carrara);
      wingCornice.position.set(wx, 9.77, 18.85);
      grp.add(wingCornice);

      for (const off of [-3.3, 0.0, 3.3]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.76, 8.20, 0.32), this.mats.carrara);
        pil.position.set(wx + off, 4.28, 20.44);
        grp.add(pil);
        const pilCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.42), this.mats.carrara);
        pilCap.position.set(wx + off, 8.52, 20.46);
        grp.add(pilCap);
      }

      this._addStraightBalustrade(grp, wx - 4.3, 20.32, wx + 4.3, 20.32, 9.94, this.mats.carrara);
    }

    // 7. South Facade Inner Wall & Monumental Coffered Bronze Portal (`z = 18.0m`, clear doorway `4.4m x 6.85m`)
    for (const side of [-1, 1]) {
      const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(8.1, 9.60, 1.1), this.mats.limestone);
      wallSeg.position.set(side * 6.25, 4.80, 18.15);
      wallSeg.castShadow = true;
      wallSeg.receiveShadow = true;
      grp.add(wallSeg);

      this._registerWallSconce(side * 3.35, 3.25, 18.72, 0, { addWallHalo: true, addVirtualLight: false });
    }
    this.virtualPointAnchors.push({
      pos: new THREE.Vector3(0, 5.1, 19.2),
      color: 0xffd59a,
      intensity: 4.2,
      currentIntensity: 4.2,
      distance: 18.0
    });

    const lintelWall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.75, 1.1), this.mats.limestone);
    lintelWall.position.set(0, 8.225, 18.15);
    lintelWall.castShadow = true;
    grp.add(lintelWall);

    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 7.15, 1.36), this.mats.carrara);
      jamb.position.set(side * 2.42, 3.575, 18.15);
      grp.add(jamb);
    }
    const doorHood = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.46, 1.65), this.mats.carrara);
    doorHood.position.set(0, 7.34, 18.22);
    grp.add(doorHood);

    // Twin Heavy Coffered Bronze Doors — FIXED: `-side * 1.24` swings INWARD into vestibule!
    for (const side of [-1, 1]) {
      const leafPivot = new THREE.Group();
      leafPivot.position.set(side * 2.16, 0, 17.85);
      leafPivot.rotation.y = -side * 1.24;

      const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.12, 6.80, 0.14), this.mats.darkBronze);
      leaf.position.set(-side * 1.06, 3.40, 0);
      leaf.castShadow = true;
      leafPivot.add(leaf);

      for (let row = 0; row < 4; row++) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.20, 0.18), this.mats.agedBrass);
        frame.position.set(-side * 1.06, 1.04 + row * 1.54, 0);
        leafPivot.add(frame);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.92, 0.20), this.mats.darkBronze);
        inner.position.set(-side * 1.06, 1.04 + row * 1.54, 0);
        leafPivot.add(inner);
      }
      grp.add(leafPivot);
    }

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  // ==========================================================================
  // B. 星穹大厅 — The Celestial Atrium (36m Rotunda, Open Coffered Pantheon Drum,
  //    32-Rib Bronze-and-Glass Meridian Dome & Eternal Armillary Sphere)
  // ==========================================================================

  _buildCelestialAtrium() {
    const grp = new THREE.Group();
    grp.name = 'ZoneB_CelestialAtrium';

    // 1. Main Rotunda Carrara Floor (`R = 18.25m`, `y = 0.00m`)
    const mainFloor = new THREE.Mesh(new THREE.CircleGeometry(18.25, 64), this.mats.carraraFloor);
    mainFloor.rotation.x = -Math.PI * 0.5;
    mainFloor.receiveShadow = true;
    grp.add(mainFloor);
    this.walkableFloors.push(mainFloor);

    // Central Opus Sectile Marble & Inlaid Brass Zodiac Star-Chart Medallion (`Ø 11.4m`)
    const medallion = new THREE.Mesh(new THREE.CircleGeometry(5.7, 64), this.mats.starMedallion);
    medallion.rotation.x = -Math.PI * 0.5;
    medallion.position.y = 0.010;
    medallion.receiveShadow = true;
    medallion.userData.noBatch = true;
    grp.add(medallion);

    const medRing = new THREE.Mesh(new THREE.RingGeometry(5.64, 5.79, 72), this.mats.gildedBronze);
    medRing.rotation.x = -Math.PI * 0.5;
    medRing.position.y = 0.015;
    grp.add(medRing);

    const colRingInlay = new THREE.Mesh(new THREE.RingGeometry(13.75, 14.65, 64), this.mats.darkMarble);
    colRingInlay.rotation.x = -Math.PI * 0.5;
    colRingInlay.position.y = 0.008;
    colRingInlay.receiveShadow = true;
    grp.add(colRingInlay);

    // Analytic Rotating Golden Armillary Caustic & Ring-Shadow Filigree Decal on the Star Medallion!
    const causCanvas = document.createElement('canvas');
    causCanvas.width = 512;
    causCanvas.height = 512;
    const cctx = causCanvas.getContext('2d');
    const cg = cctx.createRadialGradient(256, 256, 30, 256, 256, 250);
    cg.addColorStop(0.0, 'rgba(255, 224, 155, 0.24)');
    cg.addColorStop(0.45, 'rgba(255, 212, 138, 0.11)');
    cg.addColorStop(1.0, 'rgba(255, 200, 120, 0.0)');
    cctx.fillStyle = cg;
    cctx.fillRect(0, 0, 512, 512);
    cctx.strokeStyle = 'rgba(18, 12, 6, 0.34)';
    for (const [rx, ry, rot, lw] of [[195, 195, 0, 6], [176, 84, 0.41, 8], [154, 118, -0.52, 5], [122, 66, 0.9, 4]]) {
      cctx.save();
      cctx.translate(256, 256);
      cctx.rotate(rot);
      cctx.lineWidth = lw;
      cctx.beginPath();
      cctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      cctx.stroke();
      cctx.restore();
    }
    const causTex = new THREE.CanvasTexture(causCanvas);
    causTex.colorSpace = THREE.SRGBColorSpace;
    const armillaryShadowDecal = new THREE.Mesh(
      new THREE.CircleGeometry(5.55, 48),
      new THREE.MeshBasicMaterial({
        map: causTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    armillaryShadowDecal.rotation.x = -Math.PI * 0.5;
    armillaryShadowDecal.position.y = 0.017;
    armillaryShadowDecal.userData.noBatch = true;
    armillaryShadowDecal.userData.ignoreWhitebox = true;
    armillaryShadowDecal.userData.hideInWhitebox = true;
    grp.add(armillaryShadowDecal);
    this.armillaryShadowDecal = armillaryShadowDecal;

    // 2. Centerpiece Sculpture: 「永恒天球仪」The Eternal Armillary Sphere (`eternal_armillary_sphere.glb`)
    const armillary = this.glbPrototypes.armillary.clone(true);
    armillary.position.set(0, 0, 0);
    armillary.traverse((node) => {
      if (node.name === 'EquatorialColureCage') this.armillaryAnim.equatorial = node;
      if (node.name === 'EclipticZodiacBand') this.armillaryAnim.ecliptic = node;
      if (node.name === 'InnerPlanetaryRings') this.armillaryAnim.planetary = node;
      if (node.name === 'CelestialCore') this.armillaryAnim.core = node;

      if (node.isMesh) {
        node.userData.noBatch = true;
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.parent?.name === 'Plinth' || node.name.includes('Plinth')) {
          node.material = this.mats.darkMarble;
        } else if (node.parent?.name === 'CelestialCore' || node.name.includes('CelestialCore')) {
          node.material = this.mats.starCoreGlow;
          node.userData.ignoreWhitebox = true;
        } else if (node.parent?.name === 'EclipticZodiacBand' || node.parent?.name === 'EquatorialColureCage') {
          node.material = this.mats.gildedBronze;
        } else {
          node.material = this.mats.agedBrass;
        }
      }
    });
    grp.add(armillary);

    // Virtual light anchor for Armillary Celestial Core (warm reflected light on the outer cage)
    this.virtualPointAnchors.push({
      pos: new THREE.Vector3(0, 5.05, 0),
      color: 0xffd796,
      intensity: 25,
      currentIntensity: 25,
      distance: 22.0
    });

    // Interactive Armillary Ephemeris Proxy (clicking the central sculpture opens the Epoch Dial)
    const armHit = new THREE.Mesh(
      new THREE.SphereGeometry(2.95, 16, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    armHit.position.set(0, 4.45, 0);
    armHit.userData.ignoreWhitebox = true;
    armHit.userData.hideInWhitebox = true;
    armHit.userData.interactable = {
      type: 'ephemeris',
      title: '永恒天球仪 · 星历共鸣',
      group: armillary,
      worldPos: new THREE.Vector3(0, 4.45, 0)
    };
    this.interactables.push(armHit);
    grp.add(armHit);

    // Ephemeris target precession angles (smoothly interpolated in update())
    this.ephemerisTarget = null;

    // 3. 16-Column Double-Story Circular Corinthian Colonnade (`R = 14.2m` -> Instanced!)
    for (let k = 0; k < 16; k++) {
      const ang = ((k + 0.5) * Math.PI) / 8;
      const cx = Math.sin(ang) * 14.2;
      const cz = Math.cos(ang) * 14.2;

      this._columnTransforms.atrium.push({ x: cx, y: 0, z: cz, rotY: ang, sy: 1.0, sxz: 1.0 });
      this._columnTransforms.atrium.push({ x: cx, y: MEZZANINE_Y, z: cz, rotY: ang, sy: 6.80 / 8.0, sxz: 0.86 });
    }

    // 4. Outer Circular Rotunda Masonry Wall (`R = 17.95m`) with Proportional Ashlar Tiling
    const wallR = 17.95;
    for (let q = 0; q < 4; q++) {
      const baseA = q * (Math.PI * 0.5);
      const startTheta = baseA + 0.175;
      const arcLen = Math.PI * 0.5 - 0.35;

      const wallMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(wallR, wallR, 16.8, 20, 1, true, startTheta, arcLen),
        this.mats.limestoneRotunda
      );
      wallMesh.position.y = 8.4;
      wallMesh.receiveShadow = true;
      wallMesh.castShadow = true;
      grp.add(wallMesh);

      const extShell = new THREE.Mesh(
        new THREE.CylinderGeometry(wallR + 0.85, wallR + 0.85, 16.8, 20, 1, true, startTheta - 0.04, arcLen + 0.08),
        this.mats.limestone
      );
      extShell.position.y = 8.4;
      grp.add(extShell);

      for (let sub = 0; sub < 3; sub++) {
        const pAng = startTheta + ((sub + 0.5) / 3) * arcLen;
        const px = Math.sin(pAng) * (wallR - 0.18);
        const pz = Math.cos(pAng) * (wallR - 0.18);

        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.86, 16.2, 0.38), this.mats.carrara);
        pil.position.set(px, 8.1, pz);
        pil.rotation.y = pAng;
        grp.add(pil);

        const sx = Math.sin(pAng) * (wallR - 0.40);
        const sz = Math.cos(pAng) * (wallR - 0.40);
        this._registerWallSconce(sx, 3.35, sz, pAng + Math.PI, {
          addWallHalo: true,
          addVirtualLight: sub === 1,
          lightIntensity: 2.3,
          lightDist: 14.0
        });
        this._registerWallSconce(sx, MEZZANINE_Y + 2.85, sz, pAng + Math.PI, {
          addWallHalo: true,
          addVirtualLight: false
        });
      }
    }

    // 4 Cardinal Triumphal Arch Portals
    const cardinalConfigs = [
      { ang: Math.PI, zOff: -17.7, xOff: 0, rotY: 0, w: 5.0, h: 7.9, title: 'GALLERY OF MEMORIES · 记忆长廊' },
      { ang: Math.PI * 0.5, zOff: 0, xOff: 17.7, rotY: -Math.PI * 0.5, w: 4.2, h: 7.2, title: 'ARCHIVE OF TIME · 时间档案馆' },
      { ang: -Math.PI * 0.5, zOff: 0, xOff: -17.7, rotY: Math.PI * 0.5, w: 4.2, h: 7.2, title: 'CELESTIAL CINEMA · 星海剧场' },
      { ang: 0, zOff: 17.7, xOff: 0, rotY: Math.PI, w: 4.5, h: 7.0, title: 'THE THRESHOLD · 永恒之门' }
    ];

    for (const cfg of cardinalConfigs) {
      const arch = this._buildClassicalArchPortal({
        width: cfg.w,
        clearHeight: cfg.h,
        totalWidth: 6.4,
        totalHeight: 8.8,
        depth: 1.35
      });
      arch.position.set(cfg.xOff, 0, cfg.zOff);
      arch.rotation.y = cfg.rotY;
      grp.add(arch);

      const upperSpan = new THREE.Mesh(new THREE.BoxGeometry(6.5, 8.0, 1.15), this.mats.limestone);
      upperSpan.position.set(cfg.xOff, 12.8, cfg.zOff);
      upperSpan.rotation.y = cfg.rotY;
      grp.add(upperSpan);

      const tabTex = this._makeInscriptionTexture({
        width: 1024,
        height: 120,
        bg: '#231b14',
        fg: '#edd09d',
        border: '#a9844c',
        lines: [{ text: cfg.title, font: '500 36px Georgia, "Songti SC", serif', y: 0.53 }]
      });
      const tablet = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 0.44),
        new THREE.MeshStandardMaterial({ map: tabTex, roughness: 0.42, metalness: 0.45 })
      );
      const inward = 0.72;
      tablet.position.set(
        cfg.xOff - Math.sin(cfg.ang) * inward,
        8.36,
        cfg.zOff - Math.cos(cfg.ang) * inward
      );
      tablet.rotation.y = cfg.rotY;
      tablet.userData.noBatch = true;
      grp.add(tablet);
    }

    // 5. Ground Entablature Ring & Walkable Second-Floor Mezzanine Gallery (`y = 7.995 -> 8.80m`)
    // Exact abutment (`13.55..14.76m` inner ring + `14.76..18.00m` outer sectors -> ZERO coplanar z-fighting!)
    const innerEntabShape = new THREE.Shape();
    innerEntabShape.absarc(0, 0, 14.76, 0, Math.PI * 2, false);
    const holeInner = new THREE.Path();
    holeInner.absarc(0, 0, 13.55, 0, Math.PI * 2, true);
    innerEntabShape.holes.push(holeInner);
    const innerEntabGeo = new THREE.ExtrudeGeometry(innerEntabShape, { depth: 0.805, bevelEnabled: false, curveSegments: 64 });
    innerEntabGeo.rotateX(Math.PI * 0.5);
    const innerEntab = new THREE.Mesh(innerEntabGeo, this.mats.carrara);
    innerEntab.position.y = MEZZANINE_Y;
    innerEntab.castShadow = true;
    innerEntab.receiveShadow = true;
    grp.add(innerEntab);
    this.walkableFloors.push(innerEntab);

    const mezzTaenia = new THREE.Mesh(new THREE.TorusGeometry(13.54, 0.055, 10, 72), this.mats.carrara);
    mezzTaenia.rotation.x = Math.PI * 0.5;
    mezzTaenia.position.y = 8.32;
    grp.add(mezzTaenia);

    const mezzCorniceLip = new THREE.Mesh(new THREE.TorusGeometry(13.48, 0.095, 12, 72), this.mats.carrara);
    mezzCorniceLip.rotation.x = Math.PI * 0.5;
    mezzCorniceLip.position.y = 8.74;
    grp.add(mezzCorniceLip);

    const addAnnularSector = (a0, a1) => {
      const s0 = Math.PI * 0.5 - a1;
      const s1 = Math.PI * 0.5 - a0;
      const sec = new THREE.Shape();
      sec.absarc(0, 0, 18.0, s0, s1, false);
      sec.absarc(0, 0, 14.76, s1, s0, true);
      sec.closePath();
      const geo = new THREE.ExtrudeGeometry(sec, { depth: 0.65, bevelEnabled: false, curveSegments: 48 });
      geo.rotateX(Math.PI * 0.5);
      const mesh = new THREE.Mesh(geo, this.mats.carraraFloor);
      mesh.position.y = MEZZANINE_Y;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      grp.add(mesh);
      this.walkableFloors.push(mesh);
    };
    addAnnularSector(-STAIR_THETA_START, STAIR_THETA_START);
    addAnnularSector(STAIR_THETA_END - 0.02, Math.PI * 2 - STAIR_THETA_END + 0.02);

    // Mezzanine Inner Circular Balustrade
    const mezzRailBot = new THREE.Mesh(new THREE.RingGeometry(13.84, 14.12, 72), this.mats.limestoneFine);
    mezzRailBot.rotation.x = -Math.PI * 0.5;
    mezzRailBot.position.y = MEZZANINE_Y + 0.10;
    grp.add(mezzRailBot);

    const mezzHandrail = new THREE.Mesh(new THREE.TorusGeometry(13.98, 0.085, 10, 80), this.mats.agedBrass);
    mezzHandrail.rotation.x = Math.PI * 0.5;
    mezzHandrail.position.y = MEZZANINE_Y + 1.04;
    grp.add(mezzHandrail);

    const nMezzBal = 128;
    const mbDummy = new THREE.Object3D();
    for (let i = 0; i < nMezzBal; i++) {
      const a = (i / nMezzBal) * Math.PI * 2;
      const phase = ((a / (Math.PI / 8)) - 0.5 + 16) % 1;
      if (Math.min(phase, 1 - phase) >= 0.13) {
        mbDummy.position.set(Math.sin(a) * 13.98, MEZZANINE_Y + 0.08, Math.cos(a) * 13.98);
        mbDummy.rotation.set(0, 0, 0);
        mbDummy.scale.set(0.95, 1.02, 0.95);
        mbDummy.updateMatrix();
        this._balusterTransforms.push(mbDummy.matrix.clone());
      }
    }

    // 6. Symmetrical SE & SW Curved Imperial Marble Staircases
    this._buildCurvedImperialStaircases(grp);

    // 7. Solid Revolved Classical Upper Main Circular Entablature (`y = 15.595 -> 16.82m`, 100% Capital Bearing!)
    const upperEntabProfile = [
      new THREE.Vector2(14.86, 15.595),
      new THREE.Vector2(13.56, 15.595),
      new THREE.Vector2(13.56, 15.73),
      new THREE.Vector2(13.51, 15.74),
      new THREE.Vector2(13.51, 15.88),
      new THREE.Vector2(13.46, 15.89),
      new THREE.Vector2(13.46, 16.01),
      new THREE.Vector2(13.40, 16.04),
      new THREE.Vector2(13.56, 16.07),
      new THREE.Vector2(13.56, 16.48),
      new THREE.Vector2(13.44, 16.52),
      new THREE.Vector2(13.44, 16.61),
      new THREE.Vector2(13.28, 16.66),
      new THREE.Vector2(13.24, 16.80),
      new THREE.Vector2(14.34, 16.82),
      new THREE.Vector2(14.86, 16.82),
      new THREE.Vector2(14.86, 15.595)
    ];
    const upperEntab = new THREE.Mesh(new THREE.LatheGeometry(upperEntabProfile, 72), this.mats.carrara);
    upperEntab.castShadow = true;
    upperEntab.receiveShadow = true;
    grp.add(upperEntab);

    for (let k = 0; k < 16; k++) {
      const ang = ((k + 0.5) * Math.PI) / 8;
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.06, 14), this.mats.gildedBronze);
      med.position.set(Math.sin(ang) * 13.54, 16.27, Math.cos(ang) * 13.54);
      med.rotation.order = 'YXZ';
      med.rotation.set(-Math.PI * 0.5, ang, 0);
      grp.add(med);
    }

    // Coffered Mezzanine Ambulatory Ceiling Soffit + 16 Radial Marble Beams
    const upperSoffit = new THREE.Mesh(new THREE.RingGeometry(14.80, 18.08, 64), this.mats.limestoneFine);
    upperSoffit.rotation.x = Math.PI * 0.5;
    upperSoffit.position.y = 15.60;
    upperSoffit.receiveShadow = true;
    grp.add(upperSoffit);

    for (let k = 0; k < 16; k++) {
      const ang = ((k + 0.5) * Math.PI) / 8;
      const rBeamMid = (14.78 + 17.95) * 0.5;
      const rBeam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 3.22), this.mats.carrara);
      rBeam.position.set(Math.sin(ang) * rBeamMid, 15.52, Math.cos(ang) * rBeamMid);
      rBeam.rotation.y = ang;
      grp.add(rBeam);
    }
    const outerWallCornice = new THREE.Mesh(new THREE.TorusGeometry(17.88, 0.14, 10, 72), this.mats.carrara);
    outerWallCornice.rotation.x = Math.PI * 0.5;
    outerWallCornice.position.y = 15.52;
    grp.add(outerWallCornice);

    // 8. Pantheon Coffered Masonry Drum (`openEnded = true` + `'YXZ'` Orthogonal Radial Alignment!)
    const DRUM_Y_BOT = 16.80;
    const DRUM_Y_TOP = 20.30;
    const DRUM_H = DRUM_Y_TOP - DRUM_Y_BOT;
    const DRUM_R_BOT = 14.32;
    const DRUM_R_TOP = 13.14;
    const DRUM_R_MID = (DRUM_R_BOT + DRUM_R_TOP) * 0.5;
    const DRUM_Y_MID = (DRUM_Y_BOT + DRUM_Y_TOP) * 0.5;
    const DRUM_SLANT = Math.hypot(DRUM_H, DRUM_R_BOT - DRUM_R_TOP);
    const DRUM_ALPHA = Math.atan2(DRUM_R_BOT - DRUM_R_TOP, DRUM_H);

    const drumOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(DRUM_R_TOP, DRUM_R_BOT, DRUM_H + 0.06, 64, 1, true),
      this.mats.limestoneDrumBack
    );
    drumOuter.position.y = DRUM_Y_MID;
    drumOuter.receiveShadow = true;
    grp.add(drumOuter);

    const drumExterior = new THREE.Mesh(
      new THREE.CylinderGeometry(15.15, 15.75, 3.75, 64, 1, true),
      this.mats.limestone
    );
    drumExterior.position.y = DRUM_Y_MID;
    grp.add(drumExterior);

    const drumBandLow = new THREE.Mesh(
      new THREE.CylinderGeometry(14.02, 14.16, 0.42, 64, 1, true),
      this.mats.carraraBack
    );
    drumBandLow.position.y = DRUM_Y_BOT + 0.21;
    grp.add(drumBandLow);

    const drumBandHigh = new THREE.Mesh(
      new THREE.CylinderGeometry(12.98, 13.12, 0.42, 64, 1, true),
      this.mats.carraraBack
    );
    drumBandHigh.position.y = DRUM_Y_TOP - 0.21;
    grp.add(drumBandHigh);

    const nCoffers = 32;
    const cosA = Math.cos(DRUM_ALPHA);
    const sinA = Math.sin(DRUM_ALPHA);

    for (let i = 0; i < nCoffers; i++) {
      const a = (i / nCoffers) * Math.PI * 2;
      const rRib = DRUM_R_MID - 0.14;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, DRUM_SLANT, 0.44), this.mats.carrara);
      rib.position.set(Math.sin(a) * rRib, DRUM_Y_MID - 0.14 * Math.tan(DRUM_ALPHA), Math.cos(a) * rRib);
      rib.rotation.order = 'YXZ';
      rib.rotation.set(-DRUM_ALPHA, a, 0);
      grp.add(rib);

      const aMid = ((i + 0.5) / nCoffers) * Math.PI * 2;
      const addCofferPart = (geo, mat, inwardDist, pitchOffset = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(
          Math.sin(aMid) * DRUM_R_MID - Math.sin(aMid) * cosA * inwardDist,
          DRUM_Y_MID - sinA * inwardDist,
          Math.cos(aMid) * DRUM_R_MID - Math.cos(aMid) * cosA * inwardDist
        );
        m.rotation.order = 'YXZ';
        m.rotation.set(-DRUM_ALPHA + pitchOffset, aMid, 0);
        grp.add(m);
      };

      addCofferPart(new THREE.BoxGeometry(2.36, 2.74, 0.20), this.mats.carrara, 0.05, 0);
      addCofferPart(new THREE.BoxGeometry(1.78, 2.12, 0.14), this.mats.limestoneFine, 0.11, 0);
      addCofferPart(new THREE.CylinderGeometry(0.25, 0.28, 0.08, 14), this.mats.darkBronze, 0.17, -Math.PI * 0.5);
      addCofferPart(new THREE.CylinderGeometry(0.15, 0.19, 0.12, 14), this.mats.gildedBronze, 0.21, -Math.PI * 0.5);
    }

    const drumTopRing = new THREE.Mesh(new THREE.TorusGeometry(13.06, 0.28, 12, 72), this.mats.carrara);
    drumTopRing.rotation.x = Math.PI * 0.5;
    drumTopRing.position.y = DRUM_Y_TOP;
    grp.add(drumTopRing);

    // 9. Structural Ribbed Antique-Bronze & Crystal-Glass Celestial Dome (`y = 20.30 -> 29.23m`, Ø 8.22m Oculus!)
    const R_DOME = 13.80;
    const Y_DOME_C = 16.05;
    const PHI_TOP = 0.302;
    const PHI_BOT = 1.258;

    const glassPts = [];
    for (let j = 0; j <= 18; j++) {
      const phi = PHI_BOT - (j / 18) * (PHI_BOT - PHI_TOP);
      glassPts.push(new THREE.Vector2(R_DOME * Math.sin(phi), Y_DOME_C + R_DOME * Math.cos(phi)));
    }
    const domeGlassMesh = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 64), this.mats.domeGlass);
    domeGlassMesh.userData.noBatch = true;
    grp.add(domeGlassMesh);

    const nParallels = 1;
    for (let p = 0; p <= nParallels; p++) {
      const phi = PHI_BOT - (p / nParallels) * (PHI_BOT - PHI_TOP);
      const rr = R_DOME * Math.sin(phi);
      const yy = Y_DOME_C + R_DOME * Math.cos(phi);
      const isOculus = p === nParallels;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rr, isOculus ? 0.30 : 0.085, 10, 64),
        isOculus ? this.mats.gildedBronze : this.mats.darkBronze
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = yy;
      ring.castShadow = isOculus;
      grp.add(ring);
    }

    paintVault(grp, this.matLib.textures, this.mats, R_DOME, Y_DOME_C, this.interactables);
    addAstrolabe(grp, this.mats);
    if (this.quality !== 'eco') {
      const dust = new THREE.BufferGeometry();
      const coords = [];
      for (let i=0;i<540;i++) {
        const r=3.74*Math.sqrt((i*.754877666)%1);
        coords.push(r*Math.cos(i*2.4), (i*.56984029)%1, r*Math.sin(i*2.4));
      }
      dust.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      dust.boundingSphere=new THREE.Sphere(new THREE.Vector3(-3,14,3),19);
      this.shaftDust = new THREE.Points(dust,new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{clockSec:{value:0}},
        vertexShader:`
          uniform float clockSec;
          varying float glow;
          void main(){
            float phase=position.y*63.+clockSec*.32;
            float h=fract(position.y-clockSec*.0019);
            vec3 p=vec3(position.x,h*28.,position.z);
            p.xz+=vec2(.196,-.18)*(p.y-29.23)+.19*vec2(cos(phase),sin(phase));
            vec4 eye=modelViewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*eye;
            gl_PointSize=clamp(31./max(1.,-eye.z),1.1,4.);
            glow=(.28+.22*sin(phase))*smoothstep(.0,.09,h)*(1.-smoothstep(.9,1.,h))*smoothstep(.4,2.,-eye.z);
          }
        `,
        fragmentShader:`
          varying float glow;
          void main(){
            float f=1.-smoothstep(.04,.49,length(gl_PointCoord-.5));
            gl_FragColor=vec4(.67,.83,1.,glow*f);
          }
        `
      }));
      this.shaftDust.userData.hideInWhitebox=true;
      this.shaftDust.userData.ignoreWhitebox=true;
      grp.add(this.shaftDust);
    }

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  _buildCurvedImperialStaircases(parent) {
    const nSteps = 44;
    const rMid = (STAIR_R_INNER + STAIR_R_OUTER) * 0.5;
    const bDummy = new THREE.Object3D();

    for (const side of [-1, 1]) {
      const handrailPts = [];
      const stringerPts = [];

      for (let s = 0; s < nSteps; s++) {
        const t = (s + 0.5) / nSteps;
        const theta = side * (STAIR_THETA_START + t * (STAIR_THETA_END - STAIR_THETA_START));
        const yTop = ((s + 1) / nSteps) * MEZZANINE_Y;

        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(STAIR_R_OUTER - STAIR_R_INNER, 0.24, 0.42), this.mats.carrara);
        stepMesh.position.set(Math.sin(theta) * rMid, yTop - 0.12, Math.cos(theta) * rMid);
        stepMesh.rotation.y = theta + Math.PI * 0.5;
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        parent.add(stepMesh);

        const bx = Math.sin(theta) * (STAIR_R_INNER + 0.14);
        const bz = Math.cos(theta) * (STAIR_R_INNER + 0.14);
        bDummy.position.set(bx, yTop, bz);
        bDummy.rotation.set(0, 0, 0);
        bDummy.scale.set(0.88, 0.95, 0.88);
        bDummy.updateMatrix();
        this._balusterTransforms.push(bDummy.matrix.clone());

        handrailPts.push(new THREE.Vector3(bx, yTop + 0.96, bz));
        stringerPts.push(new THREE.Vector3(bx, yTop - 0.18, bz));
      }

      const railCurve = new THREE.CatmullRomCurve3(handrailPts);
      parent.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 32, 0.065, 8, false), this.mats.agedBrass));

      const stringerCurve = new THREE.CatmullRomCurve3(stringerPts);
      const stringerMesh = new THREE.Mesh(new THREE.TubeGeometry(stringerCurve, 28, 0.22, 8, false), this.mats.carrara);
      stringerMesh.castShadow = true;
      parent.add(stringerMesh);

      const nAng = side * (STAIR_THETA_START - 0.015);
      const newel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.46), this.mats.carrara);
      newel.position.set(Math.sin(nAng) * (STAIR_R_INNER + 0.14), 0.62, Math.cos(nAng) * (STAIR_R_INNER + 0.14));
      newel.rotation.y = nAng;
      parent.add(newel);
    }
  }

  // ==========================================================================
  // C. 记忆长廊 — Gallery of Memories (48m Louvre Grand Gallery, Skirting Plinths,
  //    Entablature Resaults, North/South Dressed End Walls & 12 3D Framed Works)
  // ==========================================================================

  async _buildGalleryOfMemories(mappedExhibits) {
    const grp = new THREE.Group();
    grp.name = 'ZoneC_GalleryOfMemories';

    const Z_START = -18.0;
    const Z_END = -66.0;
    const LEN = 48.0;
    const Z_MID = (Z_START + Z_END) * 0.5;
    const HALF_W = 6.60;

    // 1. Non-Overlapping Classical Floor: Warm Oiled Herringbone Walnut Parquet + Brass Rules + Carrara Borders + Dark Verde Perimeter Strip!
    const parquet = new THREE.Mesh(new THREE.PlaneGeometry(9.12, LEN + 0.4), this.mats.parquetFloor);
    parquet.rotation.x = -Math.PI * 0.5;
    parquet.position.set(0, 0.002, Z_MID);
    parquet.receiveShadow = true;
    grp.add(parquet);
    this.walkableFloors.push(parquet);

    for (const side of [-1, 1]) {
      const border = new THREE.Mesh(new THREE.PlaneGeometry(1.30, LEN + 0.4), this.mats.carraraBorder);
      border.rotation.x = -Math.PI * 0.5;
      border.position.set(side * 5.27, 0.002, Z_MID);
      border.receiveShadow = true;
      grp.add(border);
      this.walkableFloors.push(border);

      const darkPerim = new THREE.Mesh(new THREE.PlaneGeometry(0.54, LEN + 0.4), this.mats.darkMarble);
      darkPerim.rotation.x = -Math.PI * 0.5;
      darkPerim.position.set(side * 6.23, 0.003, Z_MID);
      darkPerim.receiveShadow = true;
      grp.add(darkPerim);
      this.walkableFloors.push(darkPerim);

      for (const bx of [4.59, 5.94]) {
        const brassLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, LEN + 0.3), this.mats.agedBrass);
        brassLine.position.set(side * bx, 0.004, Z_MID);
        grp.add(brassLine);
      }
    }

    // Virtual Warm 2850K Interior Gallery Pools across all 6 Bays (keeps parquet honeyed & luminous!)
    for (const bz of [-23.5, -31.0, -38.5, -46.0, -53.5, -61.0]) {
      this.virtualPointAnchors.push({
        pos: new THREE.Vector3(0, 4.8, bz),
        color: 0xffd79e,
        intensity: 4.8,
        currentIntensity: 4.8,
        distance: 16.5
      });
    }

    // 2. Longitudinal Side Walls with Stepped Dark-Marble Skirting Plinths, Walnut Boiserie, Burgundy Walls & Shadow Sealing!
    for (const side of [-1, 1]) {
      const skirtStone = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, LEN), this.mats.darkMarble);
      skirtStone.position.set(side * (HALF_W - 0.09), 0.09, Z_MID);
      skirtStone.castShadow = true;
      skirtStone.receiveShadow = true;
      grp.add(skirtStone);

      const skirtMolding = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, LEN), this.mats.walnut);
      skirtMolding.position.set(side * (HALF_W - 0.08), 0.21, Z_MID);
      grp.add(skirtMolding);

      const skirtBrass = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.018, LEN), this.mats.agedBrass);
      skirtBrass.position.set(side * (HALF_W - 0.08), 0.245, Z_MID);
      grp.add(skirtBrass);

      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, LEN), this.mats.walnut);
      dado.position.set(side * (HALF_W - 0.06), 0.80, Z_MID);
      dado.castShadow = true;
      dado.receiveShadow = true;
      grp.add(dado);

      const chairRail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, LEN), this.mats.walnut);
      chairRail.position.set(side * (HALF_W - 0.08), 1.37, Z_MID);
      grp.add(chairRail);

      const brassDadoTrim = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.024, LEN), this.mats.agedBrass);
      brassDadoTrim.position.set(side * (HALF_W - 0.08), 1.42, Z_MID);
      grp.add(brassDadoTrim);

      const burgWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.68, LEN), this.mats.burgundyWall);
      burgWall.position.set(side * (HALF_W + 0.05), 4.26, Z_MID);
      burgWall.castShadow = true;
      burgWall.receiveShadow = true;
      grp.add(burgWall);

      const picRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, LEN), this.mats.agedBrass);
      picRail.position.set(side * (HALF_W - 0.16), 6.55, Z_MID);
      grp.add(picRail);

      // A narrow gilded rail sets off the wine-red textile without making
      // the gallery's walls compete with the gold on the artwork frames.
      for (const height of [1.51, 6.72]) {
        const fillet = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, LEN), this.mats.gildedBronze);
        fillet.position.set(side * (HALF_W - 0.20), height, Z_MID);
        grp.add(fillet);
      }

      // 3-Part Classical Gallery Entablature
      const gArch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, LEN + 0.4), this.mats.carrara);
      gArch.position.set(side * (HALF_W - 0.10), 7.14, Z_MID);
      grp.add(gArch);

      const gFrieze = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, LEN + 0.4), this.mats.limestoneFine);
      gFrieze.position.set(side * (HALF_W - 0.09), 7.35, Z_MID);
      grp.add(gFrieze);

      const gCornice = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.20, LEN + 0.4), this.mats.carrara);
      gCornice.position.set(side * (HALF_W - 0.14), 7.56, Z_MID);
      gCornice.castShadow = true;
      grp.add(gCornice);

      const extWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 11.4, LEN + 0.4), this.mats.limestone);
      extWall.position.set(side * (HALF_W + 0.62), 5.5, Z_MID);
      extWall.castShadow = true;
      grp.add(extWall);
    }

    // 3. 7 Paired Corinthian Pilaster Piers, Entablature Resaults, Boiserie Brass Beads & Transverse Vault Arches
    const pierZs = [-19.75, -27.25, -34.75, -42.25, -49.75, -57.25, -64.75];
    const vaultR = 6.45;
    const vaultSpringY = 7.55;

    for (let pIdx = 0; pIdx < pierZs.length; pIdx++) {
      const pz = pierZs[pIdx];
      for (const side of [-1, 1]) {
        const px = side * (HALF_W - 0.20);
        const pedPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 1.56), this.mats.darkMarble);
        pedPlinth.position.set(px, 0.12, pz);
        grp.add(pedPlinth);

        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.20, 1.45), this.mats.walnut);
        ped.position.set(px, 0.84, pz);
        grp.add(ped);

        const pedCap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.08, 1.52), this.mats.agedBrass);
        pedCap.position.set(px, 1.44, pz);
        grp.add(pedCap);

        for (const dz of [-0.42, 0.42]) {
          const pilBase = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.22, 0.50), this.mats.carrara);
          pilBase.position.set(px, 1.59, pz + dz);
          grp.add(pilBase);

          const pilShaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.98, 0.42), this.mats.carrara);
          pilShaft.position.set(px, 4.19, pz + dz);
          pilShaft.castShadow = true;
          pilShaft.receiveShadow = true;
          grp.add(pilShaft);

          const pilNeck = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.48), this.mats.carrara);
          pilNeck.position.set(px, 6.72, pz + dz);
          grp.add(pilNeck);

          const pilCap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.54), this.mats.limestoneFine);
          pilCap.position.set(px, 6.87, pz + dz);
          grp.add(pilCap);

          const pilAbacus = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.08, 0.60), this.mats.carrara);
          pilAbacus.position.set(px, 7.02, pz + dz);
          grp.add(pilAbacus);
        }

        const resault = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 1.54), this.mats.carrara);
        resault.position.set(side * (HALF_W - 0.22), 7.35, pz);
        resault.castShadow = true;
        grp.add(resault);

        this._registerWallSconce(side * (HALF_W - 0.36), 2.85, pz, -side * Math.PI * 0.5, {
          addWallHalo: true,
          addVirtualLight: false
        });
      }

      const archShape = new THREE.Shape();
      archShape.absarc(0, 0, vaultR + 0.55, 0, Math.PI, false);
      archShape.absarc(0, 0, vaultR - 0.12, Math.PI, 0, true);
      archShape.closePath();
      const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 1.22, bevelEnabled: false, curveSegments: 28 });
      archGeo.translate(0, vaultSpringY, -0.61);
      const tArch = new THREE.Mesh(archGeo, this.mats.carrara);
      tArch.position.z = pz;
      tArch.scale.set(1.0, 0.66, 1.0);
      tArch.position.y = vaultSpringY * (1 - 0.66);
      tArch.castShadow = true;
      grp.add(tArch);

      // Reflective fillets follow the inner faces of the transverse arches.
      for (const side of [-1, 1]) {
        const points = [];
        for (let i = 0; i <= 36; i++) {
          const angle = 0.02 + (Math.PI - 0.04) * i / 36;
          const radius = vaultR - 0.16;
          points.push(new THREE.Vector3(
            Math.cos(angle) * radius,
            vaultSpringY + Math.sin(angle) * radius * 0.66,
            pz + side * 0.47
          ));
        }
        const bead = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 42, 0.026, 5, false),
          this.mats.gildedBronze
        );
        grp.add(bead);
      }

      if (pIdx < pierZs.length - 1) {
        const bayMidZ = (pierZs[pIdx] + pierZs[pIdx + 1]) * 0.5;
        for (const side of [-1, 1]) {
          for (const subZ of [-1.75, 0, 1.75]) {
            const brassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.80, 1.44), this.mats.agedBrass);
            brassFrame.position.set(side * (HALF_W - 0.21), 0.82, bayMidZ + subZ);
            grp.add(brassFrame);
            const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 1.36), this.mats.walnut);
            innerPanel.position.set(side * (HALF_W - 0.215), 0.82, bayMidZ + subZ);
            grp.add(innerPanel);
          }
        }
      }
    }

    // 4. Coffered Barrel Vault Haunches (`castShadow = true` so directional light only enters through skylights!)
    for (const [aStart, aLen] of [[0, 0.96], [Math.PI - 0.96, 0.96]]) {
      const haunchShape = new THREE.Shape();
      haunchShape.absarc(0, 0, vaultR + 0.35, aStart, aStart + aLen, false);
      haunchShape.absarc(0, 0, vaultR, aStart + aLen, aStart, true);
      haunchShape.closePath();
      const hGeo = new THREE.ExtrudeGeometry(haunchShape, { depth: LEN + 0.4, bevelEnabled: false, curveSegments: 18 });
      const haunch = new THREE.Mesh(hGeo, this.mats.limestoneFine);
      haunch.scale.set(1.0, 0.66, 1.0);
      haunch.position.set(0, vaultSpringY, Z_END - 0.2);
      haunch.castShadow = true;
      grp.add(haunch);
    }

    const cofferInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.14, 1.48), this.mats.carrara, 108);
    const cfDummy = new THREE.Object3D();
    let cfIdx = 0;
    for (let b = 0; b < 6; b++) {
      const bz = -23.5 - b * 7.5;
      for (const dz of [-1.85, 0, 1.85]) {
        for (const side of [-1, 1]) {
          for (let tier = 0; tier < 3; tier++) {
            const ang = side > 0 ? (0.20 + tier * 0.26) : (Math.PI - 0.20 - tier * 0.26);
            const vx = Math.cos(ang) * (vaultR - 0.02);
            const vy = vaultSpringY + Math.sin(ang) * (vaultR - 0.02) * 0.66;
            cfDummy.position.set(vx, vy, bz + dz);
            cfDummy.rotation.set(0, 0, ang - Math.PI * 0.5);
            cfDummy.updateMatrix();
            cofferInst.setMatrixAt(cfIdx++, cfDummy.matrix);
          }
        }
      }
    }
    grp.add(cofferInst);

    // Recessed painted panels pick up the night-blue of the skylight. Atlas
    // geometry uses the same tangent and spacing as the stone coffer blocks.
    const cofferCanvas = document.createElement('canvas');
    cofferCanvas.width = 256;
    cofferCanvas.height = 384;
    const paint = cofferCanvas.getContext('2d');
    const plaster = paint.createRadialGradient(116, 183, 18, 128, 192, 209);
    plaster.addColorStop(0, '#466073');
    plaster.addColorStop(1, '#182631');
    paint.fillStyle = plaster;
    paint.fillRect(0, 0, 256, 384);
    paint.lineWidth = 2.5;
    paint.strokeStyle = '#ad8e55';
    paint.strokeRect(9, 9, 238, 366);
    const floralMedallion = new Path2D();
    for (let index = 0; index <= 160; index++) {
      const turn = index / 160 * Math.PI * 2;
      const radius = 36 + 17 * Math.cos(turn * 8);
      floralMedallion.lineTo(128 + Math.sin(turn) * radius, 192 + Math.cos(turn) * radius);
    }
    floralMedallion.closePath();
    paint.fillStyle = '#80694a';
    paint.fill(floralMedallion);
    paint.strokeStyle = '#d6b775';
    paint.stroke(floralMedallion);
    paint.beginPath();
    paint.arc(128, 192, 9, 0, Math.PI * 2);
    paint.fillStyle = '#e6c996';
    paint.fill();
    const cofferMap = new THREE.CanvasTexture(cofferCanvas);
    cofferMap.colorSpace = THREE.SRGBColorSpace;
    cofferMap.anisotropy = this.matLib.maxAniso;
    const paintedStone = new THREE.MeshStandardMaterial({
      map: cofferMap,
      color: 0xe9dfcc,
      roughness: 0.91,
      emissive: 0xb0cfff,
      emissiveMap: cofferMap,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide
    });
    const cofferInserts = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.73, 1.24), paintedStone, cfIdx);
    const cofferMatrix = new THREE.Matrix4();
    const cofferFace = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    cofferFace.setPosition(0, -0.076, 0);
    for (let index = 0; index < cfIdx; index++) {
      cofferInst.getMatrixAt(index, cofferMatrix);
      cofferInserts.setMatrixAt(index, cofferMatrix.multiply(cofferFace));
    }
    grp.add(cofferInserts);

    // 6 Rectangular Bronze-and-Glass Skylight Lanterns
    const skyWidth = Math.cos(0.96) * vaultR * 2.0;
    const skyY = vaultSpringY + Math.sin(0.96) * vaultR * 0.66;
    for (let b = 0; b < 6; b++) {
      const bz = -23.5 - b * 7.5;
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 6.6), this.mats.carrara);
        curb.position.set(side * (skyWidth * 0.5), skyY + 0.08, bz);
        curb.castShadow = true;
        grp.add(curb);
      }
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(skyWidth, 6.55), this.mats.domeGlass);
      glassPane.rotation.x = Math.PI * 0.5;
      glassPane.position.set(0, skyY + 0.22, bz);
      grp.add(glassPane);

      for (const mx of [-1.85, 0, 1.85]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 6.55), this.mats.darkBronze);
        bar.position.set(mx, skyY + 0.20, bz);
        bar.castShadow = true;
        grp.add(bar);
      }
      for (const mz of [-1.65, 0, 1.65]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(skyWidth, 0.08, 0.06), this.mats.darkBronze);
        bar.position.set(0, skyY + 0.20, bz + mz);
        bar.castShadow = true;
        grp.add(bar);
      }
    }

    // 5. Fully Dressed South (`z = -18.05m`) & North (`z = -66.0m`) Gallery End Walls + Mullioned Glazed French Doors!
    const buildGalleryEndWall = (zWall, faceSign, portalW, portalClearH) => {
      const endArch = this._buildClassicalArchPortal({
        width: portalW,
        clearHeight: portalClearH,
        totalWidth: 13.2,
        totalHeight: 7.55,
        depth: 0.95
      });
      endArch.position.set(0, 0, zWall);
      grp.add(endArch);

      const zIn = zWall + faceSign * 0.49;
      const sideSpan = (12.8 - (portalW + 1.1)) * 0.5;
      const sideCenterX = (portalW + 1.1) * 0.5 + sideSpan * 0.5;

      for (const side of [-1, 1]) {
        const sx = side * sideCenterX;
        const sk = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 0.24, 0.14), this.mats.darkMarble);
        sk.position.set(sx, 0.12, zIn);
        grp.add(sk);

        const dd = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, 1.16, 0.10), this.mats.walnut);
        dd.position.set(sx, 0.82, zIn);
        grp.add(dd);

        const cr = new THREE.Mesh(new THREE.BoxGeometry(sideSpan + 0.04, 0.09, 0.15), this.mats.walnut);
        cr.position.set(sx, 1.38, zIn);
        grp.add(cr);

        const br = new THREE.Mesh(new THREE.BoxGeometry(sideSpan + 0.05, 0.024, 0.16), this.mats.agedBrass);
        br.position.set(sx, 1.43, zIn);
        grp.add(br);

        const bw = new THREE.Mesh(new THREE.BoxGeometry(sideSpan - 0.06, 5.60, 0.08), this.mats.burgundyWall);
        bw.position.set(sx, 4.24, zIn - faceSign * 0.01);
        bw.receiveShadow = true;
        grp.add(bw);

        for (const px of [side * (portalW * 0.5 + 0.48), side * 6.08]) {
          const pShaft = new THREE.Mesh(new THREE.BoxGeometry(0.38, 5.45, 0.22), this.mats.carrara);
          pShaft.position.set(px, 4.22, zIn + faceSign * 0.04);
          grp.add(pShaft);
          const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.28), this.mats.carrara);
          pCap.position.set(px, 6.94, zIn + faceSign * 0.04);
          grp.add(pCap);
        }

        this._registerWallSconce(sx, 2.85, zIn + faceSign * 0.06, faceSign > 0 ? 0 : Math.PI, {
          addWallHalo: true,
          addVirtualLight: false
        });
      }

      for (const side of [-1, 1]) {
        const cSpan = (13.0 - (portalW + 0.8)) * 0.5;
        const cx = side * ((portalW + 0.8) * 0.5 + cSpan * 0.5);
        const endCornice = new THREE.Mesh(new THREE.BoxGeometry(cSpan, 0.62, 0.34), this.mats.carrara);
        endCornice.position.set(cx, 7.35, zIn + faceSign * 0.08);
        grp.add(endCornice);
      }
      const fullCrown = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.20, 0.42), this.mats.carrara);
      fullCrown.position.set(0, 7.62, zIn + faceSign * 0.10);
      grp.add(fullCrown);

      const endTympShape = new THREE.Shape();
      endTympShape.absarc(0, 0, vaultR + 0.42, 0, Math.PI, false);
      endTympShape.closePath();
      const endTymp = new THREE.Mesh(
        new THREE.ExtrudeGeometry(endTympShape, { depth: 0.90, bevelEnabled: false, curveSegments: 28 }),
        this.mats.limestoneFine
      );
      endTymp.scale.set(1.0, 0.66, 1.0);
      endTymp.position.set(0, vaultSpringY, zWall - 0.45);
      endTymp.castShadow = true;
      grp.add(endTymp);

      const tympRibShape = new THREE.Shape();
      tympRibShape.absarc(0, 0, vaultR + 0.36, 0, Math.PI, false);
      tympRibShape.absarc(0, 0, vaultR - 0.10, Math.PI, 0, true);
      tympRibShape.closePath();
      const tympRib = new THREE.Mesh(
        new THREE.ExtrudeGeometry(tympRibShape, { depth: 0.28, bevelEnabled: false, curveSegments: 28 }),
        this.mats.carrara
      );
      tympRib.scale.set(1.0, 0.66, 1.0);
      tympRib.position.set(0, vaultSpringY, zIn - (faceSign > 0 ? 0.02 : 0.26));
      grp.add(tympRib);

      const rose = new THREE.Group();
      rose.position.set(0, 9.65, zIn + faceSign * 0.05);
      rose.add(new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.07, 10, 32), this.mats.carrara));
      rose.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 28), this.mats.gildedBronze));
      rose.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), this.mats.gildedBronze));
      for (let r = 0; r < 8; r++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.56, 0.04), this.mats.agedBrass);
        spoke.rotation.z = (r * Math.PI) / 8;
        rose.add(spoke);
      }
      grp.add(rose);
    };

    buildGalleryEndWall(-18.05, -1, 5.0, 7.5);
    buildGalleryEndWall(-66.0, +1, 3.6, 6.8);

    const transom = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.14, 0.26), this.mats.darkBronze);
    transom.position.set(0, 5.00, -66.0);
    grp.add(transom);

    const fanShape = new THREE.Shape();
    fanShape.absarc(0, 0, 1.78, 0, Math.PI, false);
    fanShape.closePath();
    const fanGlass = new THREE.Mesh(new THREE.ShapeGeometry(fanShape, 24), this.mats.windowGlass);
    fanGlass.position.set(0, 5.02, -66.0);
    grp.add(fanGlass);

    const fanArchBar = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.03, 8, 20, Math.PI), this.mats.darkBronze);
    fanArchBar.position.set(0, 5.02, -66.0);
    grp.add(fanArchBar);
    for (let m = 1; m <= 5; m++) {
      const ang = (m / 6) * Math.PI;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.76, 0.06), this.mats.darkBronze);
      ray.position.set(Math.cos(ang) * 0.88, 5.02 + Math.sin(ang) * 0.88, -66.0);
      ray.rotation.z = ang - Math.PI * 0.5;
      grp.add(ray);
    }

    for (const side of [-1, 1]) {
      const doorGrp = new THREE.Group();
      doorGrp.position.set(side * 1.74, 0, -65.58);
      doorGrp.rotation.y = -side * 0.18;

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 4.55), this.mats.windowGlass);
      pane.rotation.y = Math.PI * 0.5;
      pane.position.set(0, 2.52, 0.78);
      doorGrp.add(pane);

      for (const zOff of [0.06, 1.50]) {
        const stile = new THREE.Mesh(new THREE.BoxGeometry(0.09, 4.92, 0.12), this.mats.darkBronze);
        stile.position.set(0, 2.46, zOff);
        doorGrp.add(stile);
      }
      for (const yOff of [0.18, 1.35, 2.55, 3.75, 4.86]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, 1.54), this.mats.darkBronze);
        rail.position.set(0, yOff, 0.78);
        doorGrp.add(rail);
      }
      grp.add(doorGrp);
    }

    // 6. Three Louvre Walnut & Tufted Oxblood-Burgundy Leather Benches (`museum_bench.glb`)
    for (const bz of [-27.25, -42.25, -57.25]) {
      const bench = this.glbPrototypes.bench.clone(true);
      bench.position.set(0, 0, bz);
      bench.traverse((m) => {
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (m.name.includes('Walnut')) m.material = this.mats.walnut;
          else if (m.name.includes('Brass')) m.material = this.mats.agedBrass;
          else m.material = this.mats.burgundyLeather; // Fixes untextured pastel-lavender leather!
        }
      });
      grp.add(bench);
    }

    // 7. Mount All 12 Bespoke 3D Framed Artworks
    await Promise.all(mappedExhibits.map((entry, idx) => this._mount3DExhibit(grp, entry, idx)));

    // Delicate illuminated dust motes drifting beneath the Gallery of Memories skylights
    if (this.quality !== 'eco') {
      const gDust = new THREE.BufferGeometry();
      const gCoords = [];
      for (let i = 0; i < 360; i++) {
        const bx = ((i * 0.6180339) % 1) * 5.6 - 2.8;
        const by = (i * 0.37123) % 1;
        const bz = -20.5 - ((i * 0.754877) % 1) * 43.0;
        gCoords.push(bx, by, bz);
      }
      gDust.setAttribute('position', new THREE.Float32BufferAttribute(gCoords, 3));
      gDust.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5.5, -42), 26);
      this.galleryDust = new THREE.Points(gDust, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { clockSec: { value: 0 } },
        vertexShader: `
          uniform float clockSec;
          varying float glow;
          void main(){
            float ph = position.z * 3.1 + clockSec * 0.25;
            float h = fract(position.y - clockSec * 0.0022);
            vec3 p = vec3(position.x + sin(ph)*0.18, h * 9.8 + 0.6, position.z + cos(ph)*0.14);
            vec4 eye = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * eye;
            gl_PointSize = clamp(24. / max(1., -eye.z), 1.0, 3.2);
            glow = (.22 + .18 * sin(ph)) * smoothstep(0., .12, h) * (1. - smoothstep(.88, 1., h));
          }
        `,
        fragmentShader: `
          varying float glow;
          void main(){
            float f = 1. - smoothstep(.05, .48, length(gl_PointCoord - .5));
            gl_FragColor = vec4(.78, .88, 1., glow * f);
          }
        `
      }));
      this.galleryDust.userData.hideInWhitebox = true;
      this.galleryDust.userData.ignoreWhitebox = true;
      grp.add(this.galleryDust);
    }

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  async _mount3DExhibit(parent, entry, index) {
    const { slot, work, roman } = entry;
    const primarySrc = work.wallSrc || work.files[0];

    const tex = await new Promise((resolve) => {
      this.texLoader.load(
        primarySrc,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = this.matLib.maxAniso;
          resolve(t);
        },
        undefined,
        () => {
          // Graceful fallback to original path if compact wall plate is absent
          if (primarySrc !== work.files[0]) {
            this.texLoader.load(work.files[0], (fb) => {
              fb.colorSpace = THREE.SRGBColorSpace;
              fb.anisotropy = this.matLib.maxAniso;
              resolve(fb);
            }, undefined, () => resolve(null));
          } else {
            resolve(null);
          }
        }
      );
    });

    const aspect = tex?.image?.naturalWidth && tex?.image?.naturalHeight
      ? tex.image.naturalWidth / tex.image.naturalHeight
      : 1.5;

    const scheme = computeFramingScheme(aspect, slot.maxSpan, work.framePreset || slot.framePreset);
    const { artW, artH, matMargin, moldingWidth, moldingDepth } = scheme;

    const innerW = artW + matMargin * 2;
    const innerH = artH + matMargin * 2;
    const outerW = innerW + moldingWidth * 2;
    const outerH = innerH + moldingWidth * 2;

    const exGroup = new THREE.Group();
    exGroup.position.set(...slot.position);
    exGroup.rotation.y = slot.rotationY;

    const outerMat = scheme.preset === 'walnut-gilt'
      ? this.mats.walnut
      : scheme.preset === 'bronze-archival'
      ? this.mats.darkBronze
      : this.mats.gildedBronze;

    // Contact Shadow Backing Plate (`hideInWhitebox: true` so it never turns into blue glass in clay mode!)
    const shadowPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(outerW + 0.14, outerH + 0.16),
      new THREE.MeshBasicMaterial({ color: 0x16090c, transparent: true, opacity: 0.46, depthWrite: false })
    );
    shadowPlate.position.set(0, -0.035, 0.004);
    shadowPlate.userData.hideInWhitebox = true;
    shadowPlate.userData.ignoreWhitebox = true;
    exGroup.add(shadowPlate);

    // Warm 3000K Wall-Wash Light Pool behind every artwork so distant bays glow richly!
    const normalWorld = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotationY);
    this._warmDecalTransforms.push({
      x: slot.position[0] + normalWorld.x * 0.008,
      y: slot.position[1] + 0.12,
      z: slot.position[2] + normalWorld.z * 0.008,
      rx: 0,
      ry: slot.rotationY,
      rz: 0,
      sx: outerW + 1.55,
      sy: outerH + 1.75
    });

    const makeFrameRing = (wOut, hOut, wIn, hIn, depth, bevel, mat, zOff) => {
      const sh = new THREE.Shape();
      sh.moveTo(-wOut * 0.5, -hOut * 0.5);
      sh.lineTo(wOut * 0.5, -hOut * 0.5);
      sh.lineTo(wOut * 0.5, hOut * 0.5);
      sh.lineTo(-wOut * 0.5, hOut * 0.5);
      sh.closePath();

      const hole = new THREE.Path();
      hole.moveTo(-wIn * 0.5, -hIn * 0.5);
      hole.lineTo(-wIn * 0.5, hIn * 0.5);
      hole.lineTo(wIn * 0.5, hIn * 0.5);
      hole.lineTo(wIn * 0.5, -hIn * 0.5);
      hole.closePath();
      sh.holes.push(hole);

      const geo = new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = zOff;
      mesh.receiveShadow = true;
      return mesh;
    };

    // 4-Layer 3D Beveled Classical Frame (batched automatically into Zone C's material buckets -> 0 extra draws!)
    exGroup.add(
      makeFrameRing(outerW, outerH, innerW + moldingWidth * 0.55, innerH + moldingWidth * 0.55, moldingDepth, 0.022, outerMat, 0.01),
      makeFrameRing(innerW + moldingWidth * 0.62, innerH + moldingWidth * 0.62, innerW, innerH, moldingDepth * 0.68, 0.014, this.mats.agedBrass, 0.01),
      makeFrameRing(innerW + 0.03, innerH + 0.03, artW - 0.01, artH - 0.01, 0.018, 0.005, this.mats.matboard, 0.022),
      makeFrameRing(artW + 0.036, artH + 0.036, artW - 0.006, artH - 0.006, 0.026, 0.006, this.mats.gildedBronze, 0.026)
    );

    // Artwork Canvas Plane (subtle archival warm self-illumination keeps far paintings vivid across 48m!)
    const canvasMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? 0xffffff : 0x263545,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.54,
      roughness: 1.0,
      metalness: 0.01,
      envMapIntensity: 0.32
    });
    const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), canvasMat);
    canvasMesh.position.z = 0.034;
    exGroup.add(canvasMesh);

    // Full-Frame Hitbox Plane covering the entire 3D frame + matboard + canvas (`outerW x outerH`) for effortless 80m clicking!
    const frameHitProxy = new THREE.Mesh(
      new THREE.PlaneGeometry(outerW + 0.08, outerH + 0.08),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    frameHitProxy.position.z = moldingDepth + 0.025;
    frameHitProxy.userData.ignoreWhitebox = true;
    frameHitProxy.userData.hideInWhitebox = true;
    exGroup.add(frameHitProxy);

    const wireH = Math.max(0.2, 6.55 - (slot.position[1] + outerH * 0.5));
    for (const wx of [-outerW * 0.38, outerW * 0.38]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, wireH, 5), this.mats.agedBrass);
      wire.position.set(wx, outerH * 0.5 + wireH * 0.5, 0.018);
      exGroup.add(wire);
    }

    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 8), this.mats.darkBronze);
    lampArm.rotation.x = Math.PI * 0.5;
    lampArm.position.set(0, outerH * 0.5 + 0.36, 0.26);
    exGroup.add(lampArm);

    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.1, artW * 0.45), 0.045, 0.07), this.mats.agedBrass);
    lampHead.position.set(0, outerH * 0.5 + 0.35, 0.52);
    lampHead.rotation.x = 0.45;
    exGroup.add(lampHead);

    // Single-Material Batched Brass Plaque Backing + 1 Front Plaque Decal (eliminates 12 x 6 = 72 multi-material draws!)
    const plaqueW = 0.56;
    const plaqueH = 0.22;
    const plaqueY = Math.max(-1.68, -outerH * 0.5 - 0.24);
    const plaqueX = outerW * 0.5 - plaqueW * 0.5;

    const plaqueBack = new THREE.Mesh(new THREE.BoxGeometry(plaqueW, plaqueH, 0.022), this.mats.agedBrass);
    plaqueBack.position.set(plaqueX, plaqueY, 0.014);
    exGroup.add(plaqueBack);

    const plaqueTex = this._makeInscriptionTexture({
      width: 640,
      height: 256,
      bg: '#1c1510',
      fg: '#f2dfb8',
      border: '#b58f55',
      align: 'left',
      lines: [
        { text: `${roman}  ·  ${work.date.split('·')[0].trim()}`, font: 'italic 500 28px Georgia, serif', color: '#cfa96e', y: 0.26 },
        { text: work.title.slice(0, 16), font: '600 42px "Songti SC", Georgia, serif', color: '#f7f1e3', y: 0.55 },
        { text: (work.credit || '').slice(0, 34), font: '400 23px system-ui, sans-serif', color: '#bfb29c', y: 0.80 }
      ]
    });
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(plaqueW, plaqueH),
      new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.44, metalness: 0.32 })
    );
    plaqueFace.position.set(plaqueX, plaqueY, 0.0265);
    exGroup.add(plaqueFace);

    parent.add(exGroup);
    exGroup.updateMatrixWorld(true);

    const artWorldCenter = new THREE.Vector3(...slot.position);
    const spotPosWorld = new THREE.Vector3(0, 3.05, 2.75).applyMatrix4(exGroup.matrixWorld);
    const viewDist = Math.max(2.35, Math.min(3.85, Math.max(outerH * 1.42, outerW * 0.88)));
    const cameraTargetPos = artWorldCenter.clone().addScaledVector(normalWorld, viewDist);
    const lookDir = normalWorld.clone().negate();
    const viewYaw = Math.atan2(-lookDir.x, -lookDir.z);

    // Virtual spotlight state object (100% compatible with `controls.js` focus dimming & pooled SpotLights!)
    const virtualSpot = {
      intensity: slot.spotlight.intensity * 0.18,
      color: slot.spotlight.color,
      worldPos: spotPosWorld,
      targetPos: artWorldCenter
    };

    const descriptor = {
      type: 'artwork',
      index,
      roman,
      slot,
      work,
      scheme,
      group: exGroup,
      inwardNormal: normalWorld,
      canvasMesh,
      canvasMat,
      spotlight: virtualSpot,
      baseIntensity: virtualSpot.intensity,
      worldPos: artWorldCenter,
      viewPose: {
        x: cameraTargetPos.x,
        y: slot.position[1] * 0.52 + 0.82,
        z: cameraTargetPos.z,
        lookAt: artWorldCenter,
        yaw: viewYaw,
        pitch: Math.atan2(artWorldCenter.y - (slot.position[1] * 0.52 + 0.82), viewDist)
      }
    };

    for (const m of [canvasMesh, frameHitProxy, plaqueFace]) {
      m.userData.interactable = descriptor;
      this.interactables.push(m);
    }
    this.exhibitNodes.push(descriptor);
  }

  // ==========================================================================
  // D. 时间档案馆 — Archive of Time (Vaulted Vestibule, Balcony Rail, 8 Essay Folios)
  // ==========================================================================

  _buildArchiveOfTime(essays) {
    const grp = new THREE.Group();
    grp.name = 'ZoneD_ArchiveOfTime';
    const CX = 24.5;
    const CZ = 0.0;
    const R = 6.35;

    const throatFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), this.mats.carraraFloor);
    throatFloor.rotation.x = -Math.PI * 0.5;
    throatFloor.position.set(18.2, 0.003, 0);
    grp.add(throatFloor);
    this.walkableFloors.push(throatFloor);

    // Coffered East Vestibule Throat Walls & Barrel Vault (`x = 17.55 -> 18.85m`)
    for (const side of [-1, 1]) {
      const vWall = new THREE.Mesh(new THREE.BoxGeometry(1.45, 5.25, 0.36), this.mats.limestoneFine);
      vWall.position.set(18.20, 2.625, side * 2.24);
      grp.add(vWall);
      const vSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.42), this.mats.darkMarble);
      vSkirt.position.set(18.20, 0.12, side * 2.24);
      grp.add(vSkirt);
    }
    const eastVault = new THREE.Mesh(
      new THREE.CylinderGeometry(2.14, 2.14, 1.48, 24, 1, true, 0, Math.PI),
      this.mats.carraraDouble
    );
    eastVault.rotation.z = Math.PI * 0.5;
    eastVault.rotation.x = Math.PI * 0.5;
    eastVault.position.set(18.20, 5.10, 0);
    grp.add(eastVault);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 0.2, 48), this.mats.parquetFloor);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(CX, 0.003, CZ);
    floor.receiveShadow = true;
    grp.add(floor);
    this.walkableFloors.push(floor);

    for (const [tStart, tLen] of [[-Math.PI * 0.5 + 0.34, Math.PI - 0.68], [Math.PI * 0.5 + 0.30, Math.PI - 0.64]]) {
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(R, R, 8.2, 24, 1, true, tStart, tLen),
        this.mats.walnutDouble
      );
      wall.position.set(CX, 4.1, CZ);
      grp.add(wall);

      const ext = new THREE.Mesh(
        new THREE.CylinderGeometry(R + 0.55, R + 0.55, 8.4, 24, 1, true, tStart - 0.05, tLen + 0.10),
        this.mats.limestone
      );
      ext.position.set(CX, 4.1, CZ);
      grp.add(ext);

      const balc = new THREE.Mesh(
        new THREE.RingGeometry(R - 1.15, R, 24, 1, Math.PI * 0.5 - (tStart + tLen), tLen),
        this.mats.walnut
      );
      balc.rotation.x = -Math.PI * 0.5;
      balc.position.set(CX, 4.20, CZ);
      grp.add(balc);

      // Curved Aged-Brass Safety Balustrade on Upper Book Balcony (`y = 4.20 -> 5.15m`)
      const rRail = R - 1.08;
      const railPts = [];
      for (let i = 0; i <= 12; i++) {
        const a = tStart + (i / 12) * tLen;
        const rx = CX + Math.sin(a) * rRail;
        const rz = CZ + Math.cos(a) * rRail;
        railPts.push(new THREE.Vector3(rx, 5.14, rz));
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.94, 8), this.mats.agedBrass);
        post.position.set(rx, 4.67, rz);
        grp.add(post);
      }
      grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 20, 0.036, 8, false), this.mats.agedBrass));
    }

    const libDomePts = [];
    for (let j = 0; j <= 10; j++) {
      const t = j / 10;
      libDomePts.push(new THREE.Vector2(R * Math.cos(t * 1.18), 8.2 + 2.7 * Math.sin(t * 1.18)));
    }
    const libDome = new THREE.Mesh(new THREE.LatheGeometry(libDomePts, 36), this.mats.limestoneFineDouble);
    libDome.position.set(CX, 0, CZ);
    grp.add(libDome);

    // Tall East Arched Observatory Window with Mullioned Bronze Astragal Tracery (zero PointLight UFO glare!)
    const eastWinArch = this._buildClassicalArchPortal({
      width: 3.4,
      clearHeight: 6.4,
      totalWidth: 4.8,
      totalHeight: 8.2,
      depth: 0.75
    });
    eastWinArch.position.set(CX + R - 0.1, 0, CZ);
    eastWinArch.rotation.y = Math.PI * 0.5;
    grp.add(eastWinArch);

    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 6.35), this.mats.windowGlass);
    winGlass.position.set(CX + R + 0.05, 3.2, CZ);
    winGlass.rotation.y = -Math.PI * 0.5;
    grp.add(winGlass);

    for (const wz of [-0.85, 0, 0.85]) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 5.8, 0.05), this.mats.darkBronze);
      vBar.position.set(CX + R + 0.03, 2.9, CZ + wz);
      grp.add(vBar);
    }
    for (const wy of [1.6, 3.2, 4.7]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 3.35), this.mats.darkBronze);
      hBar.position.set(CX + R + 0.03, wy, CZ);
      grp.add(hBar);
    }

    // 420 Instanced Antique Leather-Bound Books + Warm Perimeter Sconces
    const bookShelvesAngles = [];
    for (let b = 0; b < 10; b++) {
      const ang = (b < 5)
        ? (-Math.PI * 0.5 + 0.52 + (b / 4) * (Math.PI - 1.04))
        : (Math.PI * 0.5 + 0.52 + ((b - 5) / 4) * (Math.PI - 1.04));
      bookShelvesAngles.push(ang);

      for (let sh = 0; sh < 7; sh++) {
        const sy = 0.45 + sh * 1.05;
        if (Math.abs(sy - 4.2) < 0.35) continue;
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.38), this.mats.walnut);
        shelf.position.set(CX + Math.sin(ang) * (R - 0.22), sy, CZ + Math.cos(ang) * (R - 0.22));
        shelf.rotation.y = ang;
        grp.add(shelf);
      }
    }
    for (const sAng of [0, Math.PI]) {
      this._registerWallSconce(CX + Math.sin(sAng) * (R - 0.36), 2.85, CZ + Math.cos(sAng) * (R - 0.36), sAng + Math.PI, {
        addWallHalo: true,
        addVirtualLight: false
      });
    }

    const bookGeo = new THREE.BoxGeometry(0.055, 0.31, 0.23);
    const totalBooks = bookShelvesAngles.length * 6 * 7;
    const bookInst = new THREE.InstancedMesh(
      bookGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12 }),
      totalBooks
    );
    const bkDummy = new THREE.Object3D();
    const bkPalette = [
      new THREE.Color(0x5c2b31),
      new THREE.Color(0x28414d),
      new THREE.Color(0x634730),
      new THREE.Color(0x364636),
      new THREE.Color(0x7c5834),
      new THREE.Color(0x9a7947)
    ];
    let bIdx = 0;
    bookShelvesAngles.forEach((ang, bi) => {
      for (let sh = 0; sh < 6; sh++) {
        const sy = [0.62, 1.67, 2.72, 4.82, 5.87, 6.92][sh];
        for (let k = 0; k < 7; k++) {
          const lateral = (k - 3) * 0.13;
          const hScale = 0.84 + ((bi * 7 + sh * 3 + k) % 5) * 0.08;
          const bx = CX + Math.sin(ang) * (R - 0.24) + Math.cos(ang) * lateral;
          const bz = CZ + Math.cos(ang) * (R - 0.24) - Math.sin(ang) * lateral;
          bkDummy.position.set(bx, sy, bz);
          bkDummy.rotation.set(0, ang + Math.PI * 0.5, 0);
          bkDummy.scale.set(1, hScale, 1);
          bkDummy.updateMatrix();
          bookInst.setMatrixAt(bIdx, bkDummy.matrix);
          bookInst.setColorAt(bIdx, bkPalette[(bi + sh + k) % bkPalette.length]);
          bIdx++;
        }
      }
    });
    grp.add(bookInst);

    // Bodleian Helical Walnut & Brass Spiral Staircase (`library_spiral_stair.glb`)
    const stair = this.glbPrototypes.spiralStair.clone(true);
    stair.position.set(CX + 2.9, 0, CZ - 3.5);
    stair.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.material = m.name.includes('Walnut') ? this.mats.walnut : this.mats.agedBrass;
      }
    });
    grp.add(stair);

    // Central Octagonal Walnut Reading Table + Shaded Amber-Brass Banker's Lamp
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.44, 0.10, 8), this.mats.walnut);
    tableTop.position.set(CX, 0.82, CZ);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    grp.add(tableTop);

    const tablePed = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 0.78, 8), this.mats.walnut);
    tablePed.position.set(CX, 0.39, CZ);
    grp.add(tablePed);

    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, 0.50, 12), this.mats.agedBrass);
    lampStem.position.set(CX, 1.12, CZ);
    grp.add(lampStem);

    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.23, 0.15, 16, 1, true), this.mats.amberLampShade);
    lampShade.position.set(CX, 1.39, CZ);
    grp.add(lampShade);

    const innerBulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), this.mats.warmLampGlow);
    innerBulb.position.set(CX, 1.34, CZ);
    innerBulb.userData.ignoreWhitebox = true;
    grp.add(innerBulb);

    this.virtualPointAnchors.push({
      pos: new THREE.Vector3(CX, 2.25, CZ),
      color: 0xffcf88,
      intensity: 5.8,
      currentIntensity: 5.8,
      distance: 15.0
    });

    // 8 Interactive Gilded Journal Folios on the Reading Table (Batched backing + Single-Material Cover Plane!)
    const folioList = essays.slice(0, 8);
    folioList.forEach((essay, idx) => {
      const fAng = (idx / Math.max(1, folioList.length)) * Math.PI * 2;
      const fx = CX + Math.cos(fAng) * 1.04;
      const fz = CZ + Math.sin(fAng) * 1.04;

      const folioGrp = new THREE.Group();
      folioGrp.position.set(fx, 0.90, fz);
      folioGrp.rotation.y = -fAng + Math.PI * 0.5;

      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.16), this.mats.agedBrass);
      stand.position.set(0, -0.018, -0.06);
      folioGrp.add(stand);

      const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.276, 0.044, 0.376), this.mats.matboard);
      pageBlock.rotation.x = -0.15;
      folioGrp.add(pageBlock);

      const coverTex = this._makeInscriptionTexture({
        width: 384,
        height: 512,
        bg: '#381e24',
        fg: '#f3d9a4',
        border: '#c5a16b',
        lines: [
          { text: `VOL. ${essay.roman}`, font: 'italic 26px Georgia, serif', color: '#c5a16b', y: 0.18 },
          { text: essay.title.slice(0, 7), font: '600 34px "Songti SC", serif', y: 0.44 },
          { text: essay.title.slice(7, 14), font: '600 34px "Songti SC", serif', y: 0.56 },
          { text: `${essay.category} · ${essay.date}`, font: '22px system-ui, sans-serif', color: '#cbb99d', y: 0.82 }
        ]
      });
      const coverFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.282, 0.382),
        new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.46, metalness: 0.25 })
      );
      coverFace.rotation.x = -Math.PI * 0.5 - 0.15;
      coverFace.position.set(0, 0.025, 0.004);
      folioGrp.add(coverFace);

      grp.add(folioGrp);

      const worldPos = new THREE.Vector3(fx, 0.92, fz);
      const standDir = new THREE.Vector3(Math.cos(fAng), 0, Math.sin(fAng));
      const camPos = new THREE.Vector3(CX, 1.55, CZ).addScaledVector(standDir, 2.25);
      const lookDir = worldPos.clone().sub(camPos).normalize();

      const desc = {
        type: 'folio',
        essay,
        roman: essay.roman,
        group: folioGrp,
        worldPos,
        viewPose: {
          x: camPos.x,
          y: 1.55,
          z: camPos.z,
          lookAt: worldPos,
          yaw: Math.atan2(-lookDir.x, -lookDir.z),
          pitch: -0.28
        }
      };
      coverFace.userData.interactable = desc;
      this.interactables.push(coverFace);
      this.folioNodes.push(desc);
    });

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  // ==========================================================================
  // E. 星海剧场 — Celestial Cinema (Open East Entrance Cutout & Velvet Chamber)
  // ==========================================================================

  _buildCelestialCinema(videoExhibits) {
    const grp = new THREE.Group();
    grp.name = 'ZoneE_CelestialCinema';
    const X_MIN = -30.4;
    const X_MAX = -18.1;
    const CX = (X_MIN + X_MAX) * 0.5;
    const W_LEN = X_MAX - X_MIN;
    const Z_SPAN = 11.8;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W_LEN + 2.2, Z_SPAN), this.mats.darkMarble);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(CX + 0.6, 0.003, 0);
    floor.receiveShadow = true;
    grp.add(floor);
    this.walkableFloors.push(floor);

    // Individual Cinema Walls WITH Open East Doorway (`|z| < 2.1m, y < 6.4m`) so West Atrium Archway is 100% open!
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.2, Z_SPAN), this.mats.cinemaVelvet);
    westWall.position.set(X_MIN, 3.6, 0);
    grp.add(westWall);

    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W_LEN + 1.0, 0.4, Z_SPAN), this.mats.cinemaVelvet);
    ceiling.position.set(CX + 0.3, 7.2, 0);
    grp.add(ceiling);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(W_LEN + 1.0, 7.2, 0.4), this.mats.cinemaVelvet);
      sideWall.position.set(CX + 0.3, 3.6, side * (Z_SPAN * 0.5));
      grp.add(sideWall);

      const extSide = new THREE.Mesh(new THREE.BoxGeometry(W_LEN + 1.2, 7.6, 0.5), this.mats.limestone);
      extSide.position.set(CX + 0.2, 3.8, side * (Z_SPAN * 0.5 + 0.42));
      grp.add(extSide);

      // East Wall Flanking Segments leaving central 4.2m x 6.4m Portal Open!
      const eastFlank = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 3.85), this.mats.cinemaVelvet);
      eastFlank.position.set(X_MAX, 3.6, side * 3.98);
      grp.add(eastFlank);
    }
    const eastHeader = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, 4.3), this.mats.cinemaVelvet);
    eastHeader.position.set(X_MAX, 6.7, 0);
    grp.add(eastHeader);

    const extBack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.6, Z_SPAN + 1.2), this.mats.limestone);
    extBack.position.set(X_MIN - 0.42, 3.8, 0);
    grp.add(extBack);

    const extRoof = new THREE.Mesh(new THREE.BoxGeometry(W_LEN + 1.2, 0.5, Z_SPAN + 1.2), this.mats.limestone);
    extRoof.position.set(CX + 0.2, 7.55, 0);
    grp.add(extRoof);

    // 4 Copper Wall Sconces + Auto-Dimming Virtual Cinema Anchor
    for (const sz of [-5.55, 5.55]) {
      for (const sx of [-21.5, -26.8]) {
        this._registerWallSconce(sx, 2.9, sz > 0 ? 5.65 : -5.65, sz > 0 ? Math.PI : 0, {
          addWallHalo: true,
          addVirtualLight: false
        });
      }
    }
    const cinemaAnchor = {
      pos: new THREE.Vector3(-23.8, 4.2, 0),
      color: 0xffc985,
      intensity: 4.2,
      currentIntensity: 4.2,
      distance: 14.5
    };
    this.virtualPointAnchors.push(cinemaAnchor);
    this.cinemaState.cinemaAnchor = cinemaAnchor;

    for (const rx of [-22.6, -24.8]) {
      for (const rz of [-2.6, -0.9, 0.9, 2.6]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.68), this.mats.burgundyLeather);
        seat.position.set(rx, 0.22, rz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.66), this.mats.burgundyLeather);
        back.position.set(rx + 0.26, 0.56, rz);
        back.rotation.z = -0.14;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.72), this.mats.walnut);
        trim.position.set(rx, 0.43, rz);
        grp.add(seat, back, trim);
      }
    }

    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.82, 6.72), this.mats.agedBrass);
    screenFrame.position.set(-30.12, 3.45, 0);
    grp.add(screenFrame);

    let screenTex;
    if (videoExhibits && videoExhibits.length > 0) {
      const vid = document.createElement('video');
      vid.src = videoExhibits[0].files[0];
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      screenTex = new THREE.VideoTexture(vid);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      this.cinemaState.videoElement = vid;
    } else {
      const fCanvas = document.createElement('canvas');
      fCanvas.width = 960;
      fCanvas.height = 525;
      this.cinemaState.filmCanvas = fCanvas;
      this.cinemaState.filmCtx = fCanvas.getContext('2d');
      screenTex = new THREE.CanvasTexture(fCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      this.cinemaState.filmTexture = screenTex;
      this.renderCinemaFilmFrame(0);
    }

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 3.5),
      new THREE.MeshBasicMaterial({ map: screenTex, fog: false })
    );
    screenMesh.position.set(-30.02, 3.45, 0);
    screenMesh.rotation.y = Math.PI * 0.5;
    screenMesh.userData.noBatch = true;
    screenMesh.userData.ignoreWhitebox = true;
    grp.add(screenMesh);

    const screenAnchor = {
      pos: new THREE.Vector3(-28.4, 3.45, 0),
      color: 0x8cb8ea,
      intensity: 0.4,
      currentIntensity: 0.4,
      distance: 11.5
    };
    this.virtualPointAnchors.push(screenAnchor);
    this.cinemaState.screenAnchor = screenAnchor;

    const cinemaDesc = {
      type: 'cinema',
      title: videoExhibits?.[0]?.title || '《夜航 · 轨道纪年》深空默片展映',
      subtitle: 'Celestial Cinema · 点击切换放映 / 暂停',
      group: grp,
      worldPos: new THREE.Vector3(-30.0, 3.45, 0)
    };
    screenMesh.userData.interactable = cinemaDesc;
    this.interactables.push(screenMesh);

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  renderCinemaFilmFrame(timeSec) {
    const ctx = this.cinemaState.filmCtx;
    if (!ctx) return;
    const W = 960, H = 525;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#050c15');
    bg.addColorStop(0.55, '#0b1c2c');
    bg.addColorStop(1, '#07121d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(244, 229, 198, 0.78)';
    for (let i = 0; i < 95; i++) {
      const sx = ((i * 137.3 + timeSec * (3.5 + (i % 4))) % W);
      const sy = ((i * 89.7) % (H * 0.82)) + 20;
      const r = (i % 5 === 0) ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const limbGrad = ctx.createRadialGradient(W * 0.52, H * 1.48, H * 0.86, W * 0.52, H * 1.48, H * 0.96);
    limbGrad.addColorStop(0.0, '#030810');
    limbGrad.addColorStop(0.86, '#051120');
    limbGrad.addColorStop(0.925, 'rgba(130, 195, 255, 0.88)');
    limbGrad.addColorStop(0.955, 'rgba(244, 214, 158, 0.25)');
    limbGrad.addColorStop(1.0, 'rgba(9, 21, 33, 0)');
    ctx.fillStyle = limbGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.42);
    ctx.strokeStyle = 'rgba(214, 182, 126, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(timeSec * 0.08);
    ctx.beginPath();
    ctx.ellipse(0, 0, 108, 42, 0.41, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(244, 221, 176, 0.88)';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ASTRA CELESTIAL ARCHIVE  ·  REEL I', W * 0.5, 58);

    const lines = [
      '「我把行星边缘的一圈蓝擦到只剩一根细线，玻璃球忽然有了地球那么大。」',
      '「1990.02.14 04:48 UTC — 拍下暗淡蓝点 34 分钟后，相机永远关闭。」',
      '「在群山之间，留一块没有灯光的地方。」'
    ];
    const quote = lines[Math.floor(timeSec / 7.5) % lines.length];
    ctx.fillStyle = 'rgba(245, 240, 228, 0.92)';
    ctx.font = '500 22px "Songti SC", Georgia, serif';
    ctx.fillText(quote, W * 0.5, H - 44);

    if (this.cinemaState.filmTexture) {
      this.cinemaState.filmTexture.needsUpdate = true;
    }
  }

  // ==========================================================================
  // F. 观星露台 — Observatory Terrace (Clean Single Compass Medallion & Telescope)
  // ==========================================================================

  _buildObservatoryTerrace() {
    const grp = new THREE.Group();
    grp.name = 'ZoneF_ObservatoryTerrace';
    const Z0 = -66.0;
    const R = 10.0;

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R * 0.92, 0.72, 48, 1, false, Math.PI * 0.5, Math.PI),
      this.mats.limestone
    );
    deck.position.set(0, -0.36, Z0);
    deck.receiveShadow = true;
    grp.add(deck);
    this.walkableFloors.push(deck);

    const corbel = new THREE.Mesh(
      new THREE.CylinderGeometry(R * 0.88, 3.2, 3.5, 36, 1, false, Math.PI * 0.5, Math.PI),
      this.mats.limestoneFine
    );
    corbel.position.set(0, -2.45, Z0);
    grp.add(corbel);

    // Single Clean Non-Overlapping Astronomical Compass Floor Medallion (`y = +0.012m` with polygonOffset!)
    const compassFull = new THREE.Mesh(new THREE.CircleGeometry(3.8, 48), this.mats.starMedallion);
    compassFull.rotation.x = -Math.PI * 0.5;
    compassFull.position.set(0, 0.012, Z0 - 5.1);
    compassFull.userData.noBatch = true;
    grp.add(compassFull);

    const nSegs = 8;
    for (let i = 0; i < nSegs; i++) {
      const a0 = Math.PI * 0.5 + (i / nSegs) * Math.PI;
      const a1 = Math.PI * 0.5 + ((i + 1) / nSegs) * Math.PI;
      const x0 = Math.sin(a0) * 9.65, z0 = Z0 + Math.cos(a0) * 9.65;
      const x1 = Math.sin(a1) * 9.65, z1 = Z0 + Math.cos(a1) * 9.65;
      this._addStraightBalustrade(grp, x0, z0, x1, z1, 0.0, this.mats.limestoneFine);

      if (i > 0) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.15, 0.56), this.mats.carrara);
        pier.position.set(x0, 0.575, z0);
        pier.rotation.y = a0;
        grp.add(pier);

        if (i % 2 === 0) {
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), this.mats.warmLampGlow);
          lantern.position.set(x0, 1.24, z0);
          lantern.userData.ignoreWhitebox = true;
          grp.add(lantern);

          this._warmDecalTransforms.push({
            x: x0 * 0.85,
            y: 0.016,
            z: Z0 + (z0 - Z0) * 0.85,
            rx: -Math.PI * 0.5,
            ry: 0,
            rz: 0,
            sx: 3.4,
            sy: 3.4
          });
        }
      }
    }

    for (const side of [-1, 1]) {
      const sBench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.68), this.mats.carrara);
      sBench.position.set(side * 5.2, 0.24, Z0 - 4.8);
      sBench.rotation.y = -side * 0.48;
      sBench.castShadow = true;
      grp.add(sBench);
    }

    const scope = this.glbPrototypes.telescope.clone(true);
    scope.position.set(0, 0, Z0 - 6.8);
    scope.traverse((m) => {
      if (m.isMesh) {
        m.userData.noBatch = true;
        m.castShadow = true;
        if (m.name.includes('Brass')) m.material = this.mats.gildedBronze;
        else if (m.name.includes('Cast')) m.material = this.mats.darkMarble;
      }
    });
    grp.add(scope);

    this.virtualPointAnchors.push({
      pos: new THREE.Vector3(0, 2.6, Z0 - 3.8),
      color: 0xffcf8b,
      intensity: 3.2,
      currentIntensity: 3.2,
      distance: 14.0
    });

    const scopeWorldPos = new THREE.Vector3(0, 1.68, Z0 - 6.8);
    const scopeDesc = {
      type: 'telescope',
      title: '格林尼治赤道仪黄铜折射望远镜',
      subtitle: 'Observatory Refractor · 点击目镜仰望深空',
      body: '透过 19 世纪黄铜赤道仪的消色差物镜，越过永恒博物馆的石栏杆，凝视船底座星云悬崖与银河暗尘带。',
      group: scope,
      worldPos: scopeWorldPos,
      viewPose: {
        x: 0,
        y: 1.68,
        z: Z0 - 7.35,
        yaw: 0,
        pitch: 0.48
      }
    };
    this.telescopeNode = scopeDesc;
    scope.traverse((m) => {
      if (m.isMesh) {
        m.userData.interactable = scopeDesc;
        this.interactables.push(m);
      }
    });

    this._batchStaticZoneMeshes(grp);
    this.root.add(grp);
  }

  // ==========================================================================
  // Per-Frame Astronomical, Cinema & Dynamic Light Pool Update
  // ==========================================================================

  _updateLightPools(visitorPos, dt) {
    // 1. Bind Top N Virtual PointLight Anchors by proximity + hysteresis (zero shader recompiles!)
    const scoredPts = this.virtualPointAnchors.map((a) => {
      const dSq = visitorPos.distanceToSquared(a.pos);
      const isBound = this.pointPool.some((p) => p.boundAnchor === a);
      const score = (a.currentIntensity * (isBound ? 1.25 : 1.0)) / (1.0 + dSq * 0.022);
      return { anchor: a, score };
    });
    scoredPts.sort((a, b) => b.score - a.score);

    // Keep surviving lights in their slots. Fade out old sources before
    // moving their positions so a change in distance rank cannot flash.
    const chosen = scoredPts.slice(0,this.pointPool.length).map(v=>v.anchor);
    const waiting = chosen.filter(a=>!this.pointPool.some(s=>s.boundAnchor===a));
    for (const slot of this.pointPool) {
      if (!chosen.includes(slot.boundAnchor)) {
        if (slot.boundAnchor && slot.light.intensity > .03) {
          slot.light.intensity *= Math.exp(-24*dt);
          continue;
        }
        slot.boundAnchor = waiting.shift();
      }
      const pick = slot.boundAnchor;
      if (pick && pick.currentIntensity > 0.01) {
        slot.boundAnchor = pick;
        slot.light.position.copy(pick.pos);
        slot.light.color.setHex(pick.color);
        const target = pick.currentIntensity * (this.matLib.isWhitebox ? .35 : 1);
        slot.light.intensity = THREE.MathUtils.damp(slot.light.intensity,target,12,dt);
        if (this.matLib.isWhitebox) slot.light.color.setHex(0xffffff);
        slot.light.distance = pick.distance;
      } else {
        slot.boundAnchor = null;
        slot.light.intensity = 0.0;
      }
    }

    // 2. Bind Top 2 Gallery Exhibit SpotLights to Visitor's Nearest / Focused Paintings
    if (this.spotPool.length > 0 && this.exhibitNodes.length > 0) {
      const scoredEx = this.exhibitNodes.map((ex) => {
        const dSq = visitorPos.distanceToSquared(ex.worldPos);
        const isFocused = ex.spotlight.intensity > ex.baseIntensity * 1.03;
        const isBound = this.spotPool.some((s) => s.boundExhibit === ex);
        const score = (isFocused ? 500.0 : 1.0) * (ex.spotlight.intensity * (isBound ? 1.22 : 1.0)) / (1.0 + dSq * 0.045);
        return { ex, score };
      });
      scoredEx.sort((a, b) => b.score - a.score);

      for (let i = 0; i < this.spotPool.length; i++) {
        const slot = this.spotPool[i];
        const pick = scoredEx[i]?.ex;
        if (pick && !this.matLib.isWhitebox) {
          slot.boundExhibit = pick;
          slot.light.position.copy(pick.spotlight.worldPos);
          slot.target.position.copy(pick.spotlight.targetPos);
          slot.target.updateMatrixWorld();
          slot.light.color.setHex(pick.spotlight.color);
          slot.light.intensity = pick.spotlight.intensity;
        } else {
          slot.boundExhibit = null;
          slot.light.intensity = 0.0;
        }
      }
    }
  }

  update(dt, elapsedSec, visitorPos, reducedMotion = false) {
    const speedScale = reducedMotion ? 0.0 : 1.0;

    if (this.armillaryAnim.equatorial) {
      if (this.ephemerisTarget) {
        this.armillaryAnim.equatorial.rotation.y = THREE.MathUtils.damp(
          this.armillaryAnim.equatorial.rotation.y, this.ephemerisTarget.eqRad, 3.2, dt
        );
      } else {
        this.armillaryAnim.equatorial.rotation.y += dt * 0.038 * speedScale;
      }
    }
    if (this.armillaryAnim.ecliptic) {
      if (this.ephemerisTarget) {
        this.armillaryAnim.ecliptic.rotation.y = THREE.MathUtils.damp(
          this.armillaryAnim.ecliptic.rotation.y, this.ephemerisTarget.ecRad, 3.2, dt
        );
      } else {
        this.armillaryAnim.ecliptic.rotation.y -= dt * 0.055 * speedScale;
      }
    }
    if (this.armillaryAnim.planetary) {
      this.armillaryAnim.planetary.rotation.y += dt * 0.095 * speedScale;
      this.armillaryAnim.planetary.rotation.x = Math.sin(elapsedSec * 0.14) * 0.22 * speedScale;
    }
    if (this.armillaryAnim.core) {
      this.armillaryAnim.core.rotation.y -= dt * 0.12 * speedScale;
    }
    if (this.armillaryShadowDecal && !reducedMotion) {
      this.armillaryShadowDecal.rotation.z = elapsedSec * 0.022;
    }

    if (this.shaftDust && !reducedMotion) this.shaftDust.material.uniforms.clockSec.value=elapsedSec;
    if (this.galleryDust && !reducedMotion) this.galleryDust.material.uniforms.clockSec.value=elapsedSec;
    if (this.skyMesh && !reducedMotion) {
      this.skyMesh.rotation.y += dt * .000073;
    }

    // Celestial Cinema auto-dimming & playback lifecycle
    const inCinema = visitorPos.x < -18.2 && Math.abs(visitorPos.z) < 6.0;
    if (inCinema !== this.cinemaState.inRoom) {
      this.cinemaState.inRoom = inCinema;
      if (this.cinemaState.videoElement) {
        if (inCinema && this.cinemaState.playing) {
          this.cinemaState.videoElement.play().catch(() => {});
        } else {
          this.cinemaState.videoElement.pause();
        }
      }
    }

    const targetDim = inCinema && this.cinemaState.playing ? 0.18 : 1.0;
    this.cinemaState.dimFactor += (targetDim - this.cinemaState.dimFactor) * Math.min(1, dt * 2.4);
    if (this.cinemaState.cinemaAnchor) {
      this.cinemaState.cinemaAnchor.currentIntensity = this.cinemaState.cinemaAnchor.intensity * this.cinemaState.dimFactor;
    }
    if (this.cinemaState.screenAnchor) {
      this.cinemaState.screenAnchor.currentIntensity = inCinema && this.cinemaState.playing ? 2.2 : 0.35;
    }
    if (inCinema && this.cinemaState.playing && this.cinemaState.filmCtx) {
      this.renderCinemaFilmFrame(reducedMotion ? 0 : elapsedSec);
    }

    this._updateLightPools(visitorPos, dt);
  }
}
