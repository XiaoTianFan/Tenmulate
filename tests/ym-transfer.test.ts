import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MatchDetails } from '../src/match-replay/MatchDetails';
import { setLocale } from '../src/i18n/locale';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { sampleMatch } from '../src/match-replay/sample';
import { readMatch } from '../src/match-replay/readMatch';
import { openYM, primeYM, receiveYM, trustedReferrer } from '../src/match-replay/ymTransfer';

const bytes = new TextEncoder().encode(readFileSync('collaboration/match/example.json', 'utf8')).buffer;
const packet = { type: 'ym:open:v1', sha256: sampleMatch.sha256, bytes };
function connect(reader = vi.fn(readMatch)) {
  const { port1, port2 } = new MessageChannel();
  const controller = new AbortController();
  const result = receiveYM(port1, controller.signal, reader);
  const receipt = new Promise(resolve => {
    port2.onmessage = event => { resolve(event.data); port2.close(); };
  });
  return { send: (data: unknown) => port2.postMessage(data), controller, result, reader, receipt };
}

describe('one-time YM handoff', () => {
  it('accepts only the exact site origin or a missing referrer with a fixed target', () => {
    expect(trustedReferrer('https://www.yemendabi.com/en/history')).toBe(true);
    expect(trustedReferrer('')).toBe(true);
    for (const url of ['invalid', 'http://www.yemendabi.com/', 'https://www.yemendabi.com.example.org/',
      'https://www.yemendabi.com:8080', 'https://www.yemendabi.com@example.org']) {
      expect(trustedReferrer(url)).toBe(false);
    }
  });
  it('binds the verified match to its digest and acknowledges it once', async () => {
    const tx = connect();
    tx.send(packet);
    expect(await tx.result).toEqual(sampleMatch);
    expect(await tx.receipt).toBe('tenmulate:accepted:v1');
    expect(tx.reader).toHaveBeenCalledOnce();
    expect(tx.reader.mock.calls[0][0].source).toEqual({ kind: 'ratings', digest: packet.sha256 });
  });
  it('rejects changed bytes even with a well-formed digest', async () => {
    const tx = connect();
    tx.send({ ...packet, sha256: '0'.repeat(64) });
    expect(await tx.result).toBeNull();
    expect(await tx.receipt).toBe('tenmulate:failed:v1');
    expect(tx.reader).toHaveBeenCalledOnce();
  });
  it('discards malformed, oversized and cancelled transfers without reading a file', async () => {
    for (const data of [null, { type: 'ym:cancel:v1' }, { ...packet, sha256: undefined },
      { ...packet, bytes: 'https://example.org/analysis' }, { ...packet, bytes: new ArrayBuffer(0) },
      { ...packet, bytes: new ArrayBuffer(__MATCH_ANALYSIS_MIB__ * 1024 * 1024 + 1) }]) {
      const tx = connect();
      tx.send(data);
      tx.send(packet);
      expect(await tx.result).toBeNull();
      expect(await tx.receipt).toBe('tenmulate:failed:v1');
      expect(tx.reader).not.toHaveBeenCalled();
    }
  });
  it('primes once, even during a duplicate mount, and releases the unused validator on cancellation', async () => {
    const worker = vi.fn(), terminate = vi.fn();
    class Reader {
      constructor() { worker(); }
      terminate = terminate;
    }
    const post = vi.fn((_msg: string, _origin: string, transferred: MessagePort[]) => {
      transferred[0].postMessage({ type: 'ym:cancel:v1' });
      transferred[0].close();
    });
    const windowStub = Object.assign(new EventTarget(), { self: 1, top: 1, opener: { postMessage: post } });
    const controller = new AbortController();
    try {
      vi.stubGlobal('Worker', Reader);
      vi.stubGlobal('location', { hash: '#ym-replay' });
      vi.stubGlobal('window', windowStub);
      vi.stubGlobal('document', { referrer: 'https://www.yemendabi.com/en/matches/history' });
      primeYM();
      primeYM();
      expect(worker).toHaveBeenCalledOnce();
      expect(post).toHaveBeenCalledOnce();
      expect(post.mock.calls[0][1]).toBe('https://www.yemendabi.com');
      expect(windowStub.opener).toBeNull();
      await expect(openYM(controller.signal)).resolves.toBeNull();
      expect(terminate).toHaveBeenCalledOnce();
    } finally {
      controller.abort();
      windowStub.dispatchEvent(new Event('pagehide'));
      vi.unstubAllGlobals();
    }
  });

  it('closes a pending channel on navigation', async () => {
    const tx = connect();
    tx.controller.abort();
    expect(await tx.result).toBeNull();
    expect(await tx.receipt).toBe('tenmulate:failed:v1');
    expect(tx.reader).not.toHaveBeenCalled();
  });
});

it('identifies automatic YM verification separately from both manual imports in match details', () => {
  const noop = () => {};
  const details = (source: 'editor' | 'ratings' | 'ym') => renderToStaticMarkup(createElement(MatchDetails, {
    source, bundle: sampleMatch, index: 0, selected: 0, branch: null, close: noop, playAll: noop, reset: noop,
  }));
  try {
    setLocale('en');
    expect(details('ym')).toContain('SHA-256 from your YM match');
    expect(details('ratings')).toContain('SHA-256 you entered');
    expect(details('editor')).toContain('Opened locally from the video editor');
    setLocale('zh-CN');
    expect(details('ym')).toContain('已通过 YM 比赛记录中的 SHA-256 验证');
  } finally { setLocale('en'); }
});
