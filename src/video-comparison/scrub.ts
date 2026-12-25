/** Only cards own pictures. Coordinates below are complete sets of source
 * frame numbers for one comparison instant, never independent approximations. */
export type ScrubReader = {
  steer(frame: number): void;
  hasPicture(frame: number): boolean;
  seekCost?(frame: number): number;
  stage(frame: number, ready: (ok: boolean) => void): void;
  show(frame: number): void;
  unstage(replacement?: number): void;
};
export type ScrubTarget = { id: string; frame: number };
type Group = (ScrubTarget & { reader: ScrubReader })[];
const same = (a: ScrubTarget[], b: ScrubTarget[]) =>
  a.length === b.length && a.every((t, i) => t.id === b[i].id && t.frame === b[i].frame);
const available = (group: Group) => group.every(t => t.reader.hasPicture(t.frame));
const between = (from: ScrubTarget[], candidate: ScrubTarget[], to: ScrubTarget[]) =>
  from.length === candidate.length && candidate.length === to.length &&
  candidate.every(({ frame, id }, i) => id === from[i].id && id === to[i].id &&
    (frame - from[i].frame) * (to[i].frame - frame) >= 0);

const SETTLE = 65;

/** One group being decoded, one replaceable destination. On a continuous
 * drag, publish complete groups as they become available. Reversing over
 * visited positions can also reuse groups still in the existing LRU. */
export class LinkedScrub {
  private readers = new Map<string, ScrubReader>();
  private latest: ScrubTarget[] = [];
  private current?: Group;
  private shown: ScrubTarget[] = [];
  private history: ScrubTarget[][] = [];
  private recent: { at: number; targets: ScrubTarget[] }[] = [];
  private changed = -Infinity;
  private settle?: ReturnType<typeof setTimeout>;

  join(id: string, reader: ScrubReader) {
    this.readers.set(id, reader);
    // A lazy reader can join after the first pointer event or a pause.
    const target = this.latest.find(t => t.id === id);
    if (target) reader.steer(target.frame);
    this.start();
    return () => {
      if (this.readers.get(id) !== reader) return;
      this.readers.delete(id);
      this.cancel();
      this.recent = [];
      this.history = [];
      this.shown = [];
    };
  }

  move(next: ScrubTarget[]) {
    if (same(this.latest, next)) return;
    const now = performance.now();
    const moving = now - this.changed < SETTLE;
    this.changed = now;
    this.latest = next;
    const group = this.group(next);
    if (!group) {
      this.cancel();
      this.recent = [];
      this.history = [];
      this.shown = [];
      return;
    }
    clearTimeout(this.settle);
    this.recent.push({ at: now, targets: next });
    if (this.recent.length > 12) this.recent.shift();
    for (const t of group) t.reader.steer(t.frame);
    if (available(group)) {
      this.cancel(next);
      this.commit(group);
      return;
    }
    // Once the cursor stops, discard pending intermediate seeks. A late
    // completion can populate the LRU but cannot publish a stale position.
    this.settle = setTimeout(() => {
      if (this.current && !same(this.current, this.latest)) this.cancel(this.latest);
      if (!same(this.latest, this.shown)) this.start();
    }, SETTLE);
    if (this.current && !between(this.shown, this.current, next) && this.shown.length)
      this.cancel(next);
    if (moving && this.retrace(next)) return;
    this.start();
  }

  private retrace(next: ScrubTarget[]) {
    // Revisit only points between the last visible instant and the cursor.
    // Never mix an old card with a different card's new time.
    let closest: Group | undefined;
    let nearby = false;
    for (const old of this.history) {
      if (same(old, this.shown)) continue;
      const inside = between(closest ?? this.shown, old, next);
      if (!inside && (nearby || !between(this.shown, next, old))) continue;
      const group = this.group(old);
      if (!group || !available(group)) continue;
      if (inside) closest = group;
      else nearby = old.every((t, i) => Math.abs(t.frame - next[i].frame) <= 20);
    }
    if (!closest) return nearby && !this.current;
    this.cancel(next);
    this.commit(closest);
    return true;
  }

  private cancel(next?: ScrubTarget[]) {
    if (!next) clearTimeout(this.settle);
    const current = this.current;
    this.current = undefined;
    for (const t of current ?? []) t.reader.unstage(next?.find(n => n.id === t.id)?.frame);
  }

  private group(targets: ScrubTarget[]): Group | undefined {
    if (!targets.length || !targets.every(t => this.readers.has(t.id))) return;
    return targets.map(t => ({ ...t, reader: this.readers.get(t.id)! }));
  }

  // During a large sweep, favor a recent cursor position with a much
  // shorter path from a keyframe. Each candidate was actually requested
  // by the user. Never substitute independent keyframes on different cards.
  private quickStop(latest: Group): Group {
    const now = performance.now();
    if (!this.shown.length || now - this.changed >= SETTLE ||
        !latest.some((t, i) => Math.abs(t.frame - this.shown[i].frame) > 36)) return latest;
    const cost = (g: Group) => Math.max(...g.map(t => t.reader.seekCost?.(t.frame) ?? 0));
    let best = latest, score = cost(latest);
    if (score < 45) return latest;
    for (let i = this.recent.length - 2; i >= 0; i--) {
      const { at, targets } = this.recent[i];
      const age = now - at;
      if (age > 115) break;
      if (!between(this.shown, targets, latest) ||
          !targets.some((t, j) => Math.abs(t.frame - this.shown[j].frame) > 20)) continue;
      const candidate = this.group(targets)!;
      const estimate = cost(candidate) + age * .55 + 12;
      if (estimate < score) { best = candidate; score = estimate; }
    }
    return best;
  }

  private start() {
    if (this.current) return;
    const latest = this.group(this.latest);
    if (!latest) return;
    const group = this.quickStop(latest);
    if (available(group)) {
      this.commit(group);
      if (group !== latest) this.start();
      return;
    }
    this.current = group;
    const ready = (ok: boolean) => {
      if (this.current !== group) return;
      const stale = !same(group, this.latest);
      if (!ok || (stale && performance.now() - this.changed >= SETTLE)) {
        if (!ok) this.recent = [];
        this.cancel(stale ? this.latest : undefined);
        if (stale) this.start();
      } else if (available(group)) {
        this.commit(group);
        if (stale) this.start();
      }
    };
    for (const t of group) {
      if (this.current !== group) break;
      t.reader.stage(t.frame, ready);
    }
  }

  private commit(group: Group) {
    this.current = undefined;
    this.shown = group.map(({ id, frame }) => ({ id, frame }));
    this.history.push(this.shown);
    if (this.history.length > 48) this.history.shift();
    for (const t of group) t.reader.show(t.frame);
  }
}
