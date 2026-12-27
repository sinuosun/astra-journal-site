/**
 * ASTRA — MUSEUM OF ETERNITY
 * Spatial Camera, Inertial Locomotion, 80m Occlusion-Safe Artwork Picking & Curatorial Tour (`controls.js`)
 */

import * as THREE from 'three';
import { EYE_HEIGHT, HALL_ZONES, resolveMovement, detectCurrentHall } from './collision.js';

export class MuseumSpatialController {
  constructor(camera, domElement, archBuilder, options = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.arch = archBuilder;
    this.reducedMotion = options.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;

    const start = HALL_ZONES.threshold.spawn;
    this.pos = { x: start.x, floorY: start.y, z: start.z };
    this.eyeY = start.y + EYE_HEIGHT;
    this.vel = { x: 0, z: 0 };
    this.yaw = start.yaw;
    this.pitch = start.pitch;

    this.mode = 'roam';
    this.savedReturnPose = null;
    this.focusedItem = null;
    this.tween = null;

    this.walkTarget = null;
    this._createFloorCursor();

    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.pointerDown = false;
    this.pointerDragged = false;
    this.pointerStart = { x: 0, y: 0, t: 0 };
    this.lastPointer = { x: 0, y: 0 };
    this.activeLookPointerId = null;
    this.stepPhase = 0;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.hoveredItem = null;
    this.proximityItem = null;

    this.onHallChange = options.onHallChange || (() => {});
    this.onSelectInteractable = options.onSelectInteractable || (() => {});
    this.onProximityChange = options.onProximityChange || (() => {});
    this.onTourStep = options.onTourStep || (() => {});
    this.onUserActivity = options.onUserActivity || (() => {});

    this.currentHall = HALL_ZONES.threshold;
    this.tourIndex = 0;
    this.tourTimer = 0;
    this.tourWaypoints = [];

    this._bindEvents();
    this.updateCameraFOV();
    this._syncCameraFromRoam();
  }

  _createFloorCursor() {
    const grp = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.29, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4ddb0, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    outer.rotation.x = -Math.PI * 0.5;
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 20),
      new THREE.MeshBasicMaterial({ color: 0xf4ddb0, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
    );
    inner.rotation.x = -Math.PI * 0.5;
    grp.add(outer, inner);
    grp.visible = false;
    grp.userData.ignoreWhitebox = true;
    this.arch.scene.add(grp);
    this.floorCursor = grp;
    this.floorCursorAge = 0;
  }

