/**
 * ASTRA — MUSEUM OF ETERNITY
 * Physically Based Material Library, Deduplicated Texture Cache, Alpha-WebP Frescoes,
 * On-Demand 6K Milky Way Upgrade & Clean WebGL Disposal (`materials.js`)
 */

import * as THREE from 'three';

export class MuseumMaterialLibrary {
  constructor(renderer) {
    this.renderer = renderer;
    this.loader = new THREE.TextureLoader();
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    this.textures = {};
    this._tileCache = new Map();
    this.materials = {};
    this.originalMaterialMap = new WeakMap();
    this.originalInstColorMap = new WeakMap();
    this.isWhitebox = false;
    this._sky6kLoaded = false;

    this.whiteboxClay = new THREE.MeshStandardMaterial({
      name: 'ArchitecturalMaquetteClay',
      color: 0xe6e0d6,
      roughness: 0.84,
      metalness: 0.01,
      envMapIntensity: 0.5
    });
    this.whiteboxClayDouble = this.whiteboxClay.clone();
    this.whiteboxClayDouble.side = THREE.DoubleSide;
    this.whiteboxClayBack = this.whiteboxClay.clone();
    this.whiteboxClayBack.side = THREE.BackSide;

    this.whiteboxGlass = new THREE.MeshStandardMaterial({
      name: 'WhiteboxGlass',
      color: 0xb7cde0,
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  _loadTex(url, isSRGB) {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (tex) => {
          tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.wrapS = url.endsWith('.png') || url.endsWith('.webp') ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
          tex.wrapT = tex.wrapS;
          tex.anisotropy = this.maxAniso;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  async loadAll(onProgress, useHighSky = false) {
    const lowSky = './textures/eso0932a-3k.jpg';
    const want6k = useHighSky && this.renderer.capabilities.maxTextureSize >= 6000;

    // Frescoes: try crisp alpha WebP (~85% smaller download) first, fall back to PNG automatically
    const frescoNames = ['poets', 'observers', 'muses'];
    const pbrManifest = [
      ['limestone_albedo', './textures/limestone_albedo.jpg', true],
      ['limestone_normal', './textures/limestone_normal.jpg', false],
      ['limestone_roughness', './textures/limestone_roughness.jpg', false],

      ['carrara_albedo', './textures/carrara_albedo.jpg', true],
      ['carrara_normal', './textures/carrara_normal.jpg', false],
      ['carrara_roughness', './textures/carrara_roughness.jpg', false],

      ['medallion_albedo', './textures/star_medallion_albedo.jpg', true],
      ['medallion_normal', './textures/star_medallion_normal.jpg', false],
      ['medallion_orm', './textures/star_medallion_orm.jpg', false],

      ['walnut_albedo', './textures/walnut_albedo.jpg', true],
      ['walnut_normal', './textures/walnut_normal.jpg', false],
      ['walnut_roughness', './textures/walnut_roughness.jpg', false],

      ['parquet_albedo', './textures/parquet_albedo.jpg', true],
      ['parquet_normal', './textures/parquet_normal.jpg', false],
      ['parquet_roughness', './textures/parquet_roughness.jpg', false],

      ['burgundy_albedo', './textures/burgundy_albedo.jpg', true],
      ['burgundy_normal', './textures/burgundy_normal.jpg', false],
      ['burgundy_roughness', './textures/burgundy_roughness.jpg', false],

      ['brass_albedo', './textures/brass_albedo.jpg', true],
      ['brass_normal', './textures/brass_normal.jpg', false],
      ['brass_roughness', './textures/brass_roughness.jpg', false],

      ['cosmos_panorama', want6k ? './textures/eso0932a.jpg' : lowSky, true]
    ];

    const total = frescoNames.length + pbrManifest.length;
    let done = 0;
    const tick = () => { done++; onProgress?.(done / total); };

    await Promise.all([
      ...frescoNames.map(async (name) => {
        let tex = await this._loadTex(`./textures/${name}.webp`, true);
        if (!tex) tex = await this._loadTex(`./textures/${name}.png`, true);
        if (tex) {
          tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
          this.textures[name] = tex;
        }
        tick();
      }),
      ...pbrManifest.map(async ([key, url, isSRGB]) => {
        const tex = await this._loadTex(url, isSRGB);
        if (tex) this.textures[key] = tex;
        tick();
      })
    ]);

    if (want6k && this.textures.cosmos_panorama) this._sky6kLoaded = true;
    if (!this.textures.cosmos_panorama && want6k) {
      this.textures.cosmos_panorama = await this._loadTex(lowSky, true);
    }
    if (!this.textures.cosmos_panorama) {
      this.fallbackSky = true;
      this.textures.cosmos_panorama = await this._loadTex('./textures/cosmos_panorama.jpg', true);
    }
    if (this.textures.cosmos_panorama) {
      this.textures.cosmos_panorama.colorSpace = THREE.SRGBColorSpace;
      this.textures.cosmos_panorama.mapping = THREE.EquirectangularReflectionMapping;
      this.textures.cosmos_panorama.wrapS = THREE.RepeatWrapping;
      this.textures.cosmos_panorama.wrapT = THREE.ClampToEdgeWrapping;
    }

    this._buildMaterials();
    return this.materials;
  }

  /**
   * Loads the full 6000x3000 ESO Milky Way panorama on demand when switching into Fine / Photo mode.
   */
  async ensure6KSky(skyMesh) {
    if (this._sky6kLoaded || this.fallbackSky || this.renderer.capabilities.maxTextureSize < 6000) return false;
    const hi = await this._loadTex('./textures/eso0932a.jpg', true);
    if (!hi) return false;
    hi.colorSpace = THREE.SRGBColorSpace;
    hi.mapping = THREE.EquirectangularReflectionMapping;
    hi.wrapS = THREE.RepeatWrapping;
    hi.wrapT = THREE.ClampToEdgeWrapping;
    const old = this.textures.cosmos_panorama;
    this.textures.cosmos_panorama = hi;
    this._sky6kLoaded = true;
    if (skyMesh?.material?.uniforms?.plate) {
      skyMesh.material.uniforms.plate.value = hi;
    }
    old?.dispose();
    return true;
  }

  /**
   * Deduplicated texture repeat cache: shares underlying Image `source` & avoids redundant clones.
   */
  _tiled(key, rx, ry) {
    const base = this.textures[key];
    if (!base) return null;
    if (rx === 1 && ry === 1) return base;
    const cacheKey = `${key}:${rx}:${ry}`;
    if (this._tileCache.has(cacheKey)) return this._tileCache.get(cacheKey);
    const c = base.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    this._tileCache.set(cacheKey, c);
    return c;
  }

  _buildMaterials() {
    this.materials.limestone = new THREE.MeshStandardMaterial({
      name: 'IvoryLimestone',
      color: 0xf3eee4,
      map: this._tiled('limestone_albedo', 3, 2),
      normalMap: this._tiled('limestone_normal', 3, 2),
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: this._tiled('limestone_roughness', 3, 2),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.58
    });

    this.materials.limestoneRotunda = new THREE.MeshStandardMaterial({
      name: 'RotundaAshlarLimestone',
      color: 0xf3eee4,
      map: this._tiled('limestone_albedo', 6, 5),
      normalMap: this._tiled('limestone_normal', 6, 5),
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughnessMap: this._tiled('limestone_roughness', 6, 5),
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.55
    });

    this.materials.limestoneDrumBack = new THREE.MeshStandardMaterial({
      name: 'PantheonDrumLimestone',
      color: 0xefe9dd,
      map: this._tiled('limestone_albedo', 16, 1.6),
      normalMap: this._tiled('limestone_normal', 16, 1.6),
      normalScale: new THREE.Vector2(-0.56, 0.56),
      roughnessMap: this._tiled('limestone_roughness', 16, 1.6),
      roughness: 0.90,
      metalness: 0.0,
      side: THREE.BackSide,
      envMapIntensity: 0.55
    });

    this.materials.limestoneFine = new THREE.MeshStandardMaterial({
      name: 'CarvedLimestoneMoulding',
      color: 0xeee7da,
      map: this._tiled('limestone_albedo', 2, 2),
      normalMap: this._tiled('limestone_normal', 2, 2),
      normalScale: new THREE.Vector2(0.40, 0.40),
      roughnessMap: this._tiled('limestone_roughness', 2, 2),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.56
    });

    this.materials.limestoneFineDouble = this.materials.limestoneFine.clone();
    this.materials.limestoneFineDouble.side = THREE.DoubleSide;

    this.materials.carrara = new THREE.MeshStandardMaterial({
      name: 'WarmCarraraMarble',
      color: 0xf2ede3,
      map: this._tiled('carrara_albedo', 2, 3),
      normalMap: this._tiled('carrara_normal', 2, 3),
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this._tiled('carrara_roughness', 2, 3),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.78
    });

    this.materials.carraraDouble = this.materials.carrara.clone();
    this.materials.carraraDouble.side = THREE.DoubleSide;
    this.materials.carraraBack = this.materials.carrara.clone();
    this.materials.carraraBack.side = THREE.BackSide;

    this.materials.carraraFloor = new THREE.MeshStandardMaterial({
      name: 'PolishedCarraraFloor',
      color: 0xebe4d6,
      map: this._tiled('carrara_albedo', 6, 6),
      normalMap: this._tiled('carrara_normal', 6, 6),
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: this._tiled('carrara_roughness', 6, 6),
      roughness: 0.58,
      metalness: 0.02,
      envMapIntensity: 0.76
    });

    this.materials.carraraBorder = new THREE.MeshStandardMaterial({
      name: 'GalleryCarraraBorder',
      color: 0xe3dbd0,
      map: this._tiled('carrara_albedo', 0.6, 14),
      normalMap: this._tiled('carrara_normal', 0.6, 14),
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: this._tiled('carrara_roughness', 0.6, 14),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.46
    });

    this.materials.darkMarble = new THREE.MeshStandardMaterial({
      name: 'VerdeNeroMarble',
      color: 0x162d38,
      map: this._tiled('carrara_albedo', 2, 2),
      normalMap: this._tiled('carrara_normal', 2, 2),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.34,
      metalness: 0.02,
      envMapIntensity: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const orm = this.textures.medallion_orm;
    this.materials.starMedallion = new THREE.MeshStandardMaterial({
      name: 'OpusSectileStarMedallion',
      map: this.textures.medallion_albedo,
      normalMap: this.textures.medallion_normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      aoMap: orm,
      roughnessMap: orm,
      metalnessMap: orm,
      roughness: 1.0,
      metalness: 1.0,
      envMapIntensity: 1.18,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    this.materials.agedBrass = new THREE.MeshStandardMaterial({
      name: 'AgedPatinatedBrass',
      color: 0xc69e64,
      map: this._tiled('brass_albedo', 2, 2),
      normalMap: this._tiled('brass_normal', 2, 2),
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this._tiled('brass_roughness', 2, 2),
      roughness: 0.68,
      metalness: 0.86,
      envMapIntensity: 1.18
    });

    this.materials.darkBronze = new THREE.MeshStandardMaterial({
      name: 'ArchitecturalDarkBronze',
      color: 0x5c4832,
      map: this._tiled('brass_albedo', 3, 3),
      normalMap: this._tiled('brass_normal', 3, 3),
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.46,
      metalness: 0.82,
      envMapIntensity: 1.0
    });

    this.materials.gildedBronze = new THREE.MeshStandardMaterial({
      name: 'ClassicalGildedBronze',
      color: 0xd4b074,
      map: this._tiled('brass_albedo', 1, 1),
      normalMap: this._tiled('brass_normal', 2, 2),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.40,
      metalness: 0.88,
      envMapIntensity: 1.22
    });

    this.materials.walnut = new THREE.MeshStandardMaterial({
      name: 'EuropeanWalnut',
      color: new THREE.Color(1.48, 1.22, 0.99),
      map: this._tiled('walnut_albedo', 2, 1),
      normalMap: this._tiled('walnut_normal', 2, 1),
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this._tiled('walnut_roughness', 2, 1),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.38
    });

    this.materials.walnutDouble = this.materials.walnut.clone();
    this.materials.walnutDouble.side = THREE.DoubleSide;

    this.materials.parquetFloor = new THREE.MeshStandardMaterial({
      name: 'LouvreHerringboneParquet',
      color: new THREE.Color(1.62, 1.28, 0.98),
      map: this._tiled('parquet_albedo', 3.2, 11.5),
      normalMap: this._tiled('parquet_normal', 3.2, 11.5),
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this._tiled('parquet_roughness', 3.2, 11.5),
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.28
    });

    this.materials.burgundyWall = new THREE.MeshStandardMaterial({
      name: 'LouvreBurgundyWall',
      color: 0xffffff,
      map: this._tiled('burgundy_albedo', 4, 2),
      normalMap: this._tiled('burgundy_normal', 4, 2),
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: this._tiled('burgundy_roughness', 4, 2),
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.30
    });

    this.materials.burgundyLeather = new THREE.MeshStandardMaterial({
      name: 'TuftedBurgundyLeather',
      color: 0x52212a,
      normalMap: this._tiled('burgundy_normal', 3, 3),
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.52,
      metalness: 0.0,
      envMapIntensity: 0.28
    });

    this.materials.cinemaVelvet = new THREE.MeshStandardMaterial({
      name: 'CinemaAcousticVelvet',
      color: 0x46262e,
      normalMap: this._tiled('burgundy_normal', 3, 2),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.20
    });

    this.materials.matboard = new THREE.MeshStandardMaterial({
      name: 'ArchivalLinenMatboard',
      color: 0xf2ece0,
      normalMap: this._tiled('burgundy_normal', 3, 3),
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.32
    });

    this.materials.domeGlass = new THREE.MeshPhysicalMaterial({
      name: 'CelestialDomeGlass',
      color: 0xc2daee,
      roughness: 0.08,
      metalness: 0.06,
      reflectivity: 0.86,
      clearcoat: 0.75,
      clearcoatRoughness: 0.09,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.55
    });

    this.materials.windowGlass = new THREE.MeshBasicMaterial({
      name: 'ObservatoryWindowGlass',
      color: 0x9ec0de,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    this.materials.warmLampGlow = new THREE.MeshStandardMaterial({
      name: 'Warm2700KLampCore',
      color: 0xffeed2,
      emissive: new THREE.Color(0xffcf86),
      emissiveIntensity: 2.15,
      roughness: 0.28,
      metalness: 0.0
    });

    this.materials.amberLampShade = new THREE.MeshStandardMaterial({
      name: 'LibraryAmberBrassShade',
      color: 0x8f6b39,
      emissive: new THREE.Color(0xd99b4c),
      emissiveIntensity: 0.44,
      roughness: 0.36,
      metalness: 0.55,
      side: THREE.DoubleSide
    });

    // Sculptural gilded star core (warm golden heart without blowing out into flat white disk)
    this.materials.starCoreGlow = new THREE.MeshStandardMaterial({
      name: 'ArmillaryStarCore',
      color: 0xffe4ad,
      emissive: new THREE.Color(0xeeae52),
      emissiveIntensity: 1.48,
      roughness: 0.24,
      metalness: 0.25
    });
  }

  setWhiteboxMode(root, enabled) {
    this.isWhitebox = enabled;
    root.traverse((obj) => {
      if (obj.userData.hideInWhitebox) {
        obj.visible = !enabled;
        return;
      }
      if (!obj.isMesh || obj.userData.ignoreWhitebox) return;

      if (enabled) {
        if (!this.originalMaterialMap.has(obj)) {
          this.originalMaterialMap.set(obj, obj.material);
        }
        if (obj.isInstancedMesh && obj.instanceColor) {
          this.originalInstColorMap.set(obj, obj.instanceColor);
          obj.instanceColor = null;
        }
        const orig = this.originalMaterialMap.get(obj);
        const singleOrig = Array.isArray(orig) ? orig[0] : orig;
        if (singleOrig && singleOrig.transparent) obj.material = this.whiteboxGlass;
        else if (singleOrig && singleOrig.side === THREE.BackSide) obj.material = this.whiteboxClayBack;
        else if (singleOrig && singleOrig.side === THREE.DoubleSide) obj.material = this.whiteboxClayDouble;
        else obj.material = this.whiteboxClay;
      } else {
        if (this.originalInstColorMap.has(obj)) obj.instanceColor = this.originalInstColorMap.get(obj);
        if (this.originalMaterialMap.has(obj)) obj.material = this.originalMaterialMap.get(obj);
      }
    });
  }

  disposeAll() {
    for (const tex of Object.values(this.textures)) tex?.dispose();
    for (const tex of this._tileCache.values()) tex?.dispose();
    for (const mat of Object.values(this.materials)) mat?.dispose();
    this.whiteboxClay.dispose();
    this.whiteboxClayDouble.dispose();
    this.whiteboxClayBack.dispose();
    this.whiteboxGlass.dispose();
    this._tileCache.clear();
  }
}
