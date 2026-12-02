import * as THREE from 'three';
import {
  SHELF_SPOTS, DAY_SECONDS, PRODUCTS, freshStats
} from '../data/products.js';
import { spawnRate } from '../systems/Reputation.js';
import { t, productName, setLang, detectLang, onLangChange } from '../i18n/i18n.js';
import { updateFreshness } from '../systems/Freshness.js';
import { updateEvents, clearSpills } from '../systems/Events.js';
import { generateObjectives, checkObjectives, renderObjectives } from '../systems/Objectives.js';
import { clamp, rounded } from '../utils/math.js';
import { loadGame, saveGame, defaultState, deleteSave } from './SaveSystem.js';
import AudioManager from './Audio.js';
import Input from './Input.js';
import { applyQuality, FpsMeter } from './Quality.js';
import Lighting from '../world/Lighting.js';
import StoreWorld from '../world/StoreWorld.js';
import { createShelfMesh, relabelShelf } from '../world/ShelfFactory.js';
import Player from '../entities/Player.js';
import { spawnCustomer, updateCustomers, clearCustomers } from '../entities/Customer.js';
import { updateStaff, resetStaffTimers } from '../entities/Staff.js';
import UIManager from '../ui/UIManager.js';
import Minimap from '../ui/Minimap.js';
import CheckoutSystem from '../systems/CheckoutSystem.js';
import { findInteract, interact, updatePrompt } from '../systems/Interaction.js';
import { spawnDelivery, createBox, convertToTrash, showBeacon, updateBoxLabel } from '../systems/DeliverySystem.js';
import { fluctuatePrices, payWages } from '../systems/EconomySystem.js';

export default class Game {
  constructor() {
    this.mode = 'start';
    this.toastTimer = 0;
    this.lastTime = performance.now();
    this.lastAutosave = 0;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 200);
    this.camera.rotation.order = 'YXZ';

    this.state = loadGame() || defaultState();
    setLang(this.state.lang || detectLang());
    this.runtime = {
      elapsed: this.state.clock || 0,
      stats: this.state.dayStats, // persisted, so a reload mid-day keeps today's numbers
      shelves: [], boxes: [], customers: [], spills: [],
      carried: null, checkoutCustomer: null
    };

