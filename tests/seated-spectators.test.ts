import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import * as THREE from 'three';
import { occupiedSeatIndices, spectatorPoses, spectatorSection, type SeatPlacement } from '../src/engine/rendering/seatedSpectators';

const seats = Array.from({ length: 160 }, (_, i): SeatPlacement => [
  (i % 16) * .56, Math.floor(i / 16) * .39, -Math.floor(i / 16) * .82, 0,
]);

function section(indices: number[], poses: Uint8Array, distant = false) {
  return spectatorSection('hard-open-arena', new THREE.MeshLambertMaterial(), seats, poses, indices, distant);
}

describe('seated spectators', () => {
  it('avoids adjacent copies across rows and keeps the same guests when filling the empty seats', () => {
    const poses = spectatorPoses(seats);
    expect(spectatorPoses(seats)).toEqual(poses);
    const adjacentCopies: number[] = [];
    for (let i = 0; i < seats.length; i++) {
      const [x, , z] = seats[i];
      if (seats.slice(0, i).some(([u, , v], j) => Math.hypot(u - x, v - z) < 1.3 && poses[i] === poses[j])) {
        adjacentCopies.push(i);
      }
    }
    expect(adjacentCopies).toEqual([]);
    const indices = occupiedSeatIndices(seats.length, 'half');
    const half = section(indices, poses);
    const full = section(occupiedSeatIndices(seats.length, 'full'), poses);
    for (const name of ['audienceFrame', 'audienceStyle', 'audienceFabric', 'audienceDye']) {
      const all = full.geometry.getAttribute(name).array;
      const expected = indices.flatMap(id => Array.from(all.slice(id * 4, id * 4 + 4)));
      expect(Array.from(half.geometry.getAttribute(name).array)).toEqual(expected);
    }
  });

  it('folds the lap over the pan and retains a two-triangle upper-deck profile in Performance', () => {
    const poses = spectatorPoses(seats);
    const near = section([0], poses);
    const upper = section([0], poses, true);
    expect(near.geometry.index?.count).toBe(18);
    expect(upper.geometry.index?.count).toBe(6);
    const p = near.geometry.getAttribute('position');
    const knee = new THREE.Vector3().fromBufferAttribute(p, 4);
    const shoe = new THREE.Vector3().fromBufferAttribute(p, 6);
    expect(knee.y).toBeGreaterThan(.45);
    expect(knee.z).toBeGreaterThan(.225);
    expect(shoe.z).toBeGreaterThan(.225);
    expect(knee.z).toBeGreaterThan(p.getZ(2) + .15);
    expect(Math.abs(shoe.y)).toBeLessThan(.01);
  });

  it('shades seated heads against the actual offset roof opening, independent of occupancy', () => {
    const row: SeatPlacement[] = [[0, 3, 18, 0], [2, 6, -22, 0], [0, 20, -47, 0]];
    const poses = spectatorPoses(row);
    const shade = (venue: 'clay-sunset-arena' | 'timber-hall', ids: number[]) =>
      spectatorSection(venue, new THREE.MeshLambertMaterial(), row, poses, ids, false)
        .geometry.getAttribute('audienceCover');
    const deck = shade('clay-sunset-arena', [0, 1, 2]);
    expect(deck.normalized).toBe(true);
    expect(deck.getX(0)).toBe(0);
    expect(deck.getX(1)).toBeGreaterThan(0);
    expect(deck.getX(1)).toBeLessThan(1);
    expect(deck.getX(2)).toBe(1);
    expect(shade('clay-sunset-arena', [1]).getX(0)).toBe(deck.getX(1));
    expect(shade('timber-hall', [2]).getX(0)).toBe(0);
  });

  it('distinguishes one-sided shade, end canopies and parked vaults', () => {
    const row: SeatPlacement[] = [[0, 20, 51, 0], [0, 20, -51, 0], [-46, 20, 0, 0], [46, 20, 0, 0]];
    const shade = (style: 'lagoon-arena' | 'bay-stadium' | 'bay-blue' | 'queens-grandstand') => {
      const mesh = spectatorSection('hard-open-arena', new THREE.MeshLambertMaterial(), row, spectatorPoses(row),
        [0, 1, 2, 3], true, style);
      const values = Array.from(mesh.geometry.getAttribute('audienceCover').array);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      return values;
    };
    const queens = shade('queens-grandstand');
    expect(queens[3]).toBe(0);
    expect(queens.slice(0, 3).every(v => v > 0)).toBe(true);
    const lagoon = shade('lagoon-arena');
    expect(lagoon.slice(1)).toEqual([0, 0, 0]);
    expect(lagoon[0]).toBeGreaterThan(0);
    const vaults = shade('bay-stadium');
    expect(shade('bay-blue')).toEqual(vaults);
    expect(vaults).toEqual([0, 0, vaults[2], vaults[2]]);
    expect(vaults[2]).toBeGreaterThan(0);
  });

  it.each(['front', 'back'])('keeps crowns and soles inside every %s crop in the shipped atlas', async view => {
    const indices = Array.from({ length: 16 }, (_, i) => i);
    const mesh = section(indices, Uint8Array.from(indices));
    const frames = mesh.geometry.getAttribute('audienceFrame');
    const styles = mesh.geometry.getAttribute('audienceStyle');
    const { data, info } = await sharp(`public/assets/audience/spectators-${view}-1024.webp`)
      .removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const i of indices) {
      const cx = view === 'front' ? frames.getX(i) : frames.getZ(i);
      const y = view === 'front' ? frames.getY(i) : frames.getW(i);
      const bottom = info.height - y;
      const top = bottom - (view === 'front' ? styles.getX(i) : styles.getY(i));
      const radius = Math.abs(styles.getZ(i)) / 2;
      const covered = (row: number) => {
        let count = 0;
        for (let x = cx - radius; x < cx + radius; x++) {
          const p = (row * info.width + x) * info.channels;
          if (Math.min(data[p], data[p + 2]) - data[p + 1] < 80) count++;
        }
        return count;
      };
      expect(covered(top)).toBeLessThan(5);
      expect(covered(top + 8)).toBeGreaterThan(5);
      expect(covered(bottom)).toBeLessThan(5);
      expect(covered(bottom - 8)).toBeGreaterThan(5);
      for (const edge of [cx - radius, cx + radius]) {
        let clipped = 0;
        for (let row = top; row < bottom; row++) {
          const p = (row * info.width + edge) * info.channels;
          if (Math.min(data[p], data[p + 2]) - data[p + 1] < 80) clipped++;
        }
        expect(clipped).toBe(0);
      }
    }
  });
});
