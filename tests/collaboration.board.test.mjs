import { describe, expect, it } from 'vitest';
import { emptyBoard, parseBoard, render, transact, transition } from '../collaboration/board.mjs';

const now = Date.UTC(2026, 0, 1);
const first = 'a'.repeat(32);
const second = 'b'.repeat(32);
const claim = ['claim', 'video', first, 'Export the fixture.'];
const other = ['claim', 'video', second, 'Check the export.'];
const release = ['handoff', 'video', first, 'Synthetic fixture ready for replay.'];
const claimed = transition(emptyBoard(), claim, now);
const end = now + 6 * 3_600_000;

// A second client commits after the first reader fetched its snapshot, before its write.
function contention(...interleaved) {
  let board = emptyBoard(), sha = 0;
  return {
    read: () => ({ board, sha, now }),
    write(expected, next) {
      if (interleaved.length) {
        board = transition(board, interleaved.shift(), now);
        sha++;
      }
      if (expected !== sha) return null;
      board = parseBoard(render(next));
      return ++sha;
    },
  };
}

describe('cross-project claims', () => {
  it('lets exactly one of two sessions claim a lane and refuses to displace it', () => {
    const remote = contention(other);
    expect(() => transact(claim, remote)).toThrow(/Lane changed/);
    expect(() => transact(claim, remote)).toThrow(/Already claimed/);
    expect(remote.read().board.video.note).toBe(other[3]);
    expect(() => transact(release, remote)).toThrow(/different owner/);
  });

  it('retries disjoint updates from independent sessions without erasing their notes', () => {
    const remote = contention(['claim', 'ratings', second, 'Check permissions.'],
      ['claim', 'replay', first, 'Review camera axes.']);
    expect(transact(claim, remote)).toEqual(claimed.video);
    const result = remote.read();
    expect(result.sha).toBe(3);
    expect(result.board.ratings.note).toBe('Check permissions.');
    expect(result.board.replay.note).toBe('Review camera axes.');
    expect(() => transact(claim, { read: () => ({ board: emptyBoard(), now }), write: () => true }))
      .toThrow(/confirmed/);
  });

  it('fences expired, released and blocked writers and requires an explicit takeover', () => {
    const check = ['check', 'video', first];
    const steal = ['takeover', 'video', second, 'Read prior work and continue tests.'];
    expect(() => transition(claimed, steal, now)).toThrow(/expired/);
    expect(() => transition(claimed, check, end - 1)).toThrow(/five minutes/);
    expect(() => transition(claimed, release, end)).toThrow(/expired/);
    expect(() => transition(claimed, other, end)).toThrow(/takeover/);
    const taken = transition(claimed, steal, end);
    expect(() => transition(taken, check, end)).toThrow(/owner/);
    expect(taken.video.owner).not.toBe(claimed.video.owner);
    const blocked = transition(claimed, ['block', 'video', first, 'Waiting on #5.'], now + 30_000);
    expect(() => transition(blocked, check, now + 60_000)).toThrow(/blocker/);
    expect(() => transition(blocked, other, now + 60_000)).toThrow(/Already claimed/);
    const resumed = transition(blocked, ['progress', 'video', first, '时钟校验已通过。'], now + 600_000);
    expect(transition(resumed, check, end)).toEqual(resumed);
    const done = transition(resumed, release, end);
    expect(done.video).toMatchObject({ owner: '-', version: 4, state: 'handoff', note: release[3] });
    expect(transition(done, other, end).video.version).toBe(5);
    expect(() => transition(done, check, end)).toThrow(/owner/);
  });

  it('round trips the draft label and multilingual progress while excluding hidden controls', () => {
    for (const note of ['Verified v1-draft.1 with CLI 2.46.', '已验证第一版，下一步测试回放。', 'Two-way transfer — checked.']) {
      const next = transition(emptyBoard(), [...claim.slice(0, 3), note], now);
      expect(parseBoard(render(next)).video.note).toBe(note);
    }
    for (const note of ['abc\u202Ertl', 'abc\u2066hidden', 'a\u2028newline', 'see example.org', '----', '# header']) {
      expect(() => transition(emptyBoard(), [...claim.slice(0, 3), note], now)).toThrow(/public/);
    }
  });

  it('keeps session keys local and fails closed on malformed or unsafe input', () => {
    const doc = render(claimed);
    expect(doc).not.toContain(first);
    expect(parseBoard(doc)).toEqual(claimed);
    for (const note of ['x\n## new section', 'https://example.org/private', 'name@server', first, 'x'.repeat(181)]) {
      expect(() => transition(emptyBoard(), [...claim.slice(0, 3), note], now)).toThrow(/public/);
    }
    for (const broken of [doc + 'other work', doc.replace('active', 'unknown'), doc.replace('2026', '99999')]) {
      expect(() => parseBoard(broken)).toThrow(/board/);
    }
  });
});
