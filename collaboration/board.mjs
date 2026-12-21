// Standalone so each project can run the same reviewed copy without installing packages.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const repo = 'XiaoTianFan/Tenmulate';
const link = 'https://github.com/' + repo;
const path = 'repos/' + repo + '/contents/README.md';
const ref = 'coordination';
const hours = 6;
const lanes = {
  video: [6, 'Video analysis', 'Export reviewed points and preserve gaps.'],
  ratings: [7, 'Match records', 'Round trip the example with access checks.'],
  replay: [8, 'First-person replay', 'Compare two imports and verify both court ends.'],
  contract: [5, 'Shared format and coordination', 'Review proposed changes across all three projects.'],
};
const usage = `node collaboration/board.mjs status | key
node collaboration/board.mjs claim|progress|block|handoff|takeover LANE KEY "public checkpoint"
node collaboration/board.mjs check|guard LANE KEY
Lanes: ${Object.keys(lanes).join(', ')}. Read the guide before publishing.`;
const insist = (condition, message) => { if (!condition) throw new Error(message); };
const fingerprint = key => createHash('sha256').update(key).digest('hex').slice(0, 12);
const iso = time => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
const expiry = row => Date.parse(row.until.replace(' ', 'T') + 'Z');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const branch = (lane, owner) => `codex/${lane}-${lanes[lane][0]}-${owner}`;

export function emptyBoard() {
  return Object.fromEntries(Object.entries(lanes).map(([lane, [, , note]]) =>
    [lane, { version: 0, state: 'available', owner: '-', until: '-', note }]));
}

// The single human-readable Markdown file is also the compare-and-swap unit.
// Never rewrite an unfamiliar board or silently discard a newly added lane.
export function render(board) {
  const sections = Object.entries(lanes).map(([lane, [issue, title]]) => {
    const { version, state, owner, until, note } = board[lane];
    return `## [${title} · #${issue}](${link}/issues/${issue})

\`${lane}\` · **${state}** · v${version}

Session \`${owner}\` · Until \`${until}\` UTC

${note}`;
  });
  return `# Match replay · live board

[Start here](${link}/issues/5) · [Instructions](${link}/tree/main/collaboration) · [History](${link}/commits/${ref}/README.md)

Each claim lasts ${hours} hours. Past the UTC deadline, inspect the handoff and use an explicit takeover.
Use the board tool on main. Keep this branch separate from application code. Public, synthetic information only.

${sections.join('\n\n')}
`;
}