    this.audio = new AudioManager();
    this.audio.setVolumes(this.state.sfxVol, this.state.musicVol);
    this.lighting = new Lighting(this.scene);
    this.world = new StoreWorld(this);
    this.player = new Player(this);
    this.ui = new UIManager(this);
    this.input = new Input(this);
    this.checkout = new CheckoutSystem(this);
    this.minimap = new Minimap(this);
    this.fps = new FpsMeter();
    this.fps.setVisible(!!this.state.showFps);
    applyQuality(this, this.state.quality);

    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
    });
  }

  setLanguage(lang) {
    this.state.lang = lang;
    setLang(lang);
    this.save();
  }

  // Everything drawn with text outside the DOM needs a refresh when the language changes.
  onLanguageChanged() {
    this.world.relabel();
    this.runtime.shelves.forEach(relabelShelf);
    this.runtime.boxes.forEach(b => updateBoxLabel(this, b));
    this.ui.refreshTexts();
    this.ui.updateGoals(renderObjectives(this));
  }

  setQuality(level) {
    this.state.quality = level;
    applyQuality(this, level);
    this.save();
  }

  spot(i) { return SHELF_SPOTS[i]; }

  boot() {
    this.world.build();
    for (const shd of this.state.shelves) {
      const group = createShelfMesh(shd, this);
      this.runtime.shelves.push({ ...shd, group });
    }
    this.world.rebuildColliders();
    if (Array.isArray(this.state.boxes)) this.restoreBoxes(this.state.boxes);
    else spawnDelivery(this);
    if (!this.state.objectives) generateObjectives(this);
    if (this.runtime.stats.repStart === null) this.runtime.stats.repStart = this.state.reputation;
    this.goalTimer = 0;
    onLangChange(() => this.onLanguageChanged());
    this.lastAutosave = performance.now();
    document.getElementById('loading').style.display = 'none';
    this.ui.updateHUD();
    this.camera.position.copy(this.player.pos);
    requestAnimationFrame(t => this.animate(t));
  }

  animate(now) {
    requestAnimationFrame(t => this.animate(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.fps.tick(dt);

    if (this.mode === 'playing') {
      this.player.update(dt);
      this.updateClock(dt);
    }
    // updateClock may have closed the store; nothing should change after the report.
    if (this.mode === 'playing') {
      updateCustomers(this, dt);
      updateStaff(this, dt);
      updateFreshness(this, dt);
      updateEvents(this, dt);
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        this.goalTimer = 0.4;
        checkObjectives(this);
        this.ui.updateGoals(renderObjectives(this));
        this.maybeStaffTip();
      }
      updatePrompt(this, findInteract(this));
    }

    this.minimap.update(dt);
    this.world.updateBeacon(now / 1000);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.ui.el.msg.style.opacity = 0;
    }
    this.ui.updateCarry(this.runtime.carried
      ? (this.runtime.carried.trash
        ? t('carry.trash')
        : t('carry.box', { name: productName(this.runtime.carried.productId), qty: this.runtime.carried.qty }))
      : '');
    if (this.mode === 'playing' && now - this.lastAutosave > 20000) {
      this.lastAutosave = now;
      this.save(false);
    }
    this.renderer.render(this.scene, this.camera);
  }

  updateClock(dt) {
    this.runtime.elapsed += dt;
    this.state.clock = this.runtime.elapsed;
    const progress = clamp(this.runtime.elapsed / DAY_SECONDS, 0, 1);
    const minutes = 8 * 60 + progress * 13 * 60;
    const h = Math.floor(minutes / 60), m = Math.floor(minutes % 60);
    const ap = h >= 12 ? t('time.pm') : t('time.am');
    const hh = h % 12 || 12;
    this.ui.updateClock(`${hh}:${String(m).padStart(2, '0')} ${ap}`, this.state.day);
    this.lighting.update(progress);
    if (progress >= 1) this.closeStore();
    // Shoppers trickle in after opening and reach full rate about an hour in (9:00 AM).
    else if (Math.random() < dt * spawnRate(this) * Math.min(1, 0.35 + progress / 0.077 * 0.65)) spawnCustomer(this);
  }

  // Playtests showed one person can't both run the register and restock once the
  // store gets busy. The first time the line reaches 4 with nobody hired, point at staff.
  maybeStaffTip() {
    const s = this.state;
    if (s.tipStaffShown || s.staff.cashier || s.staff.restocker) return;
    const inLine = this.runtime.customers.filter(c => c.state === 'queue' || c.state === 'wait').length;
    if (inLine < 4) return;
    s.tipStaffShown = true;
    this.ui.toast(t('toast.staffTip'), 7);
    this.save();
  }

  onInteract() { interact(this); }

  // Pause without pointer lock (touch devices); desktop pauses by releasing the mouse.
  pause() {
    if (this.mode !== 'playing') return;
    if (this.input.touch) {
      this.input.touch.reset();
      this.mode = 'paused';
      this.ui.showPauseSettings();
    } else {
      this.input.exitLock();
    }
  }

  onDrop() {
    const box = this.runtime.carried;
    if (!box) return;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    forward.normalize();
    // Try in front first, then closer; never drop into a wall or shelf.
    let spot = null;
    for (const d of [1.2, 0.8, 0.5]) {
      const x = clamp(this.player.pos.x + forward.x * d, -16, 16);
      const z = clamp(this.player.pos.z + forward.z * d, -12, 20);
      if (!this.world.collides(x, z)) { spot = [x, z]; break; }
    }
    if (!spot) {
      this.audio.play('error');
      this.ui.toast(t('toast.noRoom'));
      return;
    }
    box.group.position.set(spot[0], 0, spot[1]);
    box.group.rotation.set(0, this.player.yaw, 0);
    box.group.scale.set(1, box.trash ? 0.35 : 1, 1); // back to full size once set down
    this.world.interactables.push(box.group);
    this.runtime.carried = null;
    this.audio.play('place');
    this.ui.toast(t('toast.dropped'));
  }

  onEscape() {
    if (this.ui.el.terminalOverlay.classList.contains('show')) this.ui.closeTerminal();
    else if (this.mode === 'playing') this.input.exitLock();
  }

  syncShelfData() {
    this.state.shelves = this.state.shelves.map(d => ({ ...d }));
    this.runtime.shelves.forEach(sh => {
      const d = this.state.shelves.find(x => x.spot === sh.spot);
      if (d) d.stock = sh.stock;
    });
  }

  // Boxes live in the save so reloading can't summon a free delivery.
  serializeBoxes() {
    return this.runtime.boxes.map(b => {
      const held = b === this.runtime.carried;
      const p = held ? this.player.pos : b.group.position;
      return {
        productId: b.productId, qty: b.qty, trash: b.trash,
        x: p.x, z: p.z, rotY: held ? this.player.yaw : b.group.rotation.y
      };
    });
  }

  restoreBoxes(list) {
    for (const d of list) {
      const box = createBox(this, d.productId, d.qty, new THREE.Vector3(d.x, 0, d.z));
      box.group.rotation.y = d.rotY || 0;
      if (d.trash) convertToTrash(this, box);
    }
    if (this.runtime.boxes.length) showBeacon(this);
  }

  save(showToast = false) {
    this.state.boxes = this.serializeBoxes();
    if (saveGame(this.state) && showToast) this.ui.toast(t('toast.saved'));
  }

  newGame() {
    deleteSave();
    location.reload();
  }

  closeStore() {
    if (this.mode === 'summary') return;
    this.mode = 'summary';
    this.input.exitLock();
    checkObjectives(this); // settle goals finished since the last poll, before the report
    const { paid: wage, quit } = payWages(this);
    const st = this.runtime.stats;
    const goals = this.state.objectives || [];
    const goalRewards = goals.filter(o => o.done).reduce((a, o) => a + o.reward, 0);
    const net = rounded(st.revenue + st.recycle + goalRewards - st.stockCost - wage);
    this.ui.summary.render({
      day: this.state.day,
      revenue: st.revenue,
      stockCost: st.stockCost,
      wages: wage,
      recycle: st.recycle,
      net,
      happy: st.happy,
      angry: st.angry,
      cash: this.state.cash,
      quit,
      goals,
      goalRewards,
      repStart: st.repStart ?? this.state.reputation,
      repEnd: this.state.reputation,
      spoiled: st.spoiled,
      spoiledCost: st.spoiledCost,
      stolen: st.stolen,
      caught: st.caught,
      spillsCleaned: st.spillsCleaned
    });
    this.save(false);
  }

  nextDay() {
    this.state.day++;
    this.runtime.elapsed = 0;
    this.state.clock = 0;
    this.state.dayStats = freshStats();
    this.runtime.stats = this.state.dayStats;
    this.runtime.stats.repStart = this.state.reputation;
    generateObjectives(this);
    this.ui.updateGoals(renderObjectives(this));
    clearCustomers(this);
    clearSpills(this);
    resetStaffTimers();
    fluctuatePrices(this);
    this.ui.hide('summary');
    this.mode = 'playing';
    this.input.requestLock();
    spawnDelivery(this);
    this.ui.updateHUD();
    this.save(false);
    this.ui.toast(this.state.saleDay ? t('toast.saleDay') : t('toast.newDay', { day: this.state.day }));
  }
}
