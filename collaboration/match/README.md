# Match analysis exchange

[Coordination](../README.md) · [Propose a change](https://github.com/XiaoTianFan/Tenmulate/issues/5) ·
[JSON Schema](schema.json) · [Synthetic example](example.json)

**Proposed format** · `tennis-match-analysis/v1-draft.1` · singles, one source
recording per JSON. The editor, match service and simulator exchange these
files unchanged. The checker below runs independently of those services.

```text
                             ┌─ local file ──────────────────┐
Recording → reviewed export ─┤                               ├→ Tenmulate
     │                       └─ analysis attachment ─┐       │   ├─ recorded timeline
     └─ recording attachment ───────────────────────┴ match ─┘   └─ simulated alternatives
```

## Check an exchange

Use Node 24 in the Tenmulate checkout. In the [small checkout](../README.md#start-a-session),
run `npm ci --ignore-scripts` there first. The checker then runs offline.
With no arguments it reads the example. For your own round trip, pass the
two local paths. The downloaded file must match the first byte for byte.

```sh
node collaboration/match/check.mjs
node collaboration/match/check.mjs original.json downloaded.json
```

In a full Tenmulate checkout after `npm ci`, run
`npm test -- tests/collaboration.match.test.mjs` for changeovers, both
viewpoints, repeat uploads and conflicting revisions.

All projects should pin the same Tenmulate commit. Validate the
[Draft 2020-12 schema](schema.json) and the [semantic checks](decode.mjs).
Unknown versions or fields require review. Use bounded UTF-8 JSON, at most
32 MiB (33,554,432 bytes), with unique keys. Reject invalid input before changing saved data.
The byte ceiling is a reader limit. The draft, coordinate and point bounds,
source identity, revisions and example bytes are unchanged. Keep exports at
or below 16 MiB for older readers. Use a larger file only with updated
readers on the intended route. Never truncate a reconstruction to fit.
The CLI and browser share `decodeMatch(bytes)` in [decode.mjs](decode.mjs).
Hash the original bytes separately before using [view.mjs](view.mjs) for
point coordinates or simulation anchors. File I/O stays in the CLI.

The example is a synthetic excerpt adapted from the public video editor's
[generated practice study](https://github.com/XiaoTianFan/tennis-point-edit-review/blob/417512db6baa378b6e32c97e54e0fa19ff246877/demo/coach_demo.py).
Its recording identity uses the UTF-8 bytes of `synthetic recording identity`
followed by a single LF as a stand-in. No recording is distributed.

## Video editor · produce once

- Export from a current, reviewed snapshot tied to the original media. Leave
  the editable project, transfer archive, approval state and source unchanged.
  Omit names, accounts, filenames, links, embedded media and free text.
- Use stable opaque IDs. `analysisId` identifies the series. Start at revision
  1 with a null predecessor. A correction increments the revision and includes
  the preceding file's exact SHA-256 in `previousSha256`. Never silently reuse
  an ID for a different player, point or shot. A different source starts a
  new series. Keep the package digest outside its own bytes.
- `recording.sha256` and `size` describe the original file. `matchRef` is an
  optional opaque reference supplied by the match service. Use null for an
  unbound export. A direct import requires no account or recording URL.
- Use original presentation times in integer milliseconds from source time zero.
  Convert source seconds once. For variable frame rates use the presentation
  index. Preserve half-open point intervals `[startMs, endMs)`. Exclude edits,
  duplicate replays, overlays, slow-motion time and speculative detections.
- Keep points in play order and contacts in strict time order, with unique IDs
  across the package. `whole-match` asserts the complete point inventory.
  Use `excerpt` for selections. A point marked `complete` has the reviewed
  contact sequence starting with a serve. A `partial` point keeps known shots.
  A `gap` keeps its place with no shots and can have two null time bounds.
  Keep unverified winners and unknown ends null.
- `serverId` is the server for the point. A let repeats the attempt. A first
  fault advances to attempt 2, a second ends the point. Encode service misses
  as `fault`, aces as `ace`, and other successful serves as `in`. Other shots
  have null `attempt`. The package is evidence. Official scoring stays separate.

## Geometry and first-person replay

The source court origin is the net centre at ground level. Metres use +x to
the right when looking from the near baseline, +y toward the far baseline and
+z up. Resolve the original, unmirrored camera end per point using `nearId`.
`feetM` belongs to the hitter, `opponentM` to the other player at that instant.
Both and the optional bounce floor mark are ground-plane estimates.

A track contains ball-centre samples `[tMs, x, y, z]`, starting at contact and
ending before the next contact or point end. A single sample is only a contact.
Include a known bounce sample if the track spans it. Allow 10 cm for rounding
and measurement error at the floor. Use `estimated` for calibrated monocular
fits and `measured` only for independently measured 3D positions. Preserve
confidence and known timing error. Keep missing data null. Screen pixels alone
cannot establish airborne height.

| Viewer's end | Tenmulate world coordinates |
| --- | --- |
| Near | `[-x, z, y]` |
| Far | `[x, z, -y]` |

Apply the same transform to ball, feet and floor marks. Keep the selected
player at the near end after changeovers. If the end is unknown, preserve the
timeline and skip the first-person view. Allow play and seek by point. Show
gaps and uncertainty. Label interpolation or fitted flight as estimated.
Never substitute a random drill trajectory for missing evidence.

### Local replay and the shared attachment

An ordinary Match Replay visit starts empty. Choose **Upload JSON** to open
the analysis or **Open demo** for the built-in example. A verified YM handoff
can open its own match. Failed imports never fall back to an example.

The [local replay interface](../../docs/technical-architecture.md#local-replay-agent)
can take the same analysis bytes and a separate optional cues file bound to
their digest. Keep the cues, edit mapping, playback settings and output
receipts on the device. Neither reader needs them to read this draft.
Use the original recording identity for the shared attachment even when a
local comparison displays an approved edit. A view, an estimate or an
alternative shot cannot update the shared timeline or a result.

A possible alternative starts at the exact package digest, viewpoint,
point ID, shot ID and contact time. Offer options such as crosscourt or
down the line only with sufficient evidence. Label any simulated continuation,
allow return to the source and keep the original timeline and ratings intact.

## Match records · attach and retrieve

1. Keep media separate from official results. Either side may add, edit and
   remove attachments before scoring, during review or after confirmation.
   Score review applies to the result alone. Rejection of a pending result
   leaves the participants' media available. Media operations cannot create or
   confirm a score, send a score request, or change a rating or ranking.
2. A match can have multiple video links, original files and reviewed exports.
   Each JSON still describes one source. Use separate files for different
   angles. A video link is a viewing shortcut for people who can see the
   match. Never use it to authenticate a recording or fetch URLs from JSON.
   Restrict access to private files to authorized match participants. Share
   only material the participants have permission to share.
3. Accept an export without the video. Validate the declared recording identity
   and optional match reference. Bind an unassigned export privately, keeping
   the original bytes, digest and revision. Show a matching original only
   when its size and digest agree. If supporting import by remote URL, restrict
   hosts, redirects, sizes and types, verify the expected digest and keep an
   immutable snapshot. A watch link alone never satisfies this check.
4. Retry identical bytes idempotently. Compare revisions atomically within a
   source and analysis series. A reviewed export may be the first available
   version even if earlier edits stayed in the editor. Later revisions must
   follow the stored predecessor. Preserve previous uploads on append. Explicit
   replacements and removals must target the intended version and reject
   stale changes.
5. Reauthorize every download. Return the original bytes and expected digest
   through an authorized channel. Verify the digest before import and keep
   credentials out of the simulator. Honor removal, changed participation and
   loss of match access, including while transferring a file. Copies already
   downloaded require separate retention controls.

## First joint acceptance

The editor produces a synthetic export. The match service attaches and retrieves
it for an authorized user and rejects mismatched, revoked and conflicting
requests. Tenmulate compares the two byte streams, point identities, clocks,
court ends and gaps, then demonstrates a simulated choice and return to the
recorded point. Each session reports its own evidence in its issue. The local
test kit alone cannot establish that these product checks have passed.

Before stabilizing v1, agree on source verification for third-party video links,
coverage thresholds for continuous replay and the authenticated handoff.
Doubles analysis, joining multiple recordings in one timeline, camera changes
within a point and official score synchronization need separate design decisions.
