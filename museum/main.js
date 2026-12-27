import { bindGalleryGuide } from './gallery-guide.js?v=gallery5';
import { bindFrescoBook } from './fresco.js?v=vault2';
import { bindEphemerisDialog } from './ephemeris.js';
import { applyCircadianPreset } from './nocturne.js';
/**
 * ASTRA — MUSEUM OF ETERNITY
 * Main Real-Time Rendering Pipeline, Lighting Direction, Post-Processing & UI Orchestrator (`main.js`)
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { loadCuratorialCollection } from './curator-data.js';
import { MuseumMaterialLibrary } from './materials.js?v=vault2';
import { MuseumArchitectureBuilder } from './architecture.js?v=vault2';
import { MuseumSpatialController } from './controls.js?v=vault2';
import { HALL_ZONES } from './collision.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeExtUrl = (u) => { try { const p = new URL(String(u)); return (p.protocol === 'https:' || p.protocol === 'http:') ? p.href : ''; } catch { return ''; } };

const urlParams = new URLSearchParams(location.search);
const isMobileDevice = matchMedia('(max-width: 820px), (hover: none) and (pointer: coarse)').matches;
const initialQuality = urlParams.get('quality') || (isMobileDevice ? 'eco' : 'balanced');
const initialCircadian = urlParams.get('light') || 'nocturne';
const initialWhitebox = urlParams.get('whitebox') === '1';

class AstraMuseumApp {
  constructor() {
    this.qualityMode = ['auto', 'eco', 'balanced', 'high', 'photo'].includes(initialQuality) ? initialQuality : 'balanced';
    this.quality = this.qualityMode === 'auto' ? (isMobileDevice ? 'eco' : 'balanced') : this.qualityMode;
    this.circadianMode = ['auto', 'nocturne', 'dawn', 'dusk'].includes(initialCircadian) ? initialCircadian : 'nocturne';
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.whitebox = initialWhitebox;
    this.photoMode = false;
    this.idleTimer = null;
    this.pausedByHidden = false;

    // Honest real-time telemetry (properly preserved across EffectComposer passes!)
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.measuredFps = 60;
    this.frameTimeMs = 16.6;
    this.lastSceneDrawCalls = 0;
    this.lastTotalDrawCalls = 0;
    this.lastTriangles = 0;

    this.activeAlbumIndex = 0;
    this.currentDescriptor = null;
    this.curatorialData = null;
  }

  async init() {
    const container = $('#viewport');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: this.quality !== 'eco',
        powerPreference: 'high-performance',
        stencil: false
      });
    } catch {
      $('#curtain').hidden = true;
      $('#webgl-fallback').hidden = false;
      return;
    }

    this.renderer = renderer;
    this.renderer.info.autoReset = false; // Capture exact 3D scene draw calls before post-processing!
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x253956);
    // Subtle Turner/Robert aerial perspective (gentle density so library & far gallery remain crisp)
    this.scene.fog = new THREE.FogExp2(0x253956, 0.010);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.14, 650);

    this._setLoadingProgress(0.08, '正在校准 PBR 石材、胡桃木与星图纹理…');
    this.matLib = new MuseumMaterialLibrary(this.renderer);
    await this.matLib.loadAll((p) => {
      this._setLoadingProgress(0.08 + p * 0.34, '正在烘焙大理石法线与银河天球贴图…');
    }, this.quality === 'high' || this.quality === 'photo');

    this._setupEnvironmentAndLighting();
    applyCircadianPreset(this.circadianMode, this.scene);

    this._setLoadingProgress(0.45, '正在读取公开馆藏与手记档案…');
    this.curatorialData = await loadCuratorialCollection();

    this.arch = new MuseumArchitectureBuilder(this.scene, this.matLib, this.quality);
    await this.arch.buildAll(this.curatorialData, (p) => {
      this._setLoadingProgress(0.48 + p * 0.46, '正在砌筑科林斯柱廊、星穹拱肋与永恒天球仪…');
    });

    if (this.whitebox) {
      this._applyWhiteboxEnvironment(true);
      $('#toggle-whitebox').setAttribute('aria-pressed', 'true');
      $('#toggle-whitebox').textContent = '开启';
    }

    this._setupPostProcessing();
    this.applyQualityPreset(this.quality);

    this.controller = new MuseumSpatialController(this.camera, this.renderer.domElement, this.arch, {
      reducedMotion: this.reducedMotion,
      onHallChange: (hall) => this._updateHallUI(hall),
      onSelectInteractable: (desc) => this._handleInteractableSelected(desc),
      onProximityChange: (desc) => this._updateProximityPill(desc),
      onTourStep: (info) => this._updateTourBanner(info),
      onUserActivity: () => this._pokeIdleTimer()
    });

    this.openFresco = bindFrescoBook();
    this.ephemeris = bindEphemerisDialog({
      onSelectEpoch: (epoch) => {
        this.arch.ephemerisTarget = {
          ecRad: THREE.MathUtils.degToRad(epoch.eclipticDeg),
          eqRad: THREE.MathUtils.degToRad(epoch.equatorialDeg)
        };
      },
      onJumpWork: (workId) => {
        const node = this.arch.exhibitNodes.find((n) => n.work.id === workId);
        if (node) {
          if (this.controller.currentHall.id !== 'gallery') this.controller.teleportToHall('gallery', true);
          this.controller.focusOnItem(node);
        }
      }
    });
    $('#btn-ephemeris').onclick = () => this.ephemeris.open();
    this.galleryGuide = bindGalleryGuide({
      exhibits: this.arch.exhibitNodes,
      essays: this.curatorialData.essays,
      focus: exhibit => {
        if (this.controller.currentHall.id !== 'gallery') {
          this.controller.teleportToHall('gallery', true);
        }
        this.controller.focusOnItem(exhibit);
      },
      onExit: () => this._pokeIdleTimer()
    });
    this._bindUIControls();
    this._bindResize();
    this._exposeInspectionAPI();

    this._setLoadingProgress(1.0, '永恒之门已开启');
    setTimeout(() => {
      $('#curtain').classList.add('loaded');
      const linkedWork = this.arch.exhibitNodes.find(node => node.work.id === urlParams.get('work'));
      const startHall = linkedWork ? 'gallery' : urlParams.get('hall');
      if (startHall && HALL_ZONES[startHall]) {
        this.controller.teleportToHall(startHall, true, startHall === 'atrium' && urlParams.get('view') === 'zenith');
      } else if (urlParams.get('noIntro') === '1' || this.whitebox) {
        this.controller.teleportToHall('threshold', true);
      } else {
        $('#btn-skip-intro').hidden = false;
        this.controller.playEntranceIntro();
      }
      if (urlParams.has('z') || urlParams.has('pitch') || urlParams.has('yaw')) {
        const px = Number(urlParams.get('x') ?? this.controller.pos.x);
        const py = Number(urlParams.get('y') ?? this.controller.eyeY);
        const pz = Number(urlParams.get('z') ?? this.controller.pos.z);
        const yawD = Number(urlParams.get('yaw') ?? THREE.MathUtils.radToDeg(this.controller.yaw));
        const pitchD = Number(urlParams.get('pitch') ?? THREE.MathUtils.radToDeg(this.controller.pitch));
        window.__astraMuseum.setPose(px, py, pz, yawD, pitchD);
      }
      if (linkedWork) {
        const resumed = urlParams.get('tour') === 'light' && this.galleryGuide.resume(linkedWork);
        if (!resumed) this.controller.focusOnItem(linkedWork);
      } else if (urlParams.has('focus')) {
        window.__astraMuseum.focusExhibit(Number(urlParams.get('focus')));
      }
      if (urlParams.get('photo') === '1') {
        window.__astraMuseum.setPhotoMode(true);
      }
    }, 200);

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.renderer.setAnimationLoop(() => this._tick());
  }

  _setLoadingProgress(ratio, text) {
    const bar = $('#loading-bar');
    const stage = $('#loading-stage');
    if (bar) bar.style.width = `${Math.round(Math.max(0.05, Math.min(1, ratio)) * 100)}%`;
    if (stage && text) stage.textContent = text;
  }

  _setupEnvironmentAndLighting() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    // Balanced Architectural PMREM: cool cosmic sky above + neutral warm limestone bounce below (zero mustard ceiling stain!)
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(40, 32, 20),
      new THREE.MeshBasicMaterial({
        map: this.matLib.textures.cosmos_panorama,
        side: THREE.BackSide
      })
    );
    envScene.add(envSky);

    const floorBounce = new THREE.Mesh(
      new THREE.CircleGeometry(28, 24),
      new THREE.MeshBasicMaterial({ color: 0x5c5348, side: THREE.DoubleSide })
    );
    floorBounce.rotation.x = -Math.PI * 0.5;
    floorBounce.position.y = -12;
    envScene.add(floorBounce);

    const zenGlow = new THREE.Mesh(
      new THREE.CircleGeometry(8.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x8fb2d8, side: THREE.DoubleSide })
    );
    zenGlow.rotation.x = Math.PI * 0.5;
    zenGlow.position.y = 28;
    zenGlow.material.color.multiplyScalar(5);
    envScene.add(zenGlow);

    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const sconceCard = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 2.4),
        new THREE.MeshBasicMaterial({ color: 0xf4cfa0, side: THREE.DoubleSide })
      );
      sconceCard.position.set(Math.sin(a) * 22, 1.5, Math.cos(a) * 22);
      sconceCard.lookAt(0, 1.5, 0);
      sconceCard.material.color.multiplyScalar(5);
      envScene.add(sconceCard);
    }

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();

    // 1. Balanced Celestial Hemisphere Fill (neutral travertine ground bounce `0x976e60` -> crisp ivory ceilings!)
    this.hemiLight = new THREE.HemisphereLight(0x86afff, 0x976e60, 0.43);
    this.hemiLight.position.set(0, 35, 0);
    this.scene.add(this.hemiLight);

    // 2. Primary Celestial Directional Starlight covering the full 124m museum axis (`+48m` to `-76m`)!
    this.starDirLight = new THREE.DirectionalLight(0xb7d5ff, 1.08);
    this.starDirLight.position.set(17.64, 90, -30.2);
    this.starDirLight.target.position.set(0, 0, -14);
    this.scene.add(this.starDirLight.target);
    this.starDirLight.castShadow = true;
    this.starDirLight.shadow.camera.left = -34;
    this.starDirLight.shadow.camera.right = 34;
    this.starDirLight.shadow.camera.top = 66;
    this.starDirLight.shadow.camera.bottom = -64;
    this.starDirLight.shadow.camera.near = 4;
    this.starDirLight.shadow.camera.far = 135;
    this.starDirLight.shadow.bias = -0.0005;
    this.starDirLight.shadow.normalBias = 0.024;
    this.scene.add(this.starDirLight);
  }

  _applyWhiteboxEnvironment(enabled) {
    this.whitebox = !!enabled;
    this.matLib.setWhiteboxMode(this.arch.root, this.whitebox);
    this.arch.cosmosGroup.visible = !this.whitebox;
    if (this.whitebox) {
      this.scene.background.setHex(0xd6d2c9);
      this.scene.fog.color.setHex(0xd6d2c9);
      this.hemiLight.color.setHex(0xf4f6f8);
      this.hemiLight.groundColor.setHex(0xbab4aa);
      this.hemiLight.intensity = 1.05;
    } else {
      applyCircadianPreset(this.circadianMode, this.scene);
      this.hemiLight.color.setHex(0x86afff);
      this.hemiLight.groundColor.setHex(0x976e60);
      this.hemiLight.intensity = 0.43;
    }
  }

  _setupPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);

    // Hook RenderPass to capture true 3D scene + shadow draw calls before Bloom/Output fullscreen quads!
    const origRender = this.renderPass.render.bind(this.renderPass);
    this.renderPass.render = (...args) => {
      origRender(...args);
      this.lastSceneDrawCalls = this.renderer.info.render.calls;
      this.lastTriangles = this.renderer.info.render.triangles;
    };
    this.composer.addPass(this.renderPass);

    // Selective HDR Bloom: threshold = 1.12 (> 1.0!) so ONLY HDR emissive lamp cores & star-core glow!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.32,
      0.52,
      1.12
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  applyQualityPreset(preset) {
    this.qualityMode = preset;
    const effective = preset === 'auto' ? (isMobileDevice ? 'eco' : 'balanced') : preset;
    this.quality = effective;
    const dpr = window.devicePixelRatio || 1;

    if (effective === 'photo') {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.starDirLight.castShadow = true;
      this.starDirLight.shadow.mapSize.set(2048, 2048);
      this.bloomPass.enabled = true;
      this.useComposer = true;
      this.matLib?.ensure6KSky(this.arch?.skyMesh);
    } else if (effective === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.starDirLight.castShadow = true;
      this.starDirLight.shadow.mapSize.set(2048, 2048);
      this.bloomPass.enabled = true;
      this.useComposer = true;
      this.matLib?.ensure6KSky(this.arch?.skyMesh);
    } else if (effective === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.starDirLight.castShadow = true;
      this.starDirLight.shadow.mapSize.set(1536, 1536);
      this.bloomPass.enabled = true;
      this.useComposer = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.starDirLight.castShadow = false;
      this.bloomPass.enabled = false;
      this.useComposer = false;
    }

    if (this.starDirLight.shadow.map) {
      this.starDirLight.shadow.map.dispose();
      this.starDirLight.shadow.map = null;
    }

    const activeDpr = this.renderer.getPixelRatio();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer?.setPixelRatio(activeDpr);
    this.composer?.setSize(window.innerWidth, window.innerHeight);

    const labels = { auto: '自动', eco: '节能', balanced: '标准', high: '精致', photo: '摄影' };
    $('#quality-label').textContent = labels[preset] || '标准';
    $$('[data-quality]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.quality === preset)));
  }

  // ==========================================================================
  // Spatial UI Event Wiring
  // ==========================================================================

  _bindUIControls() {
    this._pokeIdleTimer();

    $$('#hall-strip button[data-hall]').forEach((btn) => {
      btn.onclick = () => this.controller.teleportToHall(btn.dataset.hall);
    });

    $('#btn-fold-bottom').onclick = () => {
      $('#hud-bottom').classList.toggle('folded');
    };

    $('#btn-skip-intro').onclick = () => {
      this.controller.skipIntro();
      $('#btn-skip-intro').hidden = true;
    };

    $('#proximity-pill').onclick = () => {
      if (this.controller.proximityItem) {
        this.controller.focusOnItem(this.controller.proximityItem);
      }
    };

    $('#btn-tour').onclick = () => {
      if (this.controller.mode === 'tour') this.controller.stopGuidedTour();
      else this.controller.startGuidedTour();
    };
    $('#btn-stop-tour').onclick = () => this.controller.stopGuidedTour();

    const toggleMap = (force) => {
      const panel = $('#minimap-panel');
      const next = typeof force === 'boolean' ? force : panel.hidden;
      panel.hidden = !next;
      if (next) $('#settings-panel').hidden = true;
      $('#btn-map').setAttribute('aria-expanded', String(next));
      $('#btn-settings').setAttribute('aria-expanded', 'false');
    };
    $('#btn-map').onclick = () => toggleMap();
    $('#btn-close-map').onclick = () => toggleMap(false);

    $$('#minimap-svg [data-tp]').forEach((el) => {
      el.addEventListener('click', () => {
        this.controller.teleportToHall(el.dataset.tp);
        toggleMap(false);
      });
    });

    const toggleSettings = (force) => {
      const panel = $('#settings-panel');
      const next = typeof force === 'boolean' ? force : panel.hidden;
      panel.hidden = !next;
      if (next) $('#minimap-panel').hidden = true;
      $('#btn-settings').setAttribute('aria-expanded', String(next));
      $('#btn-map').setAttribute('aria-expanded', 'false');
    };
    $('#btn-settings').onclick = () => toggleSettings();
    $('#btn-close-settings').onclick = () => toggleSettings(false);

    $$('[data-quality]').forEach((btn) => {
      btn.onclick = () => this.applyQualityPreset(btn.dataset.quality);
    });
    $$('[data-circadian]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.circadian === this.circadianMode));
      btn.onclick = () => {
        this.circadianMode = btn.dataset.circadian;
        applyCircadianPreset(this.circadianMode, this.scene);
        $$('[data-circadian]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      };
    });
    document.addEventListener('visibilitychange', () => {
      this.pausedByHidden = document.hidden;
      if (document.hidden && this.arch?.cinemaState?.videoElement) {
        this.arch.cinemaState.videoElement.pause();
      }
    });
    window.addEventListener('pagehide', (e) => {
      this.arch?.cinemaState?.videoElement?.pause();
      if (!e.persisted) this.dispose();
    });

    const skyToggle = $('#toggle-sky');
    if (this.matLib.fallbackSky) {
      $('#sky-credit').hidden = true;
      skyToggle.parentElement.hidden = true;
      $('.sky-source').textContent = '摄影全景未能加载，正在显示备用星图。';
    }
    const photographicSky = (enabled) => {
      this.arch.distantPlanet.visible = !enabled;
      this.arch.skyMesh.material.uniforms.guide.value = enabled ? 0 : 1;
      skyToggle.setAttribute('aria-pressed', String(enabled));
      skyToggle.textContent = enabled ? '开启' : '关闭';
    };
    photographicSky(urlParams.get('sky') === 'photo');
    skyToggle.onclick = () => photographicSky(this.arch.distantPlanet.visible);

    const rmBtn = $('#toggle-reduced-motion');
    rmBtn.setAttribute('aria-pressed', String(this.reducedMotion));
    rmBtn.textContent = this.reducedMotion ? '开启' : '关闭';
    rmBtn.onclick = () => {
      this.reducedMotion = !this.reducedMotion;
      this.controller.reducedMotion = this.reducedMotion;
      rmBtn.setAttribute('aria-pressed', String(this.reducedMotion));
      rmBtn.textContent = this.reducedMotion ? '开启' : '关闭';
    };

    const wbBtn = $('#toggle-whitebox');
    wbBtn.onclick = () => {
      this._applyWhiteboxEnvironment(!this.whitebox);
      wbBtn.setAttribute('aria-pressed', String(this.whitebox));
      wbBtn.textContent = this.whitebox ? '开启' : '关闭';
    };

    $('#btn-zenith').onclick = () => this.controller.teleportToHall('atrium', false, true);
    $('#btn-reset').onclick = () => this.controller.teleportToHall(this.controller.currentHall.id);
    $('#btn-mobile-reset')?.addEventListener('click', () => {
      $('#btn-reset').click();
      toggleSettings(false);
    });

    const togglePhotoMode = (force) => {
      this.photoMode = typeof force === 'boolean' ? force : !this.photoMode;
      document.body.classList.toggle('photo-mode', this.photoMode);
      $('#btn-exit-photo').hidden = !this.photoMode;
    };
    $('#btn-photo').onclick = () => togglePhotoMode(true);
    $('#btn-exit-photo').onclick = () => togglePhotoMode(false);

    $('#btn-fullscreen').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.();
    };

    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && this.photoMode && !$('#archive-modal').open) {
        togglePhotoMode(false);
        return;
      }
      if (e.code === 'Space' && this.controller.mode === 'intro') {
        e.preventDefault();
        this.controller.skipIntro();
        $('#btn-skip-intro').hidden = true;
      }
      if (e.key === 'm' || e.key === 'M') toggleMap();
      if (e.key === 'g' || e.key === 'G') $('#btn-tour').click();
      if (e.key === 'h' || e.key === 'H') togglePhotoMode();
      if (e.key === 'r' || e.key === 'R') $('#btn-reset').click();
      if (e.key === 'f' || e.key === 'F') $('#btn-fullscreen').click();
    });

    $('#btn-close-placard').onclick = () => this.controller.exitFocus();
    $('#btn-close-modal').onclick = () => $('#archive-modal').close();
    $('#archive-modal').addEventListener('keydown', e => e.stopPropagation());
    $('#archive-modal').addEventListener('click', (e) => {
      if (e.target === $('#archive-modal')) $('#archive-modal').close();
    });

    $('#album-prev').onclick = () => this._switchAlbumPlate(-1);
    $('#album-next').onclick = () => this._switchAlbumPlate(1);
    $('#btn-open-original').onclick = () => this._openOriginalModal();
    $('#btn-open-essay').onclick = () => this._openEssayModal();

    this._bindTouchJoystick();
  }

  _bindTouchJoystick() {
    const pad = $('#touch-pad');
    const knob = $('#touch-knob');
    let activeId = null;
    const maxR = 28;

    const updateStick = (clientX, clientY) => {
      const rect = pad.querySelector('.touch-ring').getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      this.controller.joyVec.x = dx / maxR;
      this.controller.joyVec.y = dy / maxR;
      this.controller.walkTarget = null;
    };

    pad.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      activeId = e.pointerId;
      try { pad.setPointerCapture(e.pointerId); } catch {}
      updateStick(e.clientX, e.clientY);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.stopPropagation();
      updateStick(e.clientX, e.clientY);
    });
    const reset = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'none';
      this.controller.joyVec.x = 0;
      this.controller.joyVec.y = 0;
    };
    pad.addEventListener('pointerup', reset);
    pad.addEventListener('pointercancel', reset);
  }

  _pokeIdleTimer() {
    document.body.classList.remove('ui-idle');
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.controller?.mode === 'roam' && $('#minimap-panel').hidden && $('#settings-panel').hidden) {
        document.body.classList.add('ui-idle');
      }
    }, 4500);
  }

  _updateHallUI(hall) {
    $('#hall-roman').textContent = hall.roman;
    $('#hall-zh').textContent = hall.zh;
    $('#hall-en').textContent = hall.en;
    $$('#hall-strip button[data-hall]').forEach((b) => {
      if (b.dataset.hall === hall.id) {
        b.setAttribute('aria-current', 'true');
        b.scrollIntoView({ behavior: this.reducedMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
      } else {
        b.removeAttribute('aria-current');
      }
    });
  }

  _updateProximityPill(desc) {
    const pill = $('#proximity-pill');
    if (!desc || this.controller.mode !== 'roam') {
      pill.hidden = true;
      return;
    }
    if (desc.type === 'artwork') {
      $('#prox-roman').textContent = desc.roman;
      $('#prox-title').textContent = `《${desc.work.title}》`;
    } else if (desc.type === 'folio') {
      $('#prox-roman').textContent = `VOL.${desc.roman}`;
      $('#prox-title').textContent = `《${desc.essay.title}》`;
    } else if (desc.type === 'telescope') {
      $('#prox-roman').textContent = 'OBS';
      $('#prox-title').textContent = desc.title;
    }
    pill.hidden = false;
  }

  _updateTourBanner(info) {
    const banner = $('#tour-banner');
    document.body.classList.toggle('tour-mode', !!info.active);
    $('#btn-tour').setAttribute('aria-pressed', String(!!info.active));
    if (!info.active) {
      banner.hidden = true;
      return;
    }
    $('#proximity-pill').hidden = true;
    $('#tour-step').textContent = `${String(info.index).padStart(2, '0')} / ${String(info.total).padStart(2, '0')}`;
    $('#tour-title').textContent = info.title;
    $('#tour-caption').textContent = info.caption;
    banner.hidden = false;
  }

  _handleInteractableSelected(desc) {
    if (desc?.type === 'fresco') {
      if (!this.whitebox && !this.photoMode) this.openFresco(desc.index);
      return;
    }
    if (desc?.type === 'ephemeris') {
      if (!this.whitebox && !this.photoMode) this.ephemeris.open();
      return;
    }
    this.galleryGuide?.update(desc);
    const drawer = $('#placard-drawer');
    this.currentDescriptor = desc;
    this.activeAlbumIndex = 0;
    document.body.classList.toggle('focus-mode', !!(desc && desc.type !== 'cinema'));

    if (!desc) {
      drawer.hidden = true;
      return;
    }

    if (desc.type === 'cinema') {
      $('#prox-roman').textContent = this.arch.cinemaState.playing ? '放映中' : '已暂停';
      $('#prox-title').textContent = desc.title;
      $('#proximity-pill').hidden = false;
      return;
    }

    $('#proximity-pill').hidden = true;

    if (desc.type === 'artwork') {
      const w = desc.work;
      $('#placard-roman').textContent = desc.roman;
      $('#placard-date').textContent = w.date;
      $('#placard-title').textContent = w.title;
      $('#placard-sub').textContent = w.subtitle || w.credit || '';
      $('#placard-body').textContent = w.body;
      $('#placard-medium').textContent = `${w.medium || '典藏图版'}  ·  ${w.credit || 'Astra'}`;

      const hasAlbum = w.files.length > 1;
      $('#placard-album-nav').hidden = !hasAlbum;
      if (hasAlbum) {
        $('#album-count').textContent = `1 / ${w.files.length}`;
      }

      $('#btn-open-original').hidden = false;
      $('#btn-open-original').textContent = '查看高清原图';

      const matchingEssay = this.curatorialData.essays.find((e) => e.slug === w.slug);
      this.linkedEssay = matchingEssay || null;
      const essayBtn = $('#btn-open-essay');
      essayBtn.hidden = !matchingEssay;
      if (matchingEssay) {
        essayBtn.textContent = '阅读相关手记 →';
        essayBtn.title = `阅读关联手记：《${matchingEssay.title}》`;
      }
    } else if (desc.type === 'folio') {
      const es = desc.essay;
      $('#placard-roman').textContent = `VOL.${es.roman}`;
      $('#placard-date').textContent = `${es.category}  ·  ${es.date}`;
      $('#placard-title').textContent = es.title;
      $('#placard-sub').textContent = 'Archive of Time · 时间档案馆馆藏手记原卷';
      const firstParas = es.body.split('\n').filter((l) => l && !l.startsWith('##')).slice(0, 2).join('\n');
      $('#placard-body').textContent = firstParas;
      $('#placard-medium').textContent = '星野手记 · 纸本典藏装帧';
      $('#placard-album-nav').hidden = true;
      $('#btn-open-original').hidden = true;
      this.linkedEssay = es;
      $('#btn-open-essay').hidden = false;
      $('#btn-open-essay').textContent = '展开全文阅读 →';
    } else if (desc.type === 'telescope') {
      $('#placard-roman').textContent = 'OBS';
      $('#placard-date').textContent = 'Observatory Terrace · 北纬深空视界';
      $('#placard-title').textContent = desc.title;
      $('#placard-sub').textContent = desc.subtitle;
      $('#placard-body').textContent = desc.body;
      $('#placard-medium').textContent = '物镜口径 180mm · 焦比 f/12 · 船底座与银河暗尘带视场';
      $('#placard-album-nav').hidden = true;
      $('#btn-open-original').hidden = false;
      $('#btn-open-original').textContent = '目镜深空视场 (宇宙悬崖)';
      this.linkedEssay = this.curatorialData.essays.find((e) => e.slug === '2026-11-26') || null;
      $('#btn-open-essay').hidden = !this.linkedEssay;
      if (this.linkedEssay) $('#btn-open-essay').textContent = '阅读相关手记 →';
    }

    drawer.hidden = false;
  }

  _switchAlbumPlate(delta) {
    const desc = this.currentDescriptor;
    if (!desc || desc.type !== 'artwork' || desc.work.files.length < 2) return;
    const count = desc.work.files.length;
    this.activeAlbumIndex = (this.activeAlbumIndex + delta + count) % count;
    $('#album-count').textContent = `${this.activeAlbumIndex + 1} / ${count}`;

    const nextUrl = desc.work.files[this.activeAlbumIndex];
    new THREE.TextureLoader().load(nextUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.matLib.maxAniso;
      const oldMap = desc.canvasMat.map;
      desc.canvasMat.map = tex;
      desc.canvasMat.emissiveMap = tex;
      desc.canvasMat.needsUpdate = true;
      if (oldMap && oldMap !== tex) oldMap.dispose();
    });
  }

  _openOriginalModal() {
    const desc = this.currentDescriptor;
    if (!desc) return;
    const modal = $('#archive-modal');
    modal.classList.add('dark-plate');
    const src = desc.type === 'telescope'
      ? '../carina.jpg'
      : desc.work.files[this.activeAlbumIndex] || desc.work.files[0];
    const title = desc.type === 'telescope' ? '船底座星云 · 宇宙悬崖 (望远镜深空视场)' : desc.work.title;
    const credit = desc.type === 'telescope' ? 'JWST NIRCam · NASA / ESA / CSA / STScI' : (desc.work.credit || '');

    const safeSrc = escHtml(src);
    const safeTitle = escHtml(title);
    const safeCredit = escHtml(credit);
    const extUrl = desc.work?.sourceUrl ? safeExtUrl(desc.work.sourceUrl) : '';
    $('#modal-kicker').textContent = 'ORIGINAL ARCHIVAL PLATE · 原图检视';
    $('#modal-content').innerHTML = `
      <img class="plate-full" src="${safeSrc}" alt="${safeTitle}">
      <h2 class="essay-title" id="modal-heading">${safeTitle}</h2>
      <p style="color:#b7c2cb;font-size:13.5px;margin:0">${safeCredit}${extUrl ? ` · <a href="${escHtml(extUrl)}" target="_blank" rel="noopener noreferrer" style="color:#dfc08c;border-bottom:1px dotted">查看原始天文档案 ↗</a>` : ''}</p>
    `;
    if (desc.work?.id === '1' && src === '../1.jpg') {
      const content = $('#modal-content');
      const image = content.querySelector('.plate-full');
      const spotlight = document.createElement('div');
      spotlight.className = 'plate-observation';
      image.before(spotlight);
      const point = document.createElement('span');
      point.className = 'plate-observation-point';
      point.setAttribute('aria-hidden', 'true');
      point.hidden = true;
      spotlight.append(image, point);

      const observation = document.createElement('button');
      observation.type = 'button';
      observation.className = 'btn-ghost';
      observation.textContent = '标出大气薄边';
      observation.setAttribute('aria-pressed', 'false');
      observation.setAttribute('aria-controls', 'plate-observation-note');

      const note = document.createElement('p');
      note.id = 'plate-observation-note';
      note.textContent = '从金环标出的位置沿着弧线往左看。发亮的是一层很薄的大气，大片暗面靠这条边才显出体积。';
      note.hidden = true;

      observation.onclick = () => {
        const show = point.hidden;
        point.hidden = !show;
        note.hidden = !show;
        observation.setAttribute('aria-pressed', String(show));
      };
      content.append(observation, note);
    }
    modal.showModal();
  }

  _openEssayModal() {
    const es = this.linkedEssay;
    if (!es) return;
    const modal = $('#archive-modal');
    modal.classList.remove('dark-plate');
    $('#modal-kicker').textContent = `ASTRA JOURNAL  ·  ${es.category}  ·  ${es.date}`;
    const safeSlug = encodeURIComponent(String(es.slug || ''));
    $('#modal-content').innerHTML = `
      <h2 class="essay-title" id="modal-heading">${escHtml(es.title)}</h2>
      <img class="plate-full" src="${escHtml(es.cover)}" alt="" style="max-height:300px;border-radius:3px">
      <div class="essay-body">${es.html}</div>
      <div style="margin-top:28px;padding-top:18px;border-top:1px solid rgba(32,53,57,0.16);display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:13px;color:#65716f">星野手记 · 时间档案馆直读</span>
        <a href="../#post/${safeSlug}" style="color:#98522c;font-size:14px;border-bottom:1px solid">在主博客阅读室中打开 ↗</a>
      </div>
    `;
    if (this.galleryGuide.contains(this.currentDescriptor)) {
      const link = modal.querySelector('a[href^="../#post/"]');
      const params = new URLSearchParams({ tour: 'light', work: this.currentDescriptor.work.id });
      link.href = '../?' + params + '#post/' + encodeURIComponent(es.slug);
    }
    modal.showModal();
    modal.scrollTop = 0;
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      this.controller.updateCameraFOV();
      const activeDpr = this.renderer.getPixelRatio();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer?.setPixelRatio(activeDpr);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _exposeInspectionAPI() {
    window.__astraMuseum = {
      app: this,
      teleport: (hallId) => this.controller.teleportToHall(hallId, true),
      setPose: (x, eyeY, z, yawDeg = 0, pitchDeg = 0) => {
        this.controller.skipIntro();
        if (this.controller.mode === 'focus') this.controller.exitFocus();
        this.controller.tween = null;
        this.controller.mode = 'roam';
        this.controller.pos = { x, floorY: eyeY - 1.65, z };
        this.controller.eyeY = eyeY;
        this.controller.yaw = THREE.MathUtils.degToRad(yawDeg);
        this.controller.pitch = THREE.MathUtils.degToRad(pitchDeg);
        this.controller._syncCameraFromRoam();
        this.controller._checkHallTransition();
      },
      setWhitebox: (on) => this._applyWhiteboxEnvironment(!!on),
      setPhotoMode: (on) => {
        this.photoMode = !!on;
        document.body.classList.toggle('photo-mode', this.photoMode);
        $('#btn-exit-photo').hidden = !this.photoMode;
      },
      focusExhibit: (index) => {
        const node = this.arch.exhibitNodes[index];
        if (node) this.controller.focusOnItem(node);
      },
      getMetrics: () => ({
        fps: Math.round(this.measuredFps),
        frameTimeMs: Number(this.frameTimeMs.toFixed(2)),
        drawCalls: this.lastSceneDrawCalls,
        totalDrawCalls: this.lastTotalDrawCalls,
        triangles: this.lastTriangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        quality: this.quality,
        whitebox: this.whitebox,
        hall: this.controller.currentHall.id,
        exhibitCount: this.arch.exhibitNodes.length,
        folioCount: this.arch.folioNodes.length,
        pose: {
          x: Number(this.camera.position.x.toFixed(2)),
          y: Number(this.camera.position.y.toFixed(2)),
          z: Number(this.camera.position.z.toFixed(2))
        }
      })
    };
  }

  dispose() {
    this.renderer?.setAnimationLoop(null);
    this.scene?.traverse((obj) => {
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
      else obj.material?.dispose?.();
    });
    this.matLib?.disposeAll();
    this.composer?.dispose?.();
    this.renderer?.dispose?.();
  }

  _tick() {
    if (this.pausedByHidden) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    this.elapsed += dt;

    if (this.controller.mode !== 'intro' && !$('#btn-skip-intro').hidden) {
      $('#btn-skip-intro').hidden = true;
    }

    if (!$('#fresco-book').open && !$('#gallery-guide').open && !$('#ephemeris-dialog')?.open) this.controller.update(dt);
    const inRotunda = !this.whitebox && this.controller.mode === 'roam' && Math.hypot(this.camera.position.x, this.camera.position.z) < 17.8;
    $('#btn-fresco').hidden = !inRotunda || this.controller.pitch < 0.70;
    $('#btn-ephemeris').hidden = !inRotunda || this.controller.pitch >= 0.70;
    this.arch.update(dt, this.elapsed, this.camera.position, this.reducedMotion);

    if (!$('#minimap-panel').hidden) {
      const marker = $('#mm-player');
      const deg = -THREE.MathUtils.radToDeg(this.controller.yaw);
      marker.setAttribute('transform', `translate(${this.camera.position.x.toFixed(1)}, ${this.camera.position.z.toFixed(1)}) rotate(${deg.toFixed(1)})`);
    }

    this.renderer.info.reset();
    if (this.useComposer && !this.whitebox) {
      this.composer.render();
      this.lastTotalDrawCalls = this.renderer.info.render.calls;
    } else {
      this.renderer.render(this.scene, this.camera);
      this.lastSceneDrawCalls = this.renderer.info.render.calls;
      this.lastTotalDrawCalls = this.renderer.info.render.calls;
      this.lastTriangles = this.renderer.info.render.triangles;
    }

    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.measuredFps = this.fpsFrames / this.fpsAccum;
      this.frameTimeMs = (this.fpsAccum / this.fpsFrames) * 1000;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      if (!$('#settings-panel').hidden) {
        $('#perf-readout').textContent = `${Math.round(this.measuredFps)} FPS · ${this.lastSceneDrawCalls} Draws`;
      }
    }
  }
}

const app = new AstraMuseumApp();
app.init();
