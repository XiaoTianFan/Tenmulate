import * as THREE from 'three';
import type { ArenaStyle, VenueId } from '../../domain/environment';
import { VenueTrim, type Point } from './venueTrim';

const label = /^Section_(\d\d)$/;
const oldScores = /^(Scoreboard_(score|title|identity)|Neutral_score_(title|values))_/;
const screens = new WeakMap<THREE.Object3D, (speed: number | undefined) => void>();
const cuts = [4, 172, 244, 316, 388, 508];
const rowHeight = 112;

export function bindCourtDisplay(group: THREE.Object3D) {
  const hanging = group.getObjectByName('Hanging court displays');
  const fixed = group.getObjectByName('Fixed court signs');
  const upper = hanging && screens.get(hanging);
  const lower = fixed && screens.get(fixed);
  if (!upper || !lower) return upper ?? lower;
  return (speed: number | undefined) => { upper(speed); lower(speed); };
}

// The app is a rehearsal tool with no match score. Illuminate the existing
// displays with a court graphic instead of permanent HOME/AWAY zeroes.
// One small atlas also replaces the 32 individually extruded section signs.
function displayAtlas(venue: VenueId, style?: ArenaStyle) {
  if (typeof document === 'undefined') return;
  const hard = venue === 'hard-open-arena';
  const clay = venue === 'clay-sunset-arena';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  const glyphs = style ? 528 : hard ? 416 : 224;
  canvas.height = glyphs + rowHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const finals = style === 'indoor-finals', desert = style === 'desert-arena';
  const base = finals ? '#071333' : desert ? '#122a29' : hard ? '#062e69' : clay ? '#102b27' : '#11241f';
  const bright = finals ? '#123fc1' : desert ? '#27534c' : hard ? '#0783ca' : clay ? '#235a50' : '#213f32';
  const line = finals ? '#73cfff' : desert ? '#efcb97' : hard ? '#79e4ff' : clay ? '#eca779' : '#e9cf93';
  const wash = ctx.createLinearGradient(0, 224, 512, 0);
  wash.addColorStop(0, bright);
  wash.addColorStop(.65, base);
  wash.addColorStop(1, bright);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 512, 224);
  ctx.fillStyle = line;
  ctx.fillRect(0, 13, 512, 3);
  ctx.fillRect(0, 208, 512, 3);
  ctx.save();
  ctx.translate(105, 112);
  ctx.rotate(-.62);
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 57, 0, Math.PI * 2);
  ctx.stroke();
  ctx.clip();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(0, side * 82, 61, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = '600 34px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4f9f7';
  ctx.fillText(finals ? 'INDOOR FINALS' : desert ? 'DESERT ARENA' : 'TENMULATE', 329, 112, 277);
  if (style) {
    // Panoramic line artwork for the low LED boards. The court itself
    // stays free of text and the end screens retain their own UV strips.
    ctx.fillStyle = base;
    ctx.fillRect(0, 416, 512, 112);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += finals ? 8 : 32) {
        const y = 476 + i * 6 + (finals ? 28 * Math.sin(x / 95 + i * .32) :
          11 * Math.cos(x / 39 - i * .3) - 29 * Math.abs(Math.sin(x / 74 + i * .23)));
        if (!x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i === 0 ? line : bright;
      ctx.lineWidth = i === 0 ? 3 : 5;
      ctx.stroke();
    }
  }
  if (hard) {
    ctx.fillStyle = style ? base : '#113960';
    ctx.fillRect(0, 224, 512, 192);
    ctx.font = 'bold 27px Arial, sans-serif';
    for (let i = 0; i < 32; i++) {
      const x = i % 8 * 64, y = 224 + Math.floor(i / 8) * 48;
      ctx.fillStyle = style ? line : '#3cadd2';
      ctx.fillRect(x + 8, y + 4, 48, 3);
      ctx.fillStyle = '#e5edfb';
      ctx.fillText(String(i + 1).padStart(2, '0'), x + 32, y + 26);
    }
  }
  // The face of the display uses the same texture as the static sections.
  // Switch four strips of UVs per end instead of rasterising a fresh canvas
  // (and rebuilding its mip chain) just as the player strikes.
  ctx.fillStyle = base;
  ctx.fillRect(0, glyphs, 512, rowHeight);
  ctx.fillStyle = line;
  // The idle art is exactly twice the pixel height of a digit tile.
  for (const y of [13, 208]) ctx.fillRect(0, glyphs + y / 2, 512, 1.5);
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillStyle = '#f6fbff';
  for (let n = 0; n < 10; n++) ctx.fillText(String(n), 20 + 40 * n, glyphs + 59, 30);
  ctx.fillStyle = line;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('km/h', 473, glyphs + 67, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

class Panels {
  private positions: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  private displays: number[] = [];

  artwork(centre: Point, right: Point, width: number, height: number, pixels: number) {
    const start = this.positions.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const d = (i - .5) * width;
      this.positions.push(centre[0] + d * right[0], centre[1] + (j - .5) * height, centre[2] + d * right[2]);
      this.uv.push((4 + 504 * i) / 512, 1 - (524 - 104 * j) / pixels);
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  add(centre: Point, right: Point, w: number, h: number, index: number, atlasHeight: number) {
    const x = index % 8 * 64 + 4;
    const y = index < 0 ? 4 : Math.floor(index / 8) * 48 + 226;
    const edges = index < 0 ? cuts : [x, x + 56];
    if (index < 0) this.displays.push(this.positions.length / 3 + 4);
    for (let strip = 1; strip < edges.length; strip++) {
      const n = this.positions.length / 3;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const u = edges[strip - 1 + i];
        const distance = ((u - edges[0]) / (index < 0 ? 504 : 56) - .5) * w;
        this.positions.push(centre[0] + distance * right[0], centre[1] + (j - .5) * h,
          centre[2] + distance * right[2]);
        this.uv.push(u / 512, 1 - (y + (1 - j) * (index < 0 ? 216 : 44)) / atlasHeight);
      }
      this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }

  install(root: THREE.Group, map: THREE.CanvasTexture, roof: boolean) {
    if (!this.indices.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    const uv = new THREE.Float32BufferAttribute(this.uv, 2);
    geometry.setAttribute('uv', uv);
    geometry.setIndex(this.indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    mesh.name = roof ? 'Hanging court displays' : 'Fixed court signs';
    if (roof) mesh.userData.arenaPart = 'roof';
    root.add(mesh);
    if (!this.displays.length) return;
    const height = map.image.height;
    uv.setUsage(THREE.DynamicDrawUsage);
    let current = 0;
    screens.set(mesh, speed => {
      const value = speed && speed > 0 && speed < 999.5 ? Math.round(speed) : 0;
      if (value === current) return;
      current = value;
      const label = String(value).padStart(3, ' ');
      for (const start of this.displays) {
        for (let i = 0; i < 4; i++) {
          const tile = Number(label[i] ?? 0);
          const left = label[i] === ' ' ? 402 : 40 * tile + 2;
          const x = value ? (i < 3 ? left : 444) : cuts[i + 1];
          const w = value ? (i < 3 ? 36 : 60) : cuts[i + 2] - x;
          const y = value ? height - rowHeight + 2 : 4;
          const top = 1 - y / height, bottom = 1 - (y + (value ? 108 : 216)) / height;
          const n = start + 4 * i;
          uv.setXY(n, x / 512, bottom);
          uv.setXY(n + 1, (x + w) / 512, bottom);
          uv.setXY(n + 2, (x + w) / 512, top);
          uv.setXY(n + 3, x / 512, top);
        }
      }
      uv.needsUpdate = true;
    });
  }
}

export function installDisplays(root: THREE.Group, venue: VenueId, trim: VenueTrim, roof: VenueTrim, style?: ArenaStyle) {
  const map = displayAtlas(venue, style);
  if (!map) return;
  const hard = venue === 'hard-open-arena';
  const grass = venue === 'grass-center-court';
  const fixed = new Panels(), hanging = new Panels();
  const pixels = map.image.height;
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    // Leave the opponent silhouette and the central ball path on an
    // uninterrupted backdrop. Keep the original marks on the side bays.
    if (/^(End_wall_signage|Baseline_neutral_wordmark)_/.test(object.name)) {
      object.position.x = Math.sign(object.position.z) * (hard ? 4.82 : 4.10);
      object.position.y = hard ? 1.02 : 1.15;
      object.scale.multiplyScalar(hard ? .52 : .74);
    }
    const match = label.exec(object.name);
    if (match) {
      const bounds = new THREE.Box3().setFromObject(object);
      const p = bounds.getCenter(new THREE.Vector3());
      const v = bounds.getSize(new THREE.Vector3());
      v.set(-Math.sign(p.z) * v.x, 0, Math.sign(p.x) * v.z).normalize();
      fixed.add([p.x - .09 * v.z, 13.25, p.z + .09 * v.x], [v.x, 0, v.z], 1.20, .71, +match[1] - 1, pixels);
    }
    // Keep the source nodes attached for disposal, even across roof
    // visibility changes. No draw, shadow pass or large font buffers on GPU.
    if (match || oldScores.test(object.name) || object.name === 'Original_baseline_scoreboard_housings') {
      object.layers.disableAll();
    }
  });
  for (const k of [-1, 1]) {
    if (style) {
      // Inset bands follow the straight padded walls. Keep the central
      // four metres quiet, and leave side access openings clear.
      for (const side of [-1, 1]) {
        fixed.artwork([side * 4.18, 1.19, k * 23.11], [-k, 0, 0], 3.93, .8, pixels);
        fixed.artwork([k * 14.11, 1.36, side * 5.97], [0, 0, k], 5.54, 1.16, pixels);
      }
      fixed.artwork([k * 14.11, 1.36, 0], [0, 0, k], 5.54, 1.16, pixels);
      // Each baseline has a low speed board clear of the run-off, out of
      // the central sight line. Both boards share the speed glyph atlas.
      const corner = (t: number, h: number, d = 0): Point =>
        [k * (9.83 - .875 * t - .484 * d), h, k * (21.6 + .484 * t - .875 * d)];
      trim.beam(corner(-1.31, .76), corner(1.31, .76), .33, 1.19, 0x172430, true);
      for (const s of [-1, 1]) trim.beam(corner(s, 0), corner(s, .21), .38, .096, 0x243544, true);
      fixed.add(corner(0, .76, .174), [-.875 * k, 0, .484 * k], 2.49, 1.06, -1, pixels);
      if (style === 'desert-arena') {
        // The desert court has no suspended roof. Mount both boards on
        // the gallery parapets over the end sections.
        roof.block(0, 27.79, 57.36 * k, 8.4, 3.72, .58, 0x253333);
        hanging.add([0, 27.79, k * 57.05], [-k, 0, 0], 8, 3.41, -1, pixels);
        continue;
      }
    }
    if (grass) {
      // The flat end display cut through the rounded first row. Turn the
      // housing into the corner and land both feet on the perimeter walk.
      const dx = -.966 * k, dz = -.259 * k;
      const corner = (u: number, h: number, d = 0): Point =>
        [-8.72 * k + dx * u - dz * d, h, 21.32 * k + dz * u + dx * d];
      trim.beam(corner(-1.9, 2.1), corner(1.9, 2.1), .20, 2.04, 0x22372c, true);
      for (const s of [-1, 1]) {
        trim.beam(corner(s, 0), corner(s, 1.1), .113, .13, 0x233a30);
      }
      fixed.add(corner(0, 2.1, .107), [dx, 0, dz], 3.56, 1.79, -1, pixels);
      continue;
    }
    const h = hard ? 18.1 : 19.5;
    const z = (hard ? 38.3 : 48.32) * k;
    const top = hard ? 19.91 : 21.04;
    const span = hard ? 2.65 : 2.1;
    for (const side of [-1, 1]) {
      const x = side * span;
      roof.beam([x, top, z], [x, hard ? 27.29 : 26.95, z], .096, .096, 0x4d5356);
      roof.block(x, top + .08, z, .36, .23, .32, 0x3d4749);
    }
    (hard ? hanging : fixed).add([0, h, k * (hard ? 37.935 : 48.025)], [-k, 0, 0],
      hard ? 7.75 : 5.96, hard ? 3.21 : 2.73, -1, pixels);
  }
  fixed.install(root, map, false);
  hanging.install(root, map, true);
}