  updateCameraFOV() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.baseFov = aspect < 0.85 ? 73 : aspect < 1.2 ? 67 : 62;
    this.camera.fov = this.baseFov;
    this.camera.aspect = aspect;
    this._vaultLens(this.pitch);
    this.camera.updateProjectionMatrix();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, select')) return;
      this.onUserActivity();
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE'].includes(code)) {
        this.keys.add(code);
        if (this.mode === 'intro') this.skipIntro();
        if (this.mode === 'tour') this.stopGuidedTour();
        this.walkTarget = null;
      }
      if (e.key === 'Escape') {
        if (this.mode === 'focus') this.exitFocus();
        else if (this.mode === 'tour') this.stopGuidedTour();
        else if (this.mode === 'intro') this.skipIntro();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerDown = false;
    });

    this.dom.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.onUserActivity();
      if (this.mode === 'intro') {
        this.skipIntro();
        return;
      }
      this.activeLookPointerId = e.pointerId;
      this.pointerDown = true;
      this.pointerDragged = false;
      this.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.lastPointer = { x: e.clientX, y: e.clientY };
      try { this.dom.setPointerCapture(e.pointerId); } catch {}
    });

    this.dom.addEventListener('pointermove', (e) => {
      this.onUserActivity();
      if (this.pointerDown && e.pointerId === this.activeLookPointerId) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };

        if (Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y) > 5) {
          this.pointerDragged = true;
        }

        if (this.mode === 'roam' && this.pointerDragged) {
          const sens = e.pointerType === 'touch' ? 0.0036 : 0.0025;
          this.yaw += dx * sens;
          this.pitch = Math.max(-1.12, Math.min(1.36, this.pitch + dy * sens));
        }
      } else if (e.pointerType === 'mouse' && (this.mode === 'roam' || this.mode === 'focus')) {
        this._updateHoverCursor(e.clientX, e.clientY);
      }
    });

    const endPointer = (e) => {
      if (e.pointerId !== this.activeLookPointerId) return;
      try { this.dom.releasePointerCapture(e.pointerId); } catch {}
      const wasClick = !this.pointerDragged && (performance.now() - this.pointerStart.t < 420);
      this.pointerDown = false;
      this.activeLookPointerId = null;

      if (wasClick) {
        this._handleCanvasClick(e.clientX, e.clientY);
      }
    };

    this.dom.addEventListener('pointerup', endPointer);
    this.dom.addEventListener('pointercancel', endPointer);
  }

  _setNDC(clientX, clientY) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  _isPartOfGroup(obj, targetGroup) {
    if (!targetGroup) return false;
    let cur = obj;
    while (cur) {
      if (cur === targetGroup) return true;
      cur = cur.parent;
    }
    return false;
  }

  /**
   * 80-Meter Full-Corridor Line-of-Sight Interactable Picker:
   * Hits canvas, full 3D frame proxy, plaque, library folios, cinema screen & telescope,
   * while verifying no solid masonry wall occludes the ray.
   */
  _pickInteractable(clientX, clientY, maxDist = 80.0) {
    this._setNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.arch.interactables, false);
    if (hits.length === 0) return null;

    let candidateHit = null;
    for (const h of hits) {
      if (h.distance > maxDist) break;
      const desc = h.object.userData.interactable;
      if (!desc || !h.object.visible) continue;
      if (desc.type === 'artwork' && desc.inwardNormal) {
        const toCamX = this.camera.position.x - desc.worldPos.x;
        const toCamZ = this.camera.position.z - desc.worldPos.z;
        if (toCamX * desc.inwardNormal.x + toCamZ * desc.inwardNormal.z < 0.08) continue;
      }
      candidateHit = h;
      break;
    }
    if (!candidateHit) return null;

    const desc = candidateHit.object.userData.interactable;
    const sceneHits = this.raycaster.intersectObject(this.arch.root, true);
    for (const sh of sceneHits) {
      if (sh.distance >= candidateHit.distance - 0.18) break;
      const obj = sh.object;
      if (!obj.visible || obj.userData.interactable === desc || this._isPartOfGroup(obj, desc.group)) continue;
      const mat = obj.material;
      if (!Array.isArray(mat) && mat?.transparent) continue;
      return null;
    }
    return desc;
  }

  _updateHoverCursor(clientX, clientY) {
    const desc = this._pickInteractable(clientX, clientY, 80.0);
    if (desc) {
      this.hoveredItem = desc;
      this.dom.style.cursor = 'pointer';
    } else {
      this.hoveredItem = null;
      this.dom.style.cursor = this.mode === 'focus'
        ? 'default'
        : (this.pointerDown ? 'grabbing' : 'grab');
    }
  }

  _handleCanvasClick(clientX, clientY) {
    if (this.mode === 'tour') {
      this.stopGuidedTour();
      return;
    }

    const desc = this._pickInteractable(clientX, clientY, 80.0);
    if (desc) {
      if (desc.type === 'fresco' || desc.type === 'ephemeris') {
        this.onSelectInteractable(desc);
        return;
      }
      if (desc.type === 'cinema') {
        this.arch.cinemaState.playing = !this.arch.cinemaState.playing;
        this.onSelectInteractable(desc);
        return;
      }
      this.focusOnItem(desc);
      return;
    }

    if (this.mode === 'focus') {
      this.exitFocus();
      return;
    }

    if (this.mode === 'roam') {
      this._setNDC(clientX, clientY);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const floorHits = this.raycaster.intersectObjects(this.arch.walkableFloors, false);
      if (floorHits.length > 0 && floorHits[0].distance < 48.0) {
        const pt = floorHits[0].point;
        this.walkTarget = { x: pt.x, z: pt.z };
        this.floorCursor.position.set(pt.x, pt.y + 0.025, pt.z);
        this.floorCursor.visible = true;
        this.floorCursorAge = 0;
      }
    }
  }

  // ==========================================================================
  // Cinematic Intro, Teleportation, Artwork Focus & Guided Tour
  // ==========================================================================

  playEntranceIntro() {
    if (this.reducedMotion) {
      this.teleportToHall('threshold', true);
      return;
    }
    this.mode = 'intro';
    const end = HALL_ZONES.threshold.spawn;
    this.pos = { x: end.x, floorY: end.y, z: end.z };
    this.yaw = end.yaw;
    this.pitch = end.pitch;

    this._startCameraTween({
      fromPos: new THREE.Vector3(0, end.y + EYE_HEIGHT + 0.45, 46.8),
      toPos: new THREE.Vector3(end.x, end.y + EYE_HEIGHT, end.z),
      fromYaw: 0,
      toYaw: end.yaw,
      fromPitch: 0.44,
      toPitch: end.pitch,
      duration: 3.1,
      onComplete: () => {
        if (this.mode === 'intro') this.mode = 'roam';
      }
    });
  }

  skipIntro() {
    if (this.mode !== 'intro') return;
    this.tween = null;
    this.mode = 'roam';
    this._syncCameraFromRoam();
  }

  teleportToHall(hallId, instant = false, zenith = false) {
    const zone = HALL_ZONES[hallId];
    if (!zone) return;
    this.walkTarget = null;
    this.floorCursor.visible = false;
    this.vel.x = 0;
    this.vel.z = 0;
    if (this.mode === 'focus') {
      this.focusedItem = null;
      this._restoreExhibitLighting();
      this.onSelectInteractable(null);
    }
    if (this.mode === 'tour') {
      this.stopGuidedTour();
    }

    const dst = zenith ? { ...zone.spawn, x:-5.4, z:4.96, yaw:-.828, pitch:1.302 } : zone.spawn;
    if (instant || this.reducedMotion) {
      this.pos = { x: dst.x, floorY: dst.y, z: dst.z };
      this.eyeY = dst.y + EYE_HEIGHT;
      this.yaw = dst.yaw;
      this.pitch = dst.pitch;
      this.mode = 'roam';
      this._syncCameraFromRoam();
      this._checkHallTransition();
      return;
    }

    this.mode = 'teleport';
    const curPos = this.camera.position.clone();
    const curYaw = this._currentCameraYaw();
    const curPitch = this._currentCameraPitch();

    this.pos = { x: dst.x, floorY: dst.y, z: dst.z };
    this.eyeY = dst.y + EYE_HEIGHT;
    this.yaw = dst.yaw;
    this.pitch = dst.pitch;
    this._checkHallTransition();

    this._startCameraTween({
      fromPos: curPos,
      toPos: new THREE.Vector3(dst.x, dst.y + EYE_HEIGHT, dst.z),
      fromYaw: curYaw,
      toYaw: dst.yaw,
      fromPitch: curPitch,
      toPitch: dst.pitch,
      duration: zenith ? 2.65 : 1.35,
      onComplete: () => {
        this.mode = 'roam';
      }
    });
  }

  focusOnItem(descriptor) {
    if (!descriptor || !descriptor.viewPose) return;
    this.walkTarget = null;
    this.floorCursor.visible = false;
    this.vel.x = 0;
    this.vel.z = 0;

    if (this.mode !== 'focus') {
      this.savedReturnPose = {
        x: this.pos.x,
        floorY: this.pos.floorY,
        z: this.pos.z,
        yaw: this.yaw,
        pitch: this.pitch
      };
    }

    this.mode = 'focus';
    this.focusedItem = descriptor;
    const focusHallId = descriptor.slot?.hallId || (descriptor.type === 'folio' ? 'archive' : descriptor.type === 'telescope' ? 'terrace' : 'gallery');
    if (HALL_ZONES[focusHallId] && this.currentHall.id !== focusHallId) {
      this.currentHall = HALL_ZONES[focusHallId];
      this.onHallChange(this.currentHall);
    }
    this._applyExhibitFocusLighting(descriptor);
    this.onSelectInteractable(descriptor);

    const vp = descriptor.viewPose;
    const dstPos = new THREE.Vector3(vp.x, vp.y, vp.z);

    if (this.reducedMotion) {
      this.camera.position.copy(dstPos);
      this._applyEuler(vp.yaw, vp.pitch);
      return;
    }

    this._startCameraTween({
      fromPos: this.camera.position.clone(),
      toPos: dstPos,
      fromYaw: this._currentCameraYaw(),
      toYaw: vp.yaw,
      fromPitch: this._currentCameraPitch(),
      toPitch: vp.pitch,
      duration: 1.05
    });
  }

  exitFocus() {
    if (this.mode !== 'focus') return;
    this._restoreExhibitLighting();
    this.focusedItem = null;
    this.onSelectInteractable(null);

    const ret = this.savedReturnPose || {
      x: this.pos.x,
      floorY: this.pos.floorY,
      z: this.pos.z,
      yaw: this.yaw,
      pitch: this.pitch
    };
    this.pos = { x: ret.x, floorY: ret.floorY, z: ret.z };
    this.eyeY = ret.floorY + EYE_HEIGHT;
    this.yaw = ret.yaw;
    this.pitch = ret.pitch;
    this.savedReturnPose = null;

    if (this.reducedMotion) {
      this.mode = 'roam';
      this._syncCameraFromRoam();
      return;
    }

    this.mode = 'teleport';
    this._startCameraTween({
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(ret.x, ret.floorY + EYE_HEIGHT, ret.z),
      fromYaw: this._currentCameraYaw(),
      toYaw: ret.yaw,
      fromPitch: this._currentCameraPitch(),
      toPitch: ret.pitch,
      duration: 0.92,
      onComplete: () => {
        this.mode = 'roam';
      }
    });
  }

  _applyExhibitFocusLighting(targetDesc) {
    for (const ex of this.arch.exhibitNodes) {
      if (!ex.spotlight) continue;
      ex.spotlight.intensity = ex === targetDesc ? ex.baseIntensity * 1.08 : ex.baseIntensity * 0.45;
    }
  }

  _restoreExhibitLighting() {
    for (const ex of this.arch.exhibitNodes) {
      if (ex.spotlight) ex.spotlight.intensity = ex.baseIntensity;
    }
  }

  startGuidedTour() {
    const ex = this.arch.exhibitNodes;
    this.tourWaypoints = [
      {
        title: '永恒之门 · The Threshold',
        caption: '沿着悬浮于星海的石灰岩石桥缓步向前，六柱科林斯山花门廊与微启青铜大门在远方守候。',
        pos: new THREE.Vector3(0, -0.90 + EYE_HEIGHT, 41.5),
        yaw: 0, pitch: 0.27, hold: 4.5
      },
      {
        title: '星穹大厅 · 永恒天球仪',
        caption: '36 米双层环形柱廊托起古铜与玻璃星穹，中央 8.6 米黄铜浑天仪在星图拼花上投下时间的轨迹。',
        pos: new THREE.Vector3(0, EYE_HEIGHT, 11.8),
        yaw: 0, pitch: 0.24, hold: 5.2
      },
      {
        title: '穹顶 · 王勃《滕王阁序》',
        caption: '天高地迥，觉宇宙之无穷。',
        pos: new THREE.Vector3(-5.4, EYE_HEIGHT, 4.96),
        yaw: -.828, pitch: 1.302, hold: 5.5
      },
      ...(ex[0] ? [{
        title: `展位 ${ex[0].roman} · 《${ex[0].work.title}》`,
        caption: ex[0].work.body,
        pos: new THREE.Vector3(ex[0].viewPose.x, ex[0].viewPose.y, ex[0].viewPose.z),
        yaw: ex[0].viewPose.yaw, pitch: ex[0].viewPose.pitch, hold: 5.0
      }] : []),
      ...(ex[1] ? [{
        title: `展位 ${ex[1].roman} · 《${ex[1].work.title}》`,
        caption: ex[1].work.body,
        pos: new THREE.Vector3(ex[1].viewPose.x, ex[1].viewPose.y, ex[1].viewPose.z),
        yaw: ex[1].viewPose.yaw, pitch: ex[1].viewPose.pitch, hold: 5.0
      }] : []),
      ...(ex[4] ? [{
        title: `展位 ${ex[4].roman} · 《${ex[4].work.title}》`,
        caption: ex[4].work.body,
        pos: new THREE.Vector3(ex[4].viewPose.x, ex[4].viewPose.y, ex[4].viewPose.z),
        yaw: ex[4].viewPose.yaw, pitch: ex[4].viewPose.pitch, hold: 5.0
      }] : []),
      ...(ex[7] ? [{
        title: `展位 ${ex[7].roman} · 《${ex[7].work.title}》`,
        caption: ex[7].work.body,
        pos: new THREE.Vector3(ex[7].viewPose.x, ex[7].viewPose.y, ex[7].viewPose.z),
        yaw: ex[7].viewPose.yaw, pitch: ex[7].viewPose.pitch, hold: 5.0
      }] : []),
      {
        title: '时间档案馆 · Archive of Time',
        caption: '双层胡桃木弧形书架与黄铜螺旋梯之间，八册鎏金手记静候翻阅。',
        pos: new THREE.Vector3(20.6, EYE_HEIGHT, 0.0),
        yaw: -Math.PI * 0.5, pitch: 0.02, hold: 4.6
      },
      {
        title: '观星露台 · Observatory Terrace',
        caption: '推开记忆长廊尽头的古铜拱门，在悬挑于银河之上的石栏杆与黄铜折射望远镜旁静默驻足。',
        pos: new THREE.Vector3(0, EYE_HEIGHT, -69.6),
        yaw: 0, pitch: 0.20, hold: 6.0
      }
    ];

    if (this.mode === 'focus') {
      this._restoreExhibitLighting();
      this.focusedItem = null;
      this.onSelectInteractable(null);
    }

    this.mode = 'tour';
    this.tourIndex = 0;
    this._advanceTourWaypoint();
  }

  _advanceTourWaypoint() {
    if (this.mode !== 'tour') return;
    if (this.tourIndex >= this.tourWaypoints.length) {
      this.stopGuidedTour();
      return;
    }
    const wp = this.tourWaypoints[this.tourIndex];
    this.pos = { x: wp.pos.x, floorY: wp.pos.y - EYE_HEIGHT, z: wp.pos.z };
    this.yaw = wp.yaw;
    this.pitch = wp.pitch;
    this._checkHallTransition();
    this.onTourStep({ active: true, index: this.tourIndex + 1, total: this.tourWaypoints.length, ...wp });

    this._startCameraTween({
      fromPos: this.camera.position.clone(),
      toPos: wp.pos,
      fromYaw: this._currentCameraYaw(),
      toYaw: wp.yaw,
      fromPitch: this._currentCameraPitch(),
      toPitch: wp.pitch,
      duration: this.reducedMotion ? 0.25 : 2.6,
      onComplete: () => {
        this.tourTimer = wp.hold;
      }
    });
  }

  stopGuidedTour() {
    if (this.mode !== 'tour') return;
    this.tween = null;
    this.mode = 'roam';
    this.pos.x = this.camera.position.x;
    this.pos.z = this.camera.position.z;
    this.yaw = this._currentCameraYaw();
    this.pitch = this._currentCameraPitch();
    this.onTourStep({ active: false });
  }

  _startCameraTween({ fromPos, toPos, fromYaw, toYaw, fromPitch, toPitch, duration, onComplete }) {
    let dy = ((toYaw - fromYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dy < -Math.PI) dy += Math.PI * 2;
    this.tween = {
      fromPos,
      toPos,
      fromYaw,
      toYaw: fromYaw + dy,
      fromPitch,
      toPitch,
      elapsed: 0,
      duration: Math.max(0.05, duration),
      onComplete
    };
  }

  _currentCameraYaw() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    return e.y;
  }

  _currentCameraPitch() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    return e.x;
  }

  _vaultLens(pitch) {
    if (!this.baseFov) return;
    const {x,z} = this.camera.position;
    const blend = THREE.MathUtils.smoothstep(pitch,.78,1.29)
      * (1-THREE.MathUtils.smoothstep(Math.hypot(x,z),9,15));
    const wide = Math.min(117,2*Math.atan(.85/Math.min(1,this.camera.aspect))*180/Math.PI);
    const fov = THREE.MathUtils.lerp(this.baseFov,wide,blend);
    if (Math.abs(this.camera.fov-fov)>.01) {
      this.camera.fov=fov;
      this.camera.updateProjectionMatrix();
    }
  }

  _applyEuler(yaw, pitch) {
    this._vaultLens(pitch);
    const e = new THREE.Euler(pitch, yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(e);
  }

  _syncCameraFromRoam(bobOffset = 0) {
    this.camera.position.set(this.pos.x, this.eyeY + bobOffset, this.pos.z);
    this._applyEuler(this.yaw, this.pitch);
  }

  _checkHallTransition() {
    const hall = detectCurrentHall(this.pos.x, this.pos.z, this.pos.floorY);
    if (hall.id !== this.currentHall.id) {
      this.currentHall = hall;
      this.onHallChange(hall);
    }
  }

  update(dt) {
    if (this.floorCursor.visible) {
      this.floorCursorAge += dt;
      const pulse = 1.0 + 0.14 * Math.sin(this.floorCursorAge * 5.0);
      this.floorCursor.scale.setScalar(pulse);
    }

    if (this.tween) {
      this.tween.elapsed += dt;
      const rawT = Math.min(1.0, this.tween.elapsed / this.tween.duration);
      const ease = rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, ease);
      const y = this.tween.fromYaw + (this.tween.toYaw - this.tween.fromYaw) * ease;
      const p = this.tween.fromPitch + (this.tween.toPitch - this.tween.fromPitch) * ease;
      this._applyEuler(y, p);

      if (rawT >= 1.0) {
        const done = this.tween.onComplete;
        this.tween = null;
        if (done) done();
      }
      return;
    }

    if (this.mode === 'tour') {
      this.tourTimer -= dt;
      if (this.tourTimer <= 0) {
        this.tourIndex++;
        this._advanceTourWaypoint();
      }
      return;
    }

    if (this.mode !== 'roam') return;

    if (this.keys.has('KeyQ')) this.yaw += 1.45 * dt;
    if (this.keys.has('KeyE')) this.yaw -= 1.45 * dt;

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    forward += -this.joyVec.y;
    strafe += this.joyVec.x;

    if (Math.hypot(forward, strafe) < 0.04 && this.walkTarget) {
      const dx = this.walkTarget.x - this.pos.x;
      const dz = this.walkTarget.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        this.walkTarget = null;
        this.floorCursor.visible = false;
      } else {
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const scale = Math.min(1.0, dist * 0.85);
        forward = ((dx * fwdX + dz * fwdZ) / dist) * scale;
        strafe = ((dx * rightX + dz * rightZ) / dist) * scale;
      }
    }

    const inputLen = Math.hypot(forward, strafe);
    if (inputLen > 1.0) {
      forward /= inputLen;
      strafe /= inputLen;
    }

    const brisk = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = brisk ? 6.4 : 4.25;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const wishVx = (fwdX * forward + rightX * strafe) * maxSpeed;
    const wishVz = (fwdZ * forward + rightZ * strafe) * maxSpeed;

    const accelRate = inputLen > 0.02 ? 10.5 : 8.8;
    const blend = 1.0 - Math.exp(-accelRate * dt);
    this.vel.x += (wishVx - this.vel.x) * blend;
    this.vel.z += (wishVz - this.vel.z) * blend;

    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed > 0.004) {
      const targetX = this.pos.x + this.vel.x * dt;
      const targetZ = this.pos.z + this.vel.z * dt;
      const solved = resolveMovement(this.pos.x, this.pos.z, this.pos.floorY, targetX, targetZ);
      this.pos.x = solved.x;
      this.pos.z = solved.z;
      this.pos.floorY = solved.floorY;
      this._checkHallTransition();
    } else {
      this.vel.x = 0;
      this.vel.z = 0;
    }

    const targetEyeY = this.pos.floorY + EYE_HEIGHT;
    this.eyeY += (targetEyeY - this.eyeY) * Math.min(1.0, dt * 14.0);

    let bob = 0;
    if (!this.reducedMotion && speed > 0.25) {
      this.stepPhase += dt * (4.2 + speed * 0.95);
      bob = Math.sin(this.stepPhase * 2.0) * 0.016 * Math.min(1.0, speed / 3.5);
    }

    this._syncCameraFromRoam(bob);
    this._checkProximityInteractables();
  }

  _checkProximityInteractables() {
    let nearest = null;
    let bestDist = 4.35;

    for (const ex of this.arch.exhibitNodes) {
      const d = Math.hypot(this.pos.x - ex.worldPos.x, this.pos.z - ex.worldPos.z);
      if (d < bestDist && Math.abs(this.pos.floorY) < 1.5) {
        bestDist = d;
        nearest = ex;
      }
    }
    for (const fol of this.arch.folioNodes) {
      const d = Math.hypot(this.pos.x - fol.worldPos.x, this.pos.z - fol.worldPos.z);
      if (d < 2.9 && Math.abs(this.pos.floorY) < 1.5 && d < bestDist) {
        bestDist = d;
        nearest = fol;
      }
    }
    if (this.arch.telescopeNode) {
      const scope = this.arch.telescopeNode;
      const d = Math.hypot(this.pos.x - scope.worldPos.x, this.pos.z - scope.worldPos.z);
      if (d < 3.4 && Math.abs(this.pos.floorY) < 1.5 && d < bestDist) {
        bestDist = d;
        nearest = scope;
      }
    }

    if (nearest !== this.proximityItem) {
      this.proximityItem = nearest;
      this.onProximityChange(nearest);
    }
  }
}
