import * as THREE from 'three';
import { clamp } from '../utils/math.js';

const _dir = new THREE.Vector3();
const _axis = { x: 0, y: 0 };
const HOLD_DROP = new THREE.Vector3(0, -1.0, 0); // box sits ~0.7m below eye level
const HOLD_DIST = 0.95;
const HOLD_SCALE = 0.75;

export default class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(0, 1.7, 5);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.bob = 0;
  }

  update(dt) {
    const input = this.game.input;
    input.moveAxis(_axis);
    this.vel.x = _axis.x;
    this.vel.z = _axis.y;
    const sprint = input.sprinting;
    const speed = sprint ? 8.5 : 4.8;
    this.vel.clampLength(0, 1);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Rotate the input by the camera yaw (three.js Y rotation): forward is
    // (-sin, -cos) and right is (cos, -sin), so W always walks where you look.
    const dx = (this.vel.x * cos + this.vel.z * sin) * speed * dt;
    const dz = (-this.vel.x * sin + this.vel.z * cos) * speed * dt;
    if (!this.game.world.collides(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    if (!this.game.world.collides(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    this.pos.x = clamp(this.pos.x, -16, 16);
    this.pos.z = clamp(this.pos.z, -12, 20);

    const moving = this.vel.lengthSq() > 0.01;
    if (moving) this.bob += dt * (sprint ? 14 : 9);
    const y = 1.7 + (moving ? Math.sin(this.bob) * 0.035 : 0);
    this.game.camera.position.set(this.pos.x, y, this.pos.z);
    this.game.camera.rotation.set(this.pitch, this.yaw, 0);
    this.vel.set(0, 0, 0);

    const carried = this.game.runtime.carried;
    if (carried) {
      // Hold it at waist height in front (ignoring pitch) and a little smaller, so it
      // stays in view without covering the shelf you are stocking.
      _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(HOLD_DIST);
      carried.group.position.copy(this.pos).add(_dir).add(HOLD_DROP);
      carried.group.rotation.set(0, this.yaw, 0);
      carried.group.scale.set(HOLD_SCALE, HOLD_SCALE * (carried.trash ? 0.35 : 1), HOLD_SCALE);
    }
  }
}