function validNote(note) {
  // Keep the ASCII hyphen last so it never forms a Unicode range.
  // Allow version numbers while excluding domains, links, mentions and paths.
  return typeof note === 'string' && note.length >= 4 && note.length <= 180 && note === note.trim()
    && /^[\p{L}\p{M}\p{N} .,!?()#'’+%–—，。！？、（）-]+$/u.test(note)
    && !/\w\.[a-z]{2,}|[a-z0-9]{32}|^[#-]+(?:\s|$)/i.test(note);
}

export function parseBoard(markdown) {
  const board = {};
  const pattern = /^\x60([a-z]+)\x60 · \*\*(available|active|blocked|handoff)\*\* · v(\d+)\n\nSession \x60(-|[a-f0-9]{12})\x60 · Until \x60([-0-9 :]+)\x60 UTC\n\n([^\n]+)$/gm;
  for (const [, lane, state, version, owner, until, note] of markdown.matchAll(pattern)) {
    const row = { version: Number(version), state, owner, until, note };
    const free = state === 'available' || state === 'handoff';
    insist(Object.hasOwn(lanes, lane) && Number.isSafeInteger(row.version) && validNote(note)
      && (free ? owner === '-' && until === '-' : owner !== '-' && Number.isFinite(expiry(row)) && iso(expiry(row)) === until),
    'Invalid board row. Read the live instructions.');
    board[lane] = row;
  }
  insist(Object.keys(lanes).every(k => board[k]) && render(board) === markdown,
    'Unrecognized board. Read the latest tool on main.');
  return board;
}

export function transition(board, [action, lane, key, note, ...extra], now) {
  insist(Object.hasOwn(lanes, lane) && /^[a-f0-9]{32}$/.test(key) && !extra.length, usage);
  const row = board[lane];
  const owner = fingerprint(key);
  const active = row.owner !== '-' && expiry(row) > now;
  if (action === 'claim') {
    insist(row.owner === '-', active ? 'Already claimed. Read the current checkpoint.' : 'Expired. Inspect the prior work before takeover.');
  } else if (action === 'takeover') {
    insist(row.owner !== '-' && !active && row.owner !== owner, 'Takeover requires an expired claim and a new key.');
  } else {
    insist(active && row.owner === owner, 'Missing, expired or different owner. Stop and re-read the board.');
    if (action === 'check' || action === 'guard') {
      insist(note === undefined && row.state === 'active', 'Resolve the blocker and post progress before publishing.');
      insist(expiry(row) - now >= 300_000, 'Post progress before publishing. Under five minutes remain.');
      return board;
    }
    insist(['progress', 'block', 'handoff'].includes(action), usage);
  }
  insist(validNote(note) && !note.includes(key), 'Give a short public checkpoint (4–180 characters, plain words only). No links, IDs, paths or keys.');
  const release = action === 'handoff';
  const next = {
    version: row.version + 1,
    state: release ? 'handoff' : action === 'block' ? 'blocked' : 'active',
    owner: release ? '-' : owner,
    until: release ? '-' : iso(now + hours * 3_600_000),
    note,
  };
  return { ...board, [lane]: next };
}

function github(method, input) {
  const read = method === 'GET';
  const args = ['api', '--hostname', 'github.com', '-i', '-H', 'Cache-Control: no-cache', '-X', method,
    path + (read ? '?ref=' + ref : ''), ...(read ? [] : ['--input', '-'])];
  const result = spawnSync('gh', args, { encoding: 'utf8', input: JSON.stringify(input), timeout: 30_000 });
  const status = Number(/^HTTP\/[\d.]+ (\d+)/.exec(result.stdout)?.[1]);
  if (status === 409) return null;
  insist(!result.error && result.status === 0 && status === 200,
    `GitHub ${method} failed (${status || 'check gh auth'}). Re-read status before retrying. Do not assume ownership.`);
  const now = Date.parse(/^date: (.+)$/im.exec(result.stdout)?.[1]);
  const data = JSON.parse(result.stdout.split(/\r?\n\r?\n/).slice(1).join('\n\n'));
  if (!read) return data.content.sha;
  insist(Number.isFinite(now) && data.sha && data.encoding === 'base64', 'Missing GitHub date or revision.');
  return { now, sha: data.sha, board: parseBoard(Buffer.from(data.content, 'base64').toString('utf8')) };
}

const remote = {
  read: () => github('GET'),
  write: (sha, board, action, lane) => github('PUT', {
    message: `Board · ${lane} · ${action}`, branch: ref, sha,
    content: Buffer.from(render(board)).toString('base64'),
  }),
};

export function transact(args, store = remote) {
  const [action, lane] = args;
  const initial = store.read();
  let current = initial;
  for (let attempt = 0; attempt < 4; attempt++) {
    // Only retry contention from a different lane. Never reapply a stale same-lane edit.
    insist(same(current.board[lane], initial.board[lane]), 'Lane changed. Read the new checkpoint first.');
    const next = transition(current.board, args, current.now);
    if (next === current.board) return current.board[lane];
    const written = store.write(current.sha, next, action, lane);
    current = store.read();
    if (written) {
      insist(same(current.board[lane], next[lane]), 'Write could not be confirmed. Stop and re-read status.');
      return next[lane];
    }
  }
  throw Error('Board busy. Re-read status and retry.');
}

function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8', timeout: 30_000 });
  insist(result.status === 0, 'Git check failed. Fetch origin and review the current branch, base and remote changes.');
  return result.stdout.trimEnd();
}

export function guard(lane, owner) {
  const name = branch(lane, owner);
  insist(git('branch', '--show-current') === name, 'Use your own branch ' + name);
  insist(!git('status', '--porcelain'), 'Review uncommitted files before publishing.');
  const origin = git('remote', 'get-url', 'origin');
  insist(git('remote', 'get-url', '--push', '--all', 'origin') === origin, 'Review the separate push URL for origin.');
  const project = /^(?:https:\/\/|git@|ssh:\/\/git@)github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(origin)?.[1].toLowerCase();
  const hub = repo.toLowerCase();
  const video = 'xiaotianfan/tennis-point-edit-review';
  // Keep the private repository name in its own environment.
  const ratings = process.env.TENMULATE_RATINGS_REPO?.toLowerCase();
  const expected = lane === 'ratings' ? ratings : lane === 'video' ? video : hub;
  insist(project && project === expected && (lane !== 'ratings' || ![hub, video].includes(project)),
    'Verify the project and lane. For ratings set TENMULATE_RATINGS_REPO privately to the approved owner/repo.');
  const refs = git('ls-remote', '--symref', 'origin', 'HEAD', 'refs/heads/' + name);
  const base = /^([0-9a-f]+)\s+HEAD$/m.exec(refs)?.[1];
  insist(base, 'Missing origin default branch.');
  git('merge-base', '--is-ancestor', base, 'HEAD');
  const published = /^([0-9a-f]+)\s+refs\/heads\//m.exec(refs)?.[1];
  if (published) git('merge-base', '--is-ancestor', published, 'HEAD');
  const paths = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean);
  insist(paths.length, 'No committed changes relative to origin.');
  if (project === hub) {
    const shared = p => /^(collaboration\/|tests\/collaboration[.-]|AGENTS\.md$|README\.md$|package(-lock)?\.json$)/.test(p);
    insist(paths.every(p => shared(p) === (lane === 'contract')), 'Split shared interface and simulator changes by owner.');
  }
}

function main(args) {
  const offline = args[0] === 'prepare';
  if (offline) args.shift();
  const [action, lane, key] = args;
  if (action === 'key' && args.length === 1) return console.log(randomBytes(16).toString('hex'));
  if (action === 'status' && args.length === 1) {
    const { board, now } = remote.read();
    for (const [name, row] of Object.entries(board)) {
      const state = expiry(row) <= now ? 'expired' : row.state;
      const owner = row.owner === '-' ? '' : ` · ${row.owner} · ${row.until} UTC`;
      console.log(`${name} · ${state}${owner}\n  ${row.note}\n  ${link}/issues/${lanes[name][0]}`);
    }
    return;
  }
  insist(['claim', 'takeover', 'progress', 'block', 'handoff', 'check', 'guard'].includes(action), usage);
  insist(Object.hasOwn(lanes, lane) && /^[a-f0-9]{32}$/.test(key), usage);
  if (action === 'guard') guard(lane, fingerprint(key));
  if (offline) {
    const current = parseBoard(readFileSync(0, 'utf8'));
    const next = transition(current, args, Date.now());
    if (next !== current) process.stdout.write(render(next));
    else console.error('Ownership verified for ' + branch(lane, next[lane].owner));
    return;
  }
  const row = transact(args);
  console.log(lane, row.state, row.owner === '-' ? 'released' : branch(lane, row.owner) + ' until ' + row.until + ' UTC');
}

if (import.meta.main) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
