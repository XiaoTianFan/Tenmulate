# Architecture

Tenmulate is a static React/TypeScript/Vite application with a Three.js WebGL 2
renderer. React owns configuration and low-frequency UI state; session planning,
physics and the simulation clock supply playback. There is no runtime database,
account service or remote motion-inference service. Optional pose and point analysis
runs locally in browser workers.

The active section follows the URL (`/quick-practice`, `/drills`, `/editor`,
`/video-analysis` or `/match-replay`). The legacy `/video-comparison` URL still opens
Video Analysis. Native links preserve modified clicks.
`useAppRoute` uses history pushState/popstate without remounting the shared court
provider or an opened comparison or replay session. Route changes flush editor
drafts and cancel pending launches. Root and trailing slashes canonicalize to a
section path. Vercel and the service worker use the same bounded navigation
fallback. Assets and venue-review retain their own responses. Direct comparison
and replay entry avoid preloading the rehearsal runtime.

## Ownership and data flow

| Area | Authority |
| --- | --- |
| Routes and configuration | `src/app/`, `src/components/`, `src/hooks/` |
| Authored drills, shots and defaults | `src/content/` |
| Court, camera and environment definitions | `src/domain/` |
| Trajectories and court collision | `src/engine/trajectory/` |
| Contact planning, recovery and session compilation | `src/engine/session/` |
| Scene, opponent rig and rendering | `src/engine/rendering/` |
| Sound palette, events and mixing | `src/engine/audio/` |
| Match replay, transport and simulation | `src/match-replay/` |
| Analysis exchange checks and coordinate conventions | `collaboration/match/` |
| Saves, migrations and draft recovery | `src/storage/` |
| Fixed UI and built-in content translations | `src/i18n/` |

`SharedCourtProvider` owns a persistent canvas/scene across setup, editor and
playback. Routes supply viewport slots rather than recreating the renderer.
Parking the court or hiding the document suspends work. Editing a zone previews
the gesture and commits its rectangle on release; cancelled gestures restore it.
The top-down player-camera marker follows the same commit-on-release contract.
It edits the authored position and yaw, independently of the temporary overhead
view; it preserves eye height, pitch and field of view.

Shot configuration enables both landing rectangles on the shared court.
Playback hides both before the first frame, including during sequence previews.
Each rectangle can occupy a full singles half-court.
At the net, the pointer's court position separates overlapping resize handles.
The white ring samples the first bounce on the simulation clock. A scheduled
intercept cuts off any later predicted impact. The ring holds for 400 ms and
fades over 200 ms, independently of trajectory lines and target visibility.

## Session planning

Quick Practice compiles incoming feeds and illustrative returns. Player-first
drills assemble openings, player contacts, opponent responses and camera events.
Both use physical trajectories and a shared movement/recovery planner. Ball pace
is independent of animation rhythm. Contact timing must satisfy the appropriate
bounce, height and travel constraints; infeasible authored setups report a problem
rather than fabricating a connection.
Standalone Quick Rally responses are solved only at set endings or failed links;
connected exchanges supply their own return. Seeded target draws retain their
original order even when a discarded standalone solve is skipped.

For connected exchanges, `incomingContact` records the release, net
crossing, bounce, rebound apex and intercept on the session clock. The
relative times and the ball position at the net are cached per immutable
flight before trimming. For automatic drives, `opponentStroke.ts` measures
lateral displacement from the achievable recovery position in the
opponent's handed frame. Beyond 32 cm to the forehand or 50 cm to the
backhand the wing is fixed. In between, both candidates compete on
grounded reach, time, travel and the cost of crossing the contact lane.
A forehand around a body ball needs time and space. The chosen stroke
fixes the contact offset, approach destination and clip for the exchange.

For a prescribed wing, `practiceLaneX` carries the centre of the authored
feed zone. Recovery can use that known lane to make space before the
split, subject to the same travel budget and any fixed home position.
It cannot use the sampled bounce or the eventual point of contact to
anticipate an automatic return.

Automatic opponent timing considers legal samples across the first rebound.
Quick Rally and player drills compare the horizontal move from the recovered
position to the hips implied by the racket offset. `contactHeight.ts`
splits the height difference into leg flexion and upper-body reach. The
planner charges for each, along with the cost of speeding up the approach
or swing. The requested interval helps choose between similar routes.
The radial distance from either starting position to the possible contact
circle bounds the effort before solving another outgoing flight.

The legal minimum is 35 cm for groundstrokes, 25 cm for drop shots and
half-volleys, and 65 cm for volleys. A half-volley must rise and prefers
the 65–80 cm window. For groundstroke and approach drives the compiler
first looks for a playable link at or above 65 cm. A natural incoming
flight can take a higher arc to the same target. On a long chase, the
drill planner also compares the cost of moving to that higher strike.

A ball that stays low can still be played. With automatic timing and a
natural reply, `defensiveSpin` changes a pickup below the drive window
to a slice at 1,100 rpm. The stroke choice, contact offset, outgoing
flight and next player's reception use the same spin. Exact replies and
explicit timing retain their prescribed spin. The ball always follows
the solved flight through contact.

When the player moves across the court between volleys, a reply to the
edge of a zone can force the opponent to retreat to give the player time.
For natural shots with automatic timing, the planner can test one nearby
aim for the preferred stance. The adjustment can move the target up to
35 cm within the zone. It must save about a step after accounting for the
next volley and the camera route.

If no shot connects, the planner tries the centre and inside of the zone
before adjusting the player's pace and spin. For the inside target it takes
the first launch that connects both shots and ranks the possible contacts
by comfort and distance. If that fails, the planner searches all launch
options for the original target. The selected flight sets the timing.

In a single-shot editor preview, the point's opening position stands in for
the previous recovery. The planner and playback share this origin. When the
available flight time is too short, the preview moves the starting stance
towards the chosen contact just far enough to keep the approach reachable.
Recovery after the strike still follows its outgoing angle.

`opponentRecovery.ts` estimates where the receiver will meet the previous
shot by extending its bearing beyond the bounce. It bisects a range of reply
angles, blends recovery depth between the net and baseline and limits the move
to the distance available before the split. The normal split begins about
170 ms before player contact. It stays neutral until after the cue. The feet
land a few milliseconds apart, with directional push-off starting about
125 ms after contact. A recovery still in progress can cover its last metres
during that split. An attacking serve or emergency interception can require
one continuous approach. Fixed feeds skip the hop when no move follows.
These timings and court bounds are animation heuristics. Scheduling and
playback both use the same route and release the feet after contact support
while the upper body completes its follow-through.

Seeded variation searches feasible candidates instead of stopping at the first
unsolvable random sample. Opponent contacts must be reachable while grounded;
where appropriate the planner waits for a later descending intercept rather than
lifting the model. Serve jumps use the authored airborne strike. Opening serves
preserve the authored receiving camera and incoming pace, including variation.

Workers keep expensive compilation off the UI thread. Exact-input caches and
in-flight deduplication let preview/configuration work prepare launch sessions.
Cancellation belongs to each subscriber; stale results cannot replace new input.
Continuous setup previews request future batches, while launched sets are finite
and honor repetitions/rest. Finite compilers publish an opening buffer before
finishing the session: two Quick Practice repetitions or one connected player event,
with additional lookahead retained behind an immutable playback boundary. Short
sessions can finish outright. Quick Practice prepares physics incrementally;
seeded return targets are drawn in their original order before linking starts.
The worker extends that same solve instead of recompiling shortened sessions.

Start subscribes before stopping preview/warmup subscriptions and transfers its
worker ownership to rehearsal. Preview readiness is not a launch gate. Edits
before entry cancel the captured launch; exiting rehearsal cancels unfinished
work. Only complete, valid sessions enter the completed cache. Later planning
failures pause playback with an error rather than presenting a truncated success.

The playable boundary excludes recovery toward an unfinished opponent stroke and
unfinalized camera exchanges. Appending results preserves the simulation clock,
renderer state and audio cursor. If playback catches up, the clock and audio
pause until more validated content arrives; an explicit user pause stays paused.
Seeks are clamped to the prepared buffer. Camera-motion controls rescale the
timeline without recompiling physics, and new variations also compile off-thread.

Quick Practice presents reps per set and set count, deriving the total for the
compiler and existing browser/project save format (`repetitions`, `workBlockSize`).
Legacy partial final sets retain their total until a set-size/count edit. Set
sliders commit on release so dragging does not repeatedly restart compilation.

## Practice and drill cameras

The chosen receiving position is an input to reachability and return selection.
The view generated after solving is presentation only. `practiceCamera.ts` uses
the final contact sample, a bounce before that contact when applicable, and the
arc of an overhead. Each approach and recovery fits the available time, speed
and acceleration. Normal steps follow a quintic curve. A long retreat under a
high lob has smooth acceleration and braking around a constant-speed middle
section. It leaves extra time to steady the view before contact. The receiver
compresses slightly at the split, reacts, moves, holds through contact and
recovers. An early feed can interrupt recovery. An unreturned ball loses
attention near the receiver plane.

Continuous preview fits its batch boundaries before building the camera path.
The three-batch window retains the first overlapping ready position and uses
the same absolute clock as the flights and opponent. Sampling has no frame
history. Seeking, rewinding and pausing keep the same framing at a given time.
The shared court owns the live movement intensity. It scales the output from
the launch view without replacing the session, restarting audio or changing a
saved preset. System reduced motion overrides it. Top-down editing bypasses it.

`cameraAttention.ts` blends directions from the eye to the opponent and the
ball. The projected angular separation gives a nearby ball meaningful weight.
A short window samples one resolved flight around the current time to smooth
the bounce. The window ends at interception. The virtual eye eases its turn
when the ball passes close by. The fixed horizontal field of view and current
aspect ratio determine the available pan and tilt, including room for the
opponent's feet and head. Automatic drill focus uses both flight directions.
Authored shot views, opening serves and explicit focus choices retain priority.

Studies of [serve returns](https://pubmed.ncbi.nlm.nih.gov/34616330/) and
[anticipation of shot direction](https://pubmed.ncbi.nlm.nih.gov/19201686/)
motivate keeping the toss, racket and whole-body preparation visible. Research
on [response timing](https://pubmed.ncbi.nlm.nih.gov/23362917/) and
[tracking a bouncing ball](https://pubmed.ncbi.nlm.nih.gov/31891654/) informs
the delayed lateral response and smoothed bounce. The delays, motion limits
and attention weights are viewing choices. The studies do not prescribe
camera settings or an optimal division of attention.

## Court and physics

Court-domain constants use metres and seconds. The net centre is the origin;
`y` is up and positive `z` points toward the opponent. The renderer and physics
share court coordinates. Moving the authored anchor changes the virtual receiving
position. Automatic framing leaves the flight and court dimensions unchanged.

The numerical flight model includes gravity, drag and spin-dependent lift.
Inverse solving fits a trajectory to the landing zone and shot constraints.
Natural rally shots check the landing rectangle during the speed and spin
search when the aim comes from that rectangle. The 18 cm tolerance around
the sampled aim can extend beyond it, so the solver, drill compiler and
Quick Rally also apply the same 4 cm margin at the zone edges. The physics
solver can fit a separate point outside the rectangle. Sessions still
validate the actual bounce against the configured zone.

The inverse solver for the first flight stores its state in local variables
using the same fixed step, drag, spin decay and lift equations as the sampled
forward model. The net crossing and bounce come from a single simulation
per launch angle. Natural rally shots reuse the winning flight for heading
correction and scoring. Wind requires a separate flight after aiming.
Natural and exact parameter modes retain distinct constraints. Player and
opponent balls use the same court-bounce response. Bounce factor is a practice
adjustment, not a ball-pressure measurement or a fixed rebound-height ratio.

### Calibration references and limits

The model is a rehearsal approximation, not an individualized biomechanics model
or a measured reconstruction of a particular venue. The following sources inform
calibration; their observations do not validate every simulation setting.

- [ITF technical booklet](https://www.itftennis.com/media/15639/2026-technical-booklet.pdf):
  reference ball-drop and court-testing methods. Reference-drop and angled court
  impacts are different checks.
- [Cross: Measurements of the horizontal and vertical speeds of tennis courts](https://www.physics.usyd.edu.au/~cross/PUBLICATIONS/23.%20CourtSpeed.PDF)
  and [Measurement of the speed and bounce of tennis courts](https://www.physics.sydney.edu.au/~cross/PUBLICATIONS/52.%20SpeedAndBounce.pdf):
  oblique restitution, grip and spin inform the coupled translation/spin response
  in `courtBounce.ts`; surface parameters remain representative calibrations.
- [Armstrong et al.: Lateral End-Range Movement Profile and Shot Effectiveness](https://pmc.ncbi.nlm.nih.gov/articles/PMC11730432/)
  and [Filipcic et al.: Split-Step Timing of Professional and Junior Tennis Players](https://pmc.ncbi.nlm.nih.gov/articles/PMC5304278/):
  movement and response-time context for player coverage, braking and split
  steps. Timing varies across players and game situations.
- [Benguigui et al. on Henri Cochet's theory of angles](https://pmc.ncbi.nlm.nih.gov/articles/PMC10858201/)
  describes the tracking evidence for recovering toward the angle bisector.
  The simulator approximates the available angles from court geometry.
- [First-serve return timing](https://pubmed.ncbi.nlm.nih.gov/34530683/) and
  [on-court split-step velocities](https://pmc.ncbi.nlm.nih.gov/articles/PMC5304280/)
  informed the delay from reading the ball to pushing off a staggered landing.
  [Stance under pressure](https://pmc.ncbi.nlm.nih.gov/articles/PMC7734511/) and
  [running forehands](https://pubmed.ncbi.nlm.nih.gov/32935627/) informed the
  changes in hip opening and braking. Tests of
  [open and square stances on lateral and diagonal runs](https://pmc.ncbi.nlm.nih.gov/articles/PMC12194768/)
  informed the distinction between a sideways cut and stepping into the court.
  Widths, step thresholds and carry distances are animation choices for this rig.

Coverage uses response delay, acceleration, speed and racket reach, constrained
by legal contact height and bounce timing. Its numerical assumptions live in
`PLAYER_COVERAGE`; they are not inferred from the viewer. An incoming ball can be
reachable while the subsequent return connection remains infeasible.

## Motion and assets

The active opponent model and motion manifests are
[`opponent-asset.json`](../src/content/opponent-asset.json) and
[`opponent-motion.json`](../src/content/opponent-motion.json). The renderer consumes
versioned GLB assets with source clocks, contact anchors and phase metadata.
Racket grip, anatomical lengths, floor contact and handedness must remain valid
after blending, world travel and IK. Runtime checks complement rendered review.
Only the active opponent bundle is precached; detailed attribution belongs in
[asset attribution](asset-attribution.md), not a duplicate asset-hash ledger.

The character builder reads the pinned base mesh, reference skeleton and motion
library listed in the [model provenance](../public/assets/opponents/tennis-athlete-v1.manifest.json).
Run `python scripts/characters/build_athlete.py` with NumPy 2 and the locked npm
dependencies to check the fit. Add `--install` to write the static character,
hashed bundle and active manifests. The builder maps joints by name, checks
inverse binds, subdivides long edges, turns fabric edges back to the skin
and fits the grip to the octagonal handle. It changes finger rotations on
the existing keys, preserving wrist tracks, racket sockets and stroke timing.
The browser needs no Python, mesh decoding extension or character texture.

Each stroke records its horizontal racket-face normal at authored contact as
`launchDirectionLocal`. `motionEvent` mirrors that axis with handedness and aligns
it with the resolved flight's initial velocity, including wind/spin compensation.
Unsolved planning candidates use the source-to-target bearing. The body root is
derived from the same rotated contact anchor: linked rallies keep their incoming
physical contact fixed. Opening feeds instead own an authored body position;
`resolveOpponentOpening` reconciles contact and flight in at most four solves,
retaining a matching source/trajectory pair on target retries. Both compilers and
the standalone editor preview use this shared event geometry.

### Composing a stroke

`strokePhrases.ts` defines timing guides in seconds relative to impact. A pair
places a source posture at a chosen time. A guide can also adjust the shoulder
in chest space, elbow flexion or forearm roll. The pelvis, trunk, hitting arm,
guide arm and wrist can have separate curves. A volley can set the wrist early
while the arm keeps moving forward. Both arms on a two-handed drive use the
same clock. The hitting arm passes through its calibrated source frame at zero.

`strokeTracks.ts` compiles these guides once when the rig loads. It interpolates
rotations on a common quaternion hemisphere and uses hinge and roll coordinates
at the elbow. `backhandGrip.ts` fits the guide arm to the handle in chest space
and releases it progressively. The slice uses a lighter hold near the throat
that ends before extension. `readyGrip.ts` rolls the strings upright around
the shaft and refits the hitting arm on cloned keys. Each clip blends out
of that grip as it turns and recovers it when the hands meet. The original
GLB tracks stay available for direct inspection. The mixer omits constant
tracks only when they match the loaded rest transform across the library.

`opponentTransition.ts` aligns the turn to the incoming flight, allowing a
minimum turn time on very short flights. The preparation clock joins the
forward swing at the same source time and speed. The torso can stay coiled
while the legs finish a run or a moving feed. Hip translation follows the
lower body. `strokeBody.ts` varies the loop, transfer and finish with the
available time, bounce phase, spin, height and stance. It advances the hips
on a drive about the base of the spine so the racket stays on its path.
The same approach leg supplies distance, direction and mean speed on both
sides of contact. The torso transfer fades to zero at the calibrated strike.
When the scheduler speeds up a drive, the shoulders begin to open
earlier and keep turning into extension. The correction passes through
zero at impact and provides extra rim clearance on a low forehand.
The finish varies with the height of the ball relative to the authored
contact. On a low drive the racket clears the court before following a
lower arc across the body. The two-handed finish keeps both hands together
until the guide hand releases.
On a stretched return `runningContact.ts` keeps the lower body moving through
that instant. The travel curve reaches the original position at strike time
with positive velocity, then brakes during the follow-through. Recovery begins
from the actual stop. A settled shot retains its stationary contact. Neither
choice changes the ball flight or requires a previous rendered frame.
The chest turns toward the selected side in preparation. The head
tracks the incoming ball separately. If the live ball is unavailable,
the net crossing and intercept still give the rig a sight line. The
head briefly holds the contact area before turning back into play.

### Foot placement and serves

`courtTravel.ts` integrates a bounded push and brake, with an inverse for
partial recovery. The approach compares time after the split with the
minimum travel and preparation times. On a close, unhurried ball the hips
can shift up to 8.5 cm over planted shoes before a low adjustment. Only
spare time delays the feet. A longer approach can use a second push to
adjust for the bounce. Small recoveries can extend into spare time before
the next split without changing its timing.

`opponentFootwork.ts` and `opponentSteps.ts` cache a finite sequence of
plants per leg and hand. Each lateral step opens the leading thigh and
draws up the trailing leg. Distance and pace control the number of pairs,
reach and clearance. The solver lets the pelvis follow the midpoint of
the feet slightly and eases into each leg's reach limit as support changes.
A crossover connects steps on an intermediate route. A longer run turns
the pelvis and alternates strides on two tracks. For a long diagonal run
ending in a plant, distance from each end of the route times the turn.
A shorter penultimate stride leaves the outside shoe a clear path to brake.
Ordinary retreats keep facing play and preserve lateral room across the
court as well as across the direction of travel. A deep lob past a player
in the forecourt uses a drop step and a second pivot under the ball.
The first and last plants use the rig's actual release and entry supports.

`recoveryTiming` supplies the same movement budget to search and playback.
After scheduling, `arrivalStance.ts` fits the preferred foot line to the
time left after reading the ball, the last stride and the intended shot.
A wide cut, retreat or turn against the run favours an open stance. An
advancing stride can provide the front plant even without an extra beat.
With time for a further step or a compatible forward stride, the front
foot can pass across the rear foot's downcourt line. The signed ankle
line is measured from the baseline toward the net in the stroke's
handed frame. Below 25° is open, below 50° is semi-open, up to 90° is
a step-in, and beyond 90° is closed. The fitted angle travels with the
arrival event through preparation, impact and release. An in-place turn
releases one shoe at a time. On a change of racket hand between shots
the recovery keeps its original handed frame until the split. The rig
switches support in the air, preserving the physical left and right feet.

`strokeSupport.ts` steers each lifted shoe along the run, then out into
the planted stance as the player brakes. Clearance accounts for shoe
heading and the distance between the two feet along the direction of
travel. A planted foot stays fixed. The pelvis turns independently of the
coiled shoulders until the receiving leg can take the load.
`opponentLegs.ts` solves two fixed segments for each leg. It projects
the toe direction onto the knee's possible bend circle, limits inward
collapse and separates the knees while preserving both ankle targets.

`contactOffset` loads a low shot during the last placement. A running
strike uses the braking foot because the second foot can still be airborne.
The trunk keeps part of the hip hinge through the finish and rises as
the support releases. Relative turn between the shoe line and the hips
is limited through both the plant and the first recovery step.

`strokeReach.ts` fits reach once per event. Rotating about the racket
normal keeps the launch direction fixed. For a low two-handed backhand,
the player steps closer, lowers the hands and tips the racket. With the
grip offset known, each shoulder-to-wrist distance constrains the
hitting wrist to a sphere. `pairedReach.ts` uses their intersection to
place both wrists on one arc, keeping the original elbow bends and
hand spacing. On a low slice the hitting hand tips the head below the
handle and the other arm can open for balance.
The rig restores the uncorrected pose before each absolute sample so paused
frames, seeks and rhythm changes cannot accumulate joint or foot offsets.

`openingFeed` identifies a fresh non-service ball in either compiler.
A linked `incomingContact` always takes precedence. The planner budgets
the turn and bounce before contact, including across preview batches
and after rest. `feedBall.ts` solves a short, drag-free throw backwards
from the strike using the selected surface's normal and tangential
response. Rhythm changes the gather and swing while the flight stays on
the simulation clock. The animation rejoins the authored swing before
impact. `feedArm.ts` solves the free shoulder and elbow to a palm offset
in the unmirrored frame. The outside foot sets during the turn and the
lead shoe lands on the rebound. The palm, free ball and outgoing flight
own successive intervals with one handoff at each boundary. Preview and
session audio share the bounce time, position and speed.

`serviceSteps.ts` sets the rear foot first so the other foot has room to turn.
The projected front edge of the shoe sets a small baseline clearance for angled
serves. Normal keeps a platform stance. Compact brings the rear foot up during
the toss. The trailing heel folds back before impact and the lead foot levels
out first for landing. Ankle pitch depends on the jump height and the space
under each shoe. The landing takes longer after a higher leap. The ball starts
in the hand. Its visible release offset from the wrist decays linearly through
the ballistic toss, preserving gravity and the exact impact point. The toss
uses source seconds so changing motion rhythm keeps the arm and ball together.
The outgoing flight still uses the physics clock. A forehand overhead enters
the high strike directly, with no service setup or service toss.

The timing guides are animation choices informed by research on
[forehand sequencing](https://pmc.ncbi.nlm.nih.gov/articles/PMC3761808/),
[trunk coordination after different approach distances](https://pmc.ncbi.nlm.nih.gov/articles/PMC12664330/),
[one- and two-handed backhands](https://pmc.ncbi.nlm.nih.gov/articles/PMC4306773/),
[racket motion at different impact heights](https://pubmed.ncbi.nlm.nih.gov/36395321/),
[volley mechanics](https://pmc.ncbi.nlm.nih.gov/articles/PMC13214886/) and
[serve phases](https://pmc.ncbi.nlm.nih.gov/articles/PMC3445225/).
They do not measure the user's technique or predict a player's shot.

### Court and materials

Six authored venue environments provide quality/performance variants. Court
geometry, ball state, targets and gameplay collision remain engine-owned.
Native and alternative surfaces share one mipmapped atlas of grain, skid marks
and wear in court coordinates. Hard, clay and grass shaders interpret that data
differently. Rain changes the finish outdoors. Static venue transforms are
frozen after loading. The crowd uses instanced, tightly cropped spectator cards
with eave shade and a stable per-seat appearance. The net, court markings and
bounce path use court dimensions from the simulation. Hardware, cloth, seams
and local occlusion are batched at venue load. The stadium board advances its
atlas coordinates only when the most recent launch speed changes.

The optional `environment.hardCourtColors` pair contains six-digit sRGB hex
colors for the court and run-off. The renderer keeps a linear RGB vector and
a luminance scale on each hard material. A zero scale preserves the authored
texture for that region. A custom pigment retains local texture variation
before applying wear, paint, light and shadow. Updating the uniform redraws
a paused frame without rebuilding the venue, shader, lighting or crowd. This
works on native hard slabs and alternate hard surfaces. Clay and grass
ignore the pair. The shared inspector and the compact preview dialog edit the
same state and use the existing WebGL context. A drill never owns the pair.

The hard-court Open Arena uses the glazed concourse as the visible front
of the second tier. The Blender generator omits the buried concrete face.
`standMaterials.ts` also removes it once at load time from existing exports,
where vertex quantization can put concrete and glass in the same depth range.

`standVisibility.ts` orders large opaque architectural meshes around the
court, tests conservative sector bounds and draws one contiguous range.
Compact seats use a similar count limit, while full seat meshes have separate
sector bounds. Each view restores the complete geometry for shadow passes.
The wind updates pennant vertices in the shader. A shared solar schedule
controls the sky, fixtures, glazing, crowd shade and projected shadows.

Ball orientation is sampled from absolute flight age. The renderer estimates
incoming velocity from the last flight sample and impact speed, then applies
the court impulse model at each bounce. The cached spin phases preserve seam
orientation through contact and seeks. Felt, recessed seams and ink share one
texture. The opponent uses one skinned draw for the body, eyes and kit. The
head joint carries the cap and eyes. Elbows and knees share vertices across
the bend. Linear vertex colors, a panel identifier and local seam distance
drive the material in bind coordinates. Screen derivatives soften distant
details. The string bed stays rigid on the racket.

Auto starts with performance assets for narrow windows and coarse touch devices.
That path and manual Performance cap the drawing buffer at 1.25 million pixels,
prefilter lighting at 128 pixels per cube face and use a 2048-pixel sun map.
Quality uses 256-pixel environment faces and up to 4096 pixels for the sun.
Gameplay caches the architectural shadow until the light direction, geometry
or roof visibility changes. The renderer releases the depth target indoors
and at night. One instanced batch projects the posed limbs and ball onto the
court under sun or fixtures and adds local occlusion at the feet and ball.
Motion review can enable full dynamic shadows. The venue viewer defaults
to Auto. Selecting Quality there enables dynamic shadows and refraction
through the roof fabric. Capture has its own cap.

Auto lowers resolution after three consecutive one-second windows below 52 fps
and recovers in smaller steps after twelve windows at 59 fps or higher. Venue
loads, hidden tabs, long gaps and capture reset the counters. WebGL context
restoration invalidates the cached shadows and prefiltered lighting.

## Sound and capture

A shared Web Audio graph follows the frame presented by the renderer. Playback
and preview sample the same contact and bounce times as the visible flights.
The cursor advances through the crossed interval only, skipping deliberate
seeks and stale gaps. A shared launch boundary keeps exactly one ball on the
strings when independently shifted times differ by floating-point rounding.
Long sessions search back by the longest complete flight in each immutable
batch, preserving overlap between independent feeds. A bounded decoded palette
supplies recorded contacts/crowds and synthesized bounces/environment layers.
Twelve recorded forehand/serve/slice contacts use seeded selection with recent-take
avoidance. Volley/drop-shot and overhead mappings are authored approximations.
Contact bytes load from a lazy application chunk; other palette assets use static
media delivery. The procedural fallback is distinct from recorded playback.

Bounces avoid adjacent repeated takes. Speed and surface shape their attack
and tail. Contact envelopes distinguish blocked volleys and cushioned drops.
Camera-relative distance and rear direction attenuate high frequencies without
delaying events. Independent 24 kHz stereo room, wind and rain loops use different
playback rates and seeds. Venue responses approximate reflections and ambience. Category levels, crowd enable and master mute share one visit-scoped
mix across setup and playback. Pausing, hiding or leaving a preview releases/fades
its sound without inventing impacts or changing ball timing.

Court capture reuses the canvas and post-effects audio mix across routes, with a
720p drawing-buffer budget and 30 fps ceiling. This local media stream is separate
from TV transport. Screen mirroring remains a device/receiver function.

## Match replay, free camera and video export

The tour evidence panel sums primary cue intervals in integer centiseconds.
Only frame traces count towards timed clips. A frame interval between contacts
must be 150–8,000 ms. The upper bound allows a high lob, bounce and recovery
before an overhead. It also bounds the incoming and reply filters.
A fully timed match must have a complete score, all played points timed, and no selection flag. The
per-match summary comes from the selected rows, with no extra network
request. Library totals use the optional clipCs, timedCs and completeTimedCs
counters in the index. Optional firstToLastCs sums the difference between
the first and last timed contacts per point at the clip's own frame rate.
Round the aggregate once. oneHitPoints counts the zero-span points.
The download uses firstToLastHitSeconds at six decimals. inferredGames
lists one-based set and game pairs. A flagged point exports gameInferred.
contactTolerance lists source-frame tolerances in shot order by point.
audioOnlyShots lists one-based off-screen shot numbers by point. Their
corresponding hit fields are toleranceFrames and audioOnly. All three
metadata fields are optional and preserve the underlying ordinals.
A recording may carry reviewSize and opticalSize
as native pixel pairs. A larger optical pass must use the same edit and
timebase. It cannot upgrade the primary timing or create tracked shots.
When landing sources overlap, the JSON retains both measurements and a
planar distance in metres. Film values use half metres, tracking uses
decimetres. Never sum overlapping counts to estimate spatial coverage.

The optional tour view under `src/match-replay/library` uses a versioned
public index and edition-pinned game records. An explicit library selection
or `?study=1` starts the index alongside the UI. The match list is usable
before any points arrive. The reader fetches one match, a head-to-head
group, a player's groups, or packed parts according to the selection.
Independent length filters skip point construction outside the requested
range. The source point number, service side and game position still count
every row. A search for the response to a previous point walks the full
sequence before applying the same bounds. Fixed publisher links (US Open, SRF, CCTV and Sky Sport)
require a known clip ID. Dailymotion accepts only a plain video ID under
its fixed video path. No video URL comes
from the index. New readers fetch `/tour-data/study-v7.json`. Shared point IDs skip
retired score entries and retain the original numbering for subsequent
shots. For a second correction, `insertKeys` maps the ordered `inserted` positions
to distinct stable suffixes. An omitted suffix cannot resolve to a different
stroke. Optional `eventTotal` counts points served by both players. In a
non-sparse chart, `scoreConflict` flags a discrepancy in either player's
service points played or won. Completeness filters exclude those charts.
Totals exclude records with ambiguous award accounting. Previous readers
retain a compatible edition at `/tour-data/study-v6.json`,
`/tour-data/study-v5.json`, `/tour-data/study-v4.json`, `/tour-data/study-v3.json`, `/tour-data/study-v2.json`, `/tour-data/catalog.json` or
`/tour-data/series.json` until they refresh.

A broadcast can show two distinct radar speeds on one point. The match
index stores the first fault and final attempt separately. Times refer to
the display, which can update well after contact. Match and player totals
count only the final attempt. The paired radar filter requires both
readings, with any speed range applied to the second serve.

For matches identified inside a broadcast covering several players,
a source link can open the complete bulletin. Use the time on the point
to find the match. Only reviewed CCTV report IDs resolve to a link.

When highlights omit strokes, the chart supplies the point sequence.
`partial` maps a point number to the source frames for individual visible
shots, if any. With `retimed` a cut or slow-motion sequence can show all
the contacts yet still lack a reliable clock. It can be found under the
fragment filter. The exported `partialFootage.editedClock` flag guards
against reading screen time as reaction time. The player never interpolates missing times into source data.
`trackingTail` allows one final miss after a tracked prefix on a timed point.
It contributes no extra coordinates. `eventPoints` preserves the source of
isolated event records in a mixed chart. The external chart ID is checked
separately from the match key, which remains stable for shared links.
When the catalog declares `playerChunk`, collect matches for either side
of that player in catalog order, including unselected editions. Each
`player/<player index>-<zero-based group>.json` holds one consecutive
slice of that size, with the last slice possibly shorter. Validate every
expected match before caching and restore the caller's order. All representations
share one validator and one per-match memory cache. Concurrent responses
share a main-thread time budget. Yield between matches during validation
and between small batches during search to let navigation interrupt both.
A fully received body stops the backup timer. If validation subsequently
fails, try the other origin within the same deadline. Older editions can
fall back to the original numbered parts. The site proxies only public
index and numeric data paths through `/tour-data/`. If the first request
stalls the reader tries the other origin, with a deadline covering the
body. A new selection cancels obsolete requests and searches. Only a
complete selection can report counts. A 2D canvas projects the same
world coordinates through the replay lens before any venue is ready.
An optional worker checks for accelerated WebGL on a disposable canvas.
Only a boolean leaves it. In Auto, a software renderer or a stalled probe
keeps the perspective view without creating a stadium. The rendering
preference is local to the browser and independent of the shared URL.
The URL records a selection and a point identifier. Personal matches, files
and local video identities stay outside this URL and the public reader.
The tour reader has no upload endpoint and cannot drive the recording API.

A chart preserves point order and gaps. Search separates score, serve,
point and shot constraints. Incoming, selected, reply and follow-up strokes
are offsets within one point. The sequence link intersects the result's hit
indices with a specific hitter, stroke, target and reply. Patterns deduplicate
point outcomes while retaining every occurrence for the shot queue.

Cross-point filters walk the original game once before applying current
point predicates. They check the point score in the same player's order,
service rotation and both shot records. Sparse selections also require
the response number in the match's reviewed `follows` list. A gap or
boundary resets the run. The queue counts only responses. Playing the
preceding point temporarily changes the court and recording link, and
keeps the response in the result list and shared URL. Match JSON records
the preceding point number when the same checks pass.

The comparison panel builds a new query from the active stroke's actor,
phase (serve, return, third, fourth, or fifth and later), previous stroke
family and direction if known. Serve and return also match service side
and known attempt number. The query excludes the active shot's execution
and subsequent results. Serve comparisons include the final attempt only.
Return comparisons require a recorded return stroke. Each group uses the
same search function for its counts and playback link. Unknown outgoing
targets can be selected explicitly. Pair and tour comparisons require
regular charts, with no weighting for missing records. Optional conditions
apply only observations through contact. Setup keys refer to i−2, incoming
ball keys to i−1, and stance or contact keys to i. A speed constraint is
offered only for the return. A query that uses the setup or compares
directions starts its shot playlist two contacts before the matching shot.

A rally can contain several sources. The player and match export use
`shotBasis` at the current stroke index. Landing evidence uses the same
priority as the renderer. Tracking takes precedence over film and manual
marks. A recorded stance, contact or bounce time does not supply a landing
coordinate. Prediction mode hides the badge detail until reveal.

Some games have a known early score and no record of the order of those
opening points. One consecutive group of unplayable entries in a regular
game can carry a null winner. The next pre-deuce score must account for
the exact number of missing points after subtracting known results.
The index `firstInGame` starts at one. `unorderedOpenings` gives
the win totals in player order. Those totals enter aggregate serving,
returning and match statistics once. These gaps break runs and have no
shot, score, winner, or pressure label for an individual point.

The tour renderer resolves recorded contacts, bounces, net crossings and
intervals before using estimates. In unmarked portions it uses chart lanes,
return depth, serve speed or attempt, surface and stroke class. The receiving
depth and pre-bounce speed priors are rounded from court marks and broadcast
contact gaps. A close-to-net position by itself does not imply a volley.
A specified bounce or reply time outranks the pace model. Keep these priors
inside the rendering layer. Search and exports of the underlying chart use
the observations. To evaluate changes, mask frame traces, tracked marks,
film estimates and hand annotations together, reserve entire matches, and
compare against held-out intervals and horizontal distances in court metres.

Incoming and outgoing time intervals use adjacent reviewed frame numbers. Two source clocks may
reference the same point. The selected recording determines the outgoing
link, and a second reference never doubles a result. Regular charts and
selected samples have distinct coverage rules. Game and match ranges group
the qualifying points. The shot queue traverses individual hits in order. Prediction uses that
same queue and hides shot descriptions until the reveal. The comparison
panel can add target=known to the situation. A session counts only first
answers per stable point ID and shot index. A reveal consumes the attempt
without increasing the denominator. The predict query flag stores no score.

The optional hands array follows the catalogue's player order. Directions 1
and 3 stay fixed in the chart. The opponent's playing hand selects their
forehand or backhand corner for the current and incoming shots separately.
Missing hands have no corner matches. Target wing never labels the stroke
a player actually chose.

The match map lays out game slots from the set scores and recorded games.
A bracketed match tiebreak takes one slot, and a retirement can leave a
partial game. Missing slots never create a point. Counts use playable rows
in the chart, the unique point numbers in the current query, or the rows
with linked video. Opening a score keeps the match and queues the game from
that point. Event and year select the venue before any colour overrides.
Custom court selection always takes precedence.

The timeline joins successive contacts. The light court, overhead map
and optional `ReplayCourt` share the point clock. Both rigs stay hidden.
The full venue joins after its first draw. An arena switch cannot advance
the point by more than 125 ms of wall time per animation frame. A change
in crowd state redraws a paused frame. Capture of personal projects still
waits for pending spectator artwork.
For a verified match, `aceLog` stores sorted credited and excluded point
numbers. Mismatched, absent or unplayed points never become non-aces. The
event field is independent of the chart finish, so a disagreement can be
studied without shortening the replay or changing a winner.
The court-end transform mirrors
both horizontal axes. Tracked locations, manual chart marks, video estimates
and contact times are independent optional layers. Missing fields are
modelled during playback only. The last hitter must lose the point for
a miss tag to apply. A shank or unspecified error without a landing gets a
flagged, illustrative finish. Observed marks, raw codes and search stay
independent of that fallback. A `tenmulate-tour/1` download includes the
original code, available evidence, provenance and explicit gaps. The local
picker recognizes the chart key, ignores embedded URLs and offers a link to
the public entry. A personal recording still requires the reviewed match
exchange and checked recording identity.

An ordinary visit starts in `ReplayEntry` with three actions. No player, renderer
or example is mounted. A user choosing the example triggers a dynamic import.
Its chunk is excluded from service worker precache and can be cached after
that first explicit use. A failed import or transfer offers the entry options
again. A valid YM handoff still takes priority. Closing a match returns to
the empty state. Local imports, the opt-in demo, agent jobs and YM transfers
use the same reconstruction and movie renderer. The example's ID or recording
digest identifies it even when selected as a file. The UI requires a separate
demo confirmation, labels the output and rejects that source for agent jobs.

Replay stores only scene preferences per starting court and the trajectory
switch in local storage. It validates preferences on read and falls back to
in-memory state if storage is unavailable. The selected venue provides the
visible surface and acoustics. The analysis surface still drives the
alternative-shot solver. Venue lighting, time and colors belong to this view
only. They never enter the imported package, reconstruction inputs, branch
solver or playback clock. The same court instance renders exported frames.

A cancellable module worker reads a local file, checks the byte limit, computes
SHA-256 and runs the same decoder as the [exchange CLI](../collaboration/match/README.md).
An authenticated transfer supplies its own digest before parsing. Only a successful
result can replace the active visit. The tab holds one immutable package and no
persistent import history. The match service owns authorization, revision
lineage and recording verification. Files do not trigger URL fetches or writes.

Manual selection, drag-and-drop and `load({match})` share the local
reader. The `tenmulate-match/v1` packet (at most 64 MiB) contains exactly
`schema`, `analysis`, `cues`, `cuesSha256`, `coaching` and `coachingSha256`.
The three documents are exact UTF-8 JSON strings. Digests cover their
decoded UTF-8 bytes. The analysis (32 MiB) goes through the normal decoder.
Replay cues (8 MiB) bind to its analysis digest, ID, revision and source clock.
The `courtside-match/v1` coaching document (12 MiB) binds to both documents
and their ordered points and contacts, including a local unnumbered opening.
The worker validates fields and keeps only the replay inputs, revision
and digests. It never installs a user profile or saves a local history.

The picker confirms the verified identity and counts before opening. The
short file fingerprint follows the whole packet through the visit. The
details panel distinguishes this from the underlying analysis digest.
The same reader accepts plain draft.1 analysis and a legacy
`tenmulate-local-replay/v1` file (48 MiB, same first four fields). A
second sidecar cannot override embedded cues. Transfer and folder follow
still use plain analysis bytes.

An optional browser File is verified against either the approved editor
metadata or the recording. `SyncedVideo` follows the replay clock with a
muted object URL scoped to that visit. It seeks on cuts and paused scrubs,
uses frame centres on CFR edits, corrects drift above 75 ms and blanks
unmapped time. Comparison export samples exact frames independently of
HTML video playback. Agent handoff and manual pairing use the same view.

When the user selects a review folder, read access lasts for this visit. Only
the next exact filename is requested, starting at `r0000000001.json`. While
the replay is active and visible it checks about every 2.5 seconds. After
decoding, both manual append and folder follow verify the revision number,
predecessor digest, recording identity, player order, surface and unmodified
point prefix. The comparison yields to playback during longer reads. Accepted
points keep their object identities and the existing clock. A missing next
file leaves the viewer waiting. A failed check leaves the last valid visit
available and disables automatic append.

Service worker updates install normally. During a transfer, an imported visit
or an open file dialog the app defers the automatic page reload until the next
visit. The fragment protects the lazy route before mount, then independent
in-memory holds cover the visit and its dialogs across section changes.
The holds contain no file or session data. The untouched sample can still
reload automatically.

A new tab on `/match-replay#ym-replay` consumes the static fragment, passes a
single MessagePort to the exact production YM origin and drops its opener.
The route primes a cancellable worker while the browser loads the screen.
The port queues the payload until a mounted consumer can verify it. Only
the one-use port carries private bytes.
YM checks both the sending origin and the new window, authorizes the participant,
and resolves the latest or explicitly selected analysis in one request. After
a final authorization check the origin transfers the analysis and digest.
Tenmulate applies the same byte limit, worker verification and decoding as a manual match download
before acknowledging the transfer. A timeout, navigation, cancellation or
failed check closes the channel. No user ID, match key, token or download URL
is part of the handoff. A missing referrer never relaxes the target origin.

The simulator materializes only the selected point. `pointView` transforms the
feet, track and floor from recording coordinates to world metres, resolving
the selected end on every point. The eye follows an interpolated path with a
short deceleration at the end of an approach. The gaze planner anticipates
supplied landings, releases attention toward the next hitter and accounts for
uncertainty, gaps and out balls. It smooths direction and framing in source
time, including before and after contact. A cold seek and a 30 or 60 fps
video sample evaluate the same view at the same timestamp and aspect ratio.
The neutral rig
uses source contacts as swing anchors and derives preparation cues from known
incoming shots. Its grip, poses and movement are estimates. The reviewed
contact time takes priority over overlapping preparation. The replay keeps
the racket hand consistent across the recording, including for sparse tracks.
An unmarked receiver can use adjacent positions within the same exchange.
A known far-side ball contact can anchor a model at an estimated arm's reach.
With a known end and only ball samples, both models can still use contact
anchors in orbit mode. Unlocated players wait in a neutral baseline stance.
A neutral stance alone cannot supply a camera or ground a shot simulation.
A shot can initiate recovery before the prior follow-through ends.

With `continuity` enabled (the default), `assisted` makes a display copy
of the selected point after applying any explicitly enabled projections.
It preserves supplied knots. It checks sparse spans, the recorded bounce,
and the time and position of the next linked opposite contact. A reviewed
support, stance or nearby position may anchor a missing endpoint. Only
after closer evidence runs out does it use bounded shot regions in
hitter coordinates or a constrained image lane. A known net or long
finish can support a terminal estimate. The display rejects conflicting
or implausible spans and respects point ends, live cuts, repeated serves
and second bounces. It does not insert a hit or promote a score, speed
or location into the source record. Turn off continuity to compare with
the unfilled tracks. The independent `projections` opt-in is unchanged.

The same path sampler feeds preview, cuts and movie frames. The plan
lists `repairs` and `gaps` by one-based point and shot, source contact
`tMs` and source interval `fromMs` to `toMs`. Each repair identifies the
least precise input in `kind`. `recovered` marks flights that originally
lacked a usable path. Count estimates separately from supporting evidence.
Review omissions and diagram-only clips as well as residual gaps.

First person animates the opponent alone. The viewer's service toss comes
from the timeline when a tracked ball is unavailable. Entering 3D creates
the near player with an independent mixer on the same neutral rig. The
near side solves its strokes in the far-side coordinate frame and rotates
the result by half a turn. A visible server's palm anchors the illustrative
toss before release. Returning to first person hides the near body and
shadow. In 3D, capture waits for both rigs and samples the chosen orbit.
Orbit constraints keep the lens inside the venue. First person needs only
the opponent. A camera change during inspection preserves source time.

Extra travel, acceleration and stroke speed are scoped to
replay. Normal practice keeps its movement limits. The two practice halls
share the indoor hard court, its anchors, net and coordinate transform.
`hardCourtStyle` preserves the original `paris` key for Practice Hall 1.
`air-hall` selects Practice Hall 2. The scene manager waits for the selected
enclosure before export, even when both choices share the same base court.
The dome uses an elliptical orbit boundary and pulls a low sideline camera
inside the chairs. Its neighboring courts are scenery. Hiding the roof for
the overhead view also hides hanging lights and divider nets.

Camera motion changes the immutable
orbit state in a ref. That invalidates one paused frame without advancing
either player's clock or duplicating the scene.

Indoor replay requests a precomputed Three r185 RoomEnvironment reflection
map alongside the venue. The 128 and 256 maps contain the same neutral
half-float values as the GPU convolution. Each file packs low and high
bytes of row deltas separately and uses gzip. The reader verifies the
content hash before decompression. The existing local calculation supplies
the first draw if the request fails or is late. Only the active size loads.
The two-entry service worker cache fills on demand. Regenerate with
`node scripts/bake-replay-light.mjs` using a developer Playwright installation
(`PLAYWRIGHT_MODULE` and optionally `CHROMIUM_PATH`). Review both output
digests and the GPU comparison before updating `roomMaps` or Three.js.

Where WebGL supports parallel shader compilation, replay queues the visible
materials before submitting the first court frame. The animation loop polls
live programs and then a first-draw GPU fence without blocking on the fence.
This keeps local import responsive while the court starts. Play and video
capture wait for the first frame. Both driver waits have time limits, and
leaving replay or losing the graphics context cancels pending work. During
graphics recovery the interactive clock holds its position. Browsers without
the extension use the ordinary render path.

The transport reads the presentation clock relative to the selected clip.
It keeps the original millisecond origin for seeks, frame samples and labels.
The renderer reads the clock every frame while React updates the transport
at most 30 times per second during playback. It reuses a paused frame and
uploads the guide only when its curve changes. Switching sections or hiding
the document pauses playback. Gaps use a separate notice timer with no
source time. A missing end suppresses the court view. A missing eye
position disables that first-person view but can still allow orbit mode.

The home orbit fits the available strikes once per uncut run, aspect and
venue. It uses the same lens through the run, with a 135° horizontal cap.
Contacts behind the lens cannot be fitted. Manual or explicit orbit
settings keep their own framing. Only enabled projections can affect the fit.

Ball sampling uses a binary search and monotone cubic interpolation, with
separate slopes at a bounce. A span over 400 ms remains blank. For a complete
in-play shot ending at a known bounce, a short gravity-based rebound may
connect it to a tracked return on that half within 850 ms. The fit must pass
distance and speed checks. These estimates never enter the original samples.
A known landing stays marked throughout the stroke. The ring pulses for
340 ms at impact. A floor sample at the exact bounce can fill a missing
horizontal coordinate pair. The trajectory switch affects only the path.
Distance scaling helps the ball and ring survive downsampling.

The replay clock schedules contacts and bounces up to 360 ms ahead in Web
Audio. A graphics stall advances at most one such interval per frame.
Seeking, speed changes, muting and route changes cancel pending voices.
The practice palette selects a strike using stroke type and approximate
pace. The current camera determines spatial balance. The scene owns the
listener pose and the active route owns the audio graph.

Alternative strokes use `simulationAnchor` with the exact file
digest, viewer, point, shot and source time. `resolveCourtFlight` checks the
net and landing for a single alternative. Its transport has a separate clock
and stores the source cursor for restoration. There is no scoring side effect.

### Local replay agent

On an active top-level `/match-replay` page, `window.tenmulateReplay` version 1
is available before any selection. It accepts native `File` objects. Use a
trusted build and an explicitly authorized browser context. This is an
in-page API, with the same trust boundary as other code in that page. There
is no local HTTP listener, path lookup, URL importer, automatic clipboard
read or message bridge for agents. The separate YM protocol is unchanged.
Manual, demo and pending YM sessions cannot be replaced through this API.

#### Browser discovery

[Agent instructions](../public/llms.txt) and `api.describe()` advertise
the reviewed file producer and available actions. **Copy agent prompt**
copies a fixed, localized request only. It includes no local data.

When the browser provides [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api)
on `document.modelContext`, the same top-level route registers two optional
tools. Closing or leaving the route aborts their registrations.

| Tool | Behavior |
| --- | --- |
| `tenmulate_replay_status` | Read the current state and `canPrepare`. Delivery always remains `unverified`. No file data or session keys are returned. |
| `tenmulate_prepare_replay` | On an empty page only, reserve a local file dialog. Return the required file roles with `opened: false` and `rendered: false`. |

For example, supply `fileKind: 'match'` and the full match file digest in
`sha256`, `viewer: 'B'`
(the second player in file order), `layout: 'comparison'`, `cut: 'highlights'`,
`actor: 'viewer'`, `stroke: 'return'` and `speed: 0.75`. When using an older standalone analysis,
omit `fileKind`, use the analysis digest and supply `cuesSha256` only for
a companion file. The first and last point are one-based and inclusive.
Optional `leadMs` and `tailMs` apply only to compact and highlight cuts.
The native tool accepts `minShots`, `guide`, an explicit `projections` opt-in
with a cues digest, and either `camera` for first person or `orbit` for court
layouts. These follow the file API ranges below. It stages the selection
at 960 pixels and 30 fps with sound off. Review or adjust it before export.
The staged dialog uses the same analysis importer, approved selection
checks and media verifier. Select the requested local files there and
choose **Open match**. A digest supplied by an agent proves byte identity,
not review or ownership. No tool accepts a path, URL, video contents, demo
shortcut, clipboard or arbitrary code. Use the file API below for unattended
exports. A browser with no tools still has the normal buttons and file API.
For an opt-in native registry check on a compatible isolated test browser,
run `TENMULATE_TEST_WEBMCP=1 node scripts/check-replay-agent.mjs` against
the loopback production preview.

#### File API

The following example assumes independent local digests, a known viewer ID,
an empty page and caller-provided `File` objects. The caller implements
`checkPlan` and `saveAndVerify`. Use the reviewed editor client for a complete
command that also checks video decode and publishes a portable MP4.

```js
const api = window.tenmulateReplay
if (api?.version !== 1 || api.status().state !== 'empty') throw Error('Use an empty replay page')
const loaded = await api.load({ match, sha256 })
const key = { session: loaded.session, sha256: loaded.sha256 }
try {
  if (loaded.matchSha256 !== sha256 || loaded.source !== 'agent') throw Error('Source mismatch')
  const options = api.defaults(key, 'A', 'comparison')
  await checkPlan(api.inspect(key, options))
  const plan = api.configure(key, options)
  await checkPlan(plan)
  const { file, receipt } = await api.render(key, original)
  await saveAndVerify(file, receipt)
} finally {
  await api.release(key)
}
```

For a local `match` File the expected whole-file digest is optional.
If the producer supplied one, compare it with `matchSha256`. The receipt
also gives `contactCount`, `coachingRevision` and `editorSha256` when
available. An older request can still use `load({analysis, sha256, cues,
cuesSha256})` with both cues fields omitted if unused. In both cases,
`loaded.sha256` is the analysis digest. `load` checks files in a worker and
returns the session, analysis ID, revision, point count, document digest,
recording digest and optional cues digest. Use the returned session and
digest together for every job operation. `status()` exposes state and progress.
While the state is `loaded`, `api.inspect(key, options)` checks the same
selection as `configure` without activating the renderer. It permits zero
frames for diagnosis. Call `configure` separately before a render. Both
summaries and the movie receipt include `review`, in source order. Each row
has one-based `point` and `shot`, the original `tMs`, `reason` and `retained`.
A gap has a null shot and may have a null time. A local opening serve counts
in the displayed sequence. These numbers never replace stable match IDs.
Rows cover every contact outside the 3D selection. A true `retained` flag
means its time is inside a retained interval, including diagram-only clips.
Reasons are `gap`, `tooShort`, `reset`, `filter`, `outsideCut`, `noFlight`,
`noView`, `unknownEnd` and `diagram`. The last reason identifies a usable
flight intentionally shown as events in a continuous diagram. Filters
take precedence over missing evidence.
Inspection after configuration is rejected so the previous plan cannot
be mistaken for the selection under inspection.

`contactIndex` maps every shot in the requested range, even when filtered
out. Join `point` and `shot` to `review`. Use `pointId` and `shotId` for
the exact source row. `origin` is `analysis` or `opening` (local cue only).
`tMs` stays on the recording clock. `clip` is one-based or null if cut.
`frame` is a zero-based output frame. Divide by `fps` to seek in the movie.
It is null for omitted contacts and when a retained contact has no output
frame within half a tick. Use the clip and recording time in that case.

`configure` validates one-based inclusive bounds and returns the source
clips, output frame spans, settings, skipped points and track, viewpoint and
selection counts. Reject a stale ID, hash, duration, empty selection or
unexplained loss before rendering. The user can cancel or take over the
review. For interactive handoff use `await api.open(key)`. Pass the exact
recording as a second argument for a configured comparison. Its length,
digest and video clock are checked before transferring control and again at
export. On success discard the key. The result includes `opened: true`,
`rendered: false`, `sha256` and `attachedSha256` (null without media).
The handoff keeps the selection and optional local file in that visit only.
Failed verification leaves the agent in control so it can correct the input.

| Field | Accepted values |
| --- | --- |
| `layout` | `pov` or `court` without media. `comparison`, `court-comparison` or `diagram` with one verified file. |
| `diagram` layout | Keep one event panel below the recording. Implies `retainTiming`. No camera, inferred trajectory or WebGL surface is used. Omit projections and orbit. |
| `cut` | `full`, `compact`, `highlights` or `editor` with a bound edit. Lead and tail are 0–10000 ms. Minimum shots 1–512. |
| `retainTiming` | Optional boolean for any comparison cut. Keep the verified video with discrete event diagrams during unsupported flights. |
| `projections` | Optional boolean. Enable only by request with local cues. The default uses reviewed tracks. |
| `actor`, `stroke` | `both`, `viewer` or `opponent`. `all`, `serve`, `return`, `forehand`, `backhand`, `volley` or `overhead`. Filters apply only to highlights. |
| Output | Width 640, 960, 1280 or 1920, 30 or 60 fps, 0.25–2× speed. Audio requires a comparison at 1×. |
| `camera` | Eye height 1.1–2.3 m, setback 0–2.5 m, horizontal field 50–135° or 0 for automatic, tracking 0–1.25 (default 1). Optional `ballFocus`, `opponentFocus` and `targetFocus` are 0–2 (default 1). Optional `splitStep` and `footwork` are 0–1 (each defaults to 0.25). Zero disables the corresponding motion. |
| `videoBelow` | Optional boolean for comparison and diagram layouts. True places the verified video under the reconstruction. |
| `venue` | Optional for 3D and first-person layouts. Use `practice-hall-1`, `practice-hall-2` or one of the six `VENUE_IDS`. An explicit choice applies only to the request. It leaves saved settings and match data intact. Omit for diagrams. |
| `orbit` | Optional in court views. Target `x` ±9 m and `z` ±18 m, `azimuth` ±180°, `elevation` 1–86°, `radius` 1.5–29 m. An optional `fov` locks the horizontal lens at 35–135° independently of `camera.fov`. Omit `orbit` for home framing. |

`render` checks media bytes before encoding. `cancel(key)` interrupts the
current render. A successful receipt includes the plan, byte count, codec,
movie SHA-256 and separate `verifiedOriginal` and `verifiedEdit` flags. Read
and verify the returned file before `release` disposes of temporary storage.
Never report a completed delivery from a site URL or an agent state. The
client must verify its saved copy, decode, timebase, dimensions and selected
audio. The opt-in `node scripts/check-replay-agent.mjs` test uses Playwright
only against a loopback production preview, with no external requests.

### Local replay cues

`tenmulate-replay-cues/v1` is an optional file of at most 8 MiB bound to
the exact analysis bytes, revision and ID. `reviewCues.ts` rejects unknown
fields and checks player, point, shot, contact and cut membership. The file
can supply hands, accepted speed and spin evidence, phases, response cues,
support positions, second bounces and continuity. A verified in-serve with an
unknown attempt can appear before a linked return in a partial point. This
presentation-only serve keeps a null ordinal. It cannot change coverage in
the source, issue a chart identity or anchor a simulated branch. A local
opening with `timingOnly: true` must have a null track. It can carry
observed image marks and height bands. It cannot supply a projected arc.

The optional `imageMarks` on a local shot contains `width`, `height` and
2–64 `[tMs, xPx, yPx]` observations before the bounce, next hit or cut.
Pixels are in the original camera image, measured right and down from the
top left. The marks require a source clock. They can coexist with a 3D track
but always come from the recording. They are never projections of that track.
Only the timing diagram reads them. The camera panel draws discrete samples
up to the current time, regardless of the selected court end. No sample
provides a height, speed, depth, camera position or synthetic reply.

Another optional shot field, `heightBands`, carries separate estimates from
the calibrated source. `contactCm` and `clearanceCm` are outward-rounded
integer pairs in centimetres or null. At least one is present. Contact is the
ball centre above the court. Clearance measures the bottom of the ball above
the cord. `visibleFromMs` is null without clearance. Otherwise it is a source
timestamp after the supporting net observations and before the bounce in the
same cut. The diagram gates each value on its own clock, even after a seek.
The ranges are sensitivity scenarios. They never drive the renderer, camera,
coverage or scoring. They may be present without `imageMarks`.
The diagram gives height ranges priority over hit-to-bounce intervals and
serve readouts. It shows these only after a recorded bounce. Serve estimates
use outward-rounded speed ranges. An observed response uses its own time and
is never labelled as reaction latency. Rings show support samples through the
current time with no extrapolation.

`projections` defaults to false. When explicitly enabled it can draw labelled,
lower-confidence estimates from the local file. A sensitivity screen and a
held-out image check can reject a projection even when its trajectory looks
plausible. No estimate replaces the shared track or feeds a score or metric.
The browser keeps sequence breaks at missing contacts, terminal events and
source edits. `movement.ts` uses accepted supports inside those spans.

Only an optional `editor` entry adds another video clock. It carries the MP4
digest, length, duration and chronological intervals. Each interval maps
`[fromMs, toMs)` of one reviewed point onto an equal-length `[inMs, outMs)`
of the approved cut. An unselected point or inserted hold can create a gap on
either clock. Intervals never overlap, reverse order or bridge a missing
source range. The pose stays on the source clock. Video and AAC use the edit
clock only for the explicit editor cut. A new CFR export also records
`frameClock: {fps: [numerator, denominator], frames}` and half-open
`[inFrame, outFrame)` picture ranges. The reader checks the MP4 presentation
timestamps against that grid. It resamples within each range and rounds
cumulative output duration once per cut. Each receipt echoes `editFrames`.
This prevents a fractional master time from showing the previous scoreboard.
At normal speed a complete, contiguous edit keeps one AAC clock through
point boundaries. Partial exports still exclude packets crossing a cut.
Older cues and original recordings use presentation timestamps.

No addresses, account identifiers,
local filenames, score approvals or editor snapshots enter this file. Keep it
out of YM, the follow folder and the shared analysis.

### First-person motion and the end of a point

Attention gains modify the phase-dependent gaze during preparation, contact,
flight and recovery. Tracking above 1 shortens yaw and pitch smoothing only.
Foot support and split cues take priority. Otherwise use opponent contact for
the split and linked foot displacements for strides. `headMotion` adds a
short pitch pulse to the vertical split, then combines stride height with
pitch and direction-dependent yaw. The stride ramps in and out over at most
160 ms at each end. The combined pitch offset stays within ±1.9°. Apply
these offsets to the first-person pose after gaze smoothing. The lens,
free court, shot evidence and ball stay independent of the effect. Sampling
source time keeps scrubbing, slow motion and export aligned. At zero on
both sliders the sampler is bypassed and the original pose is retained.

After the final grounded or net impact of a continuous shot sequence,
`afterImpact` samples a damped fall, rebounds and roll until the source cut.
A low, dense, descending wide miss within 120 ms of the ground may finish
the approach. The renderer and movie identify the simulated finish. This layer supplies no
track samples, impacts, sound triggers, statistics, score or extra coverage.
The original flight and its camera remain authoritative.

### Local replay export

Opening a match never starts a video job. The export dialog loads the
encoder and optional video tools on demand. The source layout checks the
exact file length, the incremental SHA-256 in a disposable worker and the
duration against the video presentation index. There is no remote video
resolver. The POV-only layout requires no original file.

`exportPlan` rounds the cumulative duration at each cut. It binary searches
the selected segments and keeps the original on its presentation timestamps,
including variable frame rate. The closest output tick samples the exact
racket pose at contact. Partial points keep only the supplied interval.
Gaps are always omitted. Normally intervals without a usable viewpoint
and flight are also skipped. With `retainTiming`, a verified comparison
can include these intervals if at least one timed hit exists. Compact and
highlight cuts keep only the eligible contact windows after filters, with
an explicit diagram segment for each unsupported hit. No lead or tail can
duplicate the preceding segment. Full and editor cuts can mix court and
diagram at the recorded event times. The lower
panel shows only available events up to the current time, discrete positions
at contact and known bounces. Unknown ends suppress the map. In the receipt,
`coverage.timingClips` counts whole diagram intervals, `renderedTimingOnly`
counts unsupported contacts (including mixed clips) and `selected` counts
3D contacts. A diagram-only comparison does not require WebGL. For 3D the renderer borrows
the current WebGL context exclusively, renders deterministic ticks and
releases its canvas on success, failure or cancellation. Per-point timelines
are replaced at cuts. No array of raw video frames is retained.

The compositor encodes each completed pair of panels with WebCodecs and
Mediabunny, preferring AVC in MP4, then VP9 or VP8 in WebM. In-memory output has
a 256 MiB encoded size budget checked at selection,
during encoding and after muxing. A narrower range can fit the budget.
Where the File System Access API allows, a separate user gesture selects
the extension and destination for a 2 MiB chunked stream. A file writer
opens on the first actual chunk, after verification and scene setup. Only a successful
finalize commits the browser's writable file. Cancellation aborts it even
when the muxer closes its own target. A second route uses an origin-private
temporary file on compatible browsers and checks estimated quota first.
Agent exports estimated at up to 32 MiB use the bounded in-memory route,
so a long 3D render of a short clip need not hold a writable file open.
Larger agent jobs prefer temporary storage and enforce the same 256 MiB
ceiling if they have to fall back to memory. The dialog removes temporary
files when closed and the agent removes them on cancellation or release.
A browser crash can leave temporary files. No user file handle is
persisted. Large jobs fail explicitly if no adequate destination is available.

Replay effects use the same impact palette, camera orientation and venue
response as playback. The exporter renders stereo at 48 kHz in two-second
blocks with up to two seconds of preceding reverb from the same point.
It interleaves 100 ms chunks with the video and discards history at cuts.
MP4 uses native AAC when available and loads a local WASM encoder on demand
otherwise. WebM uses Opus. Ambient and audience loops stay in live playback.

Original sound is opt-in. It replaces effects and copies only complete
packets within selected spans. Opus retains its point-relative presentation timestamps. Mono and
stereo AAC-LC use the nearest absolute 1024-sample position. Silent AAC
packets fill holes at edits to prevent sample-counting decoders from playing
later impacts early. Preview URLs are revoked when the result is replaced or
the dialog closes. Export never modifies a stored match.

Some WebKit readers can stall before metadata is available when the first
half second of a multitrack MP4 contains just one track. For reserved
fast-start MP4 with sound, `server/replayMp4.ts` sets an 80 ms chunk threshold
in Mediabunny's muxer. The encoder, packet timestamps and sample counts are
unchanged. The installed version has no public option for this interval.
The build verifies the locked version and emits the corresponding MPL source.
On upgrades, prefer a supported option when available and check both preview
and direct file output with sound, multiple cuts and 30 and 60 fps.

## Local video analysis

`src/video-comparison/` owns a separate review surface. Its lightweight shell is
bundled with navigation, so entering the page cannot suspend behind a codec download.
Playback decoders and the export dialog/encoders use separate dynamic imports,
requested on Play and Export respectively. Optional tool loads are cancellable at
the caller and time out after 20 seconds; late completion may populate the browser
module cache but cannot start canceled playback or reopen a closed dialog.
The playback clock starts only after its module is ready. A disposable
worker reads local File objects with Mediabunny and indexes video presentation
timestamps without decoding the video or uploading bytes. Frame rate is measured
from those timestamps; variable-rate clips retain their individual frame spacing.
Indexes are bounded to one million frames per clip. Twelve small local thumbnails
per clip form the overview lane, independently of the review video element. Up to
nine clips can be loaded. A zoomed lane debounces replacement thumbnails for its
visible source-frame interval and cancels obsolete work. Wheel/pinch zoom changes
only the view; pointer and keyboard range handles edit inclusive source indices.

Optional excerpt endpoints clamp every source-frame lookup. The shared range and
frame-boundary stepping use those endpoints, while contact timestamps stay absolute.
A contact excluded by an excerpt is intentionally not displayed; the nearest excerpt
edge holds instead. Crop rectangles are normalized in the oriented, unmirrored source.
Cards contain the cropped image using CSS; export clips the same normalized source
rectangle into a contained destination and mirrors it afterward. No source is modified.

`analysis/` adds opt-in, source-frame-indexed motion measurements. Selection points
and regions are normalized in the oriented, unmirrored source. A serialized queue
owns one disposable worker and one frame reader at a time. Cancellation aborts the
reader, closes samples, terminates inference and rejects stale commits through
per-clip tokens and per-track revisions. Jobs pause between frames during playback,
export, inactive routes and hidden tabs. No API/backend receives footage.

Point tracks require explicit start/end anchors on different source frames. Each
interval between manual corrections runs in both directions. The JSFeat tracker
uses nine-point pyramidal Lucas–Kanade flow checked by round-trip error. Translation
and similarity-transform proposals cover rotation/scale; weighted appearance matching
uses an immutable seed and two recent templates, updated only from unambiguous,
visually verified matches. Distinctive-color components add candidates for small balls
whose grayscale surroundings change. Search covers both the last observation and
prediction, so reversals are not excluded by the previous velocity. Expensive appearance
transforms run only around a few spatial proposals. Analysis stays at a 1280-pixel long
edge; reverse decoding retains four frames at a time. No new model download is required.

Each direction returns up to four spatial candidates rather than dropping every
ambiguous frame. A second-order, bounded beam selects a path from this evidence across
the range (24 states per observed frame), with exact manual anchors and robust motion
costs. Directional disagreement is resolved by the surrounding evidence, not by
discarding both matches or attracting points to an endpoint chord. A return-to-trend
filter rejects isolated bad matches while preserving visually supported multi-frame
loops. Sharp changes are inferred from stable incoming/outgoing velocities; contact
marks do not define motion boundaries and no turn annotations are required.

Only missing intervals need geometric reconstruction. Short gaps (up to 350 ms) use
observed endpoint tangents where available; longer gaps use explicitly uncertain
interpolation, which cannot recover unseen loops. A lightweight banded fit suppresses
small jitter but can move an observed position by no more than 0.75 source pixels;
manual positions and inferred sharp turns are unchanged. The trajectory, position
plots and exports use this same cached path. Inferred positions carry low confidence,
lighter solid trails, hollow markers and ≈ labels. No samples are extrapolated outside
the selected range. Continuity cannot prove target identity or recover hidden motion.

Round-trip proposal checks follow the
[OpenCV optical-flow example](https://github.com/opencv/opencv/blob/4.x/samples/python/lk_track.py).
Learned point trackers such as [CoTracker](https://github.com/facebookresearch/co-tracker)
remain possible research, but their supplied PyTorch/GPU pipeline is not a drop-in
replacement for this browser-only desktop/mobile budget.

A separate, opt-in pose worker loads a pinned MoveNet Lightning v4 graph through TFJS's single-thread WASM backend, avoiding WebGL contexts and cross-origin isolation. Worker entry points use static
runtime imports to avoid circular entry-module reinitialization in WebKit. It downsizes to a 640-pixel long edge, pads a moving crop to square and feeds
192×192 RGB. Every sample first inspects the full image, without user-region state.
Weak detections can retry automatically followed crops (at most three inferences
per sample), with torso center/scale gates for continuity. This is not persistent
person re-identification. Coordinates map back to the original source.
Draft samples at 15 Hz plus contact/end; full quality processes every source frame.
The worker finalizes observations before playback: unsupported one/two-detection
out-and-back excursions are rejected only with temporal support on both sides.
A separate repair pass interpolates missing joints relative to a visible parent
within 250 ms, or extrapolates limb offsets for up to 120 ms from two confident
observations. Estimates cannot seed more estimates; whole missing bodies and long
occlusions remain gaps. Unmodified observations (plus marked draft interpolation)
are retained for Raw plots.

Joint angles use confidence-weighted, source-time curvature regularization solved
with a banded Cholesky system in O(n) memory/time. A natural cubic curve through
those filtered angles supplies both angular derivatives, avoiding independent
finite differences of noisy keypoints. Degenerate projected limbs have no angle;
unsupported gaps split the curve. Endpoint accelerations are undefined rather than
reported as natural-boundary zeros. Isolated angle excursions are downweighted;
sustained changes and repeated turns are not capped by a fixed speed limit. The
worker precomputes all eight default 100 ms curves. Labels, default plots and exports
reuse those arrays; other plot windows use a cache keyed by series and frame index.
Estimated influence propagates to ≈ readouts. Skeleton estimates keep hollow/dashed
styling. All angles and full trajectory are on by default. Plot contact markers use
source timestamps independently of playback rate, linking and crop/mirror state.

Source series record packed x/y/confidence and explicit observed,
manual, interpolated or missing states. Limits bound jobs to 60 seconds/7200 frames;
UI limits six tracks and four plots per clip. Results are visit-only.

`PresentedFrames` publishes when the actual native seek completes or the decoded
sample is drawn, not when a cursor requests it. Card overlays subscribe to that frame. Plot cursors follow the requested review
frame: WebKit can defer a paused native seek while the video is scrolled out of
view. During playback the review cursor is itself published only after the shared
presentation barrier, preserving plot/overlay alignment. Data is immutable after completion, and local polynomial
fits for derivatives use real presentation timestamps. Continuous point paths permit
one-sided fits at endpoints and impacts; fits do not cross impacts. Acceleration exactly at an inferred impact is undefined. Missing pose samples and legacy sparse manual corrections
break fits. Estimated samples also mark derivative windows that depend on them.
Measurements remain in source pixels/seconds as review speeds change. Storage and drawing use image-down coordinates; plots convert vertical
position to height above the original image bottom, giving upward-positive vertical
velocity/acceleration. Motion configuration and plots have separate disclosures.
The renderer shared with export uses the same crop/mirror mapping;
optional plot panels use cached derived series. Export is a snapshot of completed
results and never calls inference. Body angles are image-plane projections only.

`dataExport/` provides section-specific numerical JSON downloads through an owned,
cancellable worker. Schema `tenmulate.analysis-data` version 1 uses explicit units,
source frame/time columns, null missing values and observed/manual/estimated states.
The worker snapshots completed data without transferring live buffers, decoding
video or rerunning inference; File objects, blob URLs and thumbnails are excluded.
Its output Blob is limited to 128 MiB. UI changes, removal, navigation and hiding
the tab cancel pending generation; object URLs are revoked on invalidation/unmount.
A ready link remains for browsers that require a second user gesture to download.

Motion exports retain pre-repair tracking evidence and direct pose model outputs
at detector sampling frames (including confidence below the display threshold),
separately from draft interpolation and stabilized coordinates. They include all
tracks/landmarks/joints regardless of visibility, source-time derived metrics and
both default stabilized and unsmoothed joint curves. Plot exports use `plotData`
at each plot's smoothing setting without display downsampling or zoom clipping.
Partial analyses are explicit. Series lacking retained evidence report null;
derived estimates are never relabeled as raw detections. None of these downloads
adds durable browser storage or an import format.

The analysis worker, TF runtime, graph weights and WASM are excluded from initial
imports and service-worker precaching. Optional assets use a bounded CacheFirst
runtime cache. WASM comes from exact npm dependencies; model hashes and attribution
are checked alongside lazy-import regression tests.

Contact alignment maps comparison time to source time as
`source = contactTimestamp + comparisonTime * clipSpeed`. Frame stepping uses
actual presentation boundaries; the shared step chooses the next/previous boundary
across all clips. Manual navigation seeks inside the selected presentation sample.
Continuous playback owns a clock outside React state; UI time reports never feed
back into that clock. Global playback speed scales comparison time and multiplies
each clip's speed in the source-time mapping. Rate changes re-anchor the clock
without resetting the contact alignment or current position.

Continuous playback uses one presentation clock for all clips. A refresh
selects the source frames for one instant and draws them together. The first
refresh across zero always presents the marked contact frames, subject to trim.
Shorter excerpts hold their edge pictures. A brief underrun holds the visible
group while the wall clock keeps running. The scheduler can omit intermediate
refreshes to catch up, or choose a nearby decoded instant when it covers at
least three quarters of the step. A stall longer than 250 ms restarts the clock
at the pending instant. The footer announces sustained waits after 300 ms.
Manual stepping, marking and export always use indexed samples.

The default path streams WebCodecs pictures through Mediabunny. Each clip primes
once and retains at most twelve samples with a target budget of
`min(16, 48 / clipCount)` MiB plus at most one review-size picture in flight.
The queue charges the decoded allocation and a minimum of 1.5 bytes per source
pixel. The display draws selected decoder surfaces directly. Obsolete frames
close without conversion. A picture larger than the clip budget becomes a
bounded canvas and the decoder surface closes immediately. A very large queued
frame can leave as soon as the display owns its pixels. Display area is unchanged
at up to 1280×720 pixels, preserving aspect and a maximum edge of 1920 pixels.
Browser-internal decoding, visible canvases and compressed input buffers use
additional memory. Analysis coordinates and export resolution are independent.

For a deep seek in supported length-prefixed AVC, `avcSeek.ts` can omit
pre-roll packets made entirely of disposable non-reference slices. It preserves
keyframes, reference pictures, parameter sets and the requested original frame.
A keyframe bitset collected during indexing costs one bit per indexed frame.
Timestamp, format or decoder anomalies return to the standard reader. This
optimization applies only to cards and playback. No proxy video is produced.

When a codec needs the platform player, switch the group at the last presented
instant. Where `VideoFrame(video)` is available, continuous muted elements
supply timestamped pictures. Each card keeps up to two surfaces within its
share of the budget. The group publishes only a common presentation interval.
Small speed corrections allow the decoders to converge. Missed contact or
an extended lack of matching frames triggers an indexed alignment. If playback
is refused or timestamped capture is unavailable, isolated paused elements
seek the indexed sample interiors. This path can be slower. Aborts release
decoders, pending samples and temporary local URLs.

Paused card review and full-screen marking share `useReviewPreview` / `ReviewSession`.
A source-indexed LRU stores navigation canvases (640×360 pixels of area,
aspect preserved) and selected detail frames, with a **48 MiB aggregate budget across all clips** and at most
48 cached frames per clip. A card retains its cache lease while playback or a
modal suspends its reader, so opening/closing the dialog can reuse those frames.
The final owner releases the cache on clip removal. Lost canvas contexts invalidate
cached pictures instead of presenting them. Metadata or `seeked` alone never
publishes a picture. Where available, the native video frame callback cross-checks
the presented picture against its indexed sample before paused review can cache it.
The first paused picture registers any presentation-clock offset from frame reordering.
A contradictory timestamp triggers a clean foreground retry. Missing callbacks on
paused players use a bounded wait. Drawing publishes the source frame for annotations.

`LinkedScrub` tracks one decode in progress and one replaceable destination
for a card or aligned group. During a drag it can show completed positions along
the gesture. On a large sweep, the scheduler can prefer a recently requested
group near a keyframe over a costlier seek, using up to 115 ms of cursor history.
A direction change can reuse a previous set of frame numbers if
all its pictures remain available. Up to 48 such positions contain indices only.
When the cursor stops for 65 ms, intermediate requests lose publication rights.
The exact destination takes priority. A resting position can use the original
decode at review resolution immediately, or refine a navigation hit after 180 ms.
A ready frame awaiting its peers is protected from speculative eviction. The last
two stops have eviction preference and still count against the same limit.
Pausing can reuse the visible playback canvas with no additional copy.

Marking prioritizes the selected
picture over neighboring frames. Locked streak and court-line dialogs skip
neighbor prefetch altogether. If one native seek already takes 180 ms or
longer, the card and marker stop speculative seeks for that file while
continuing to refine and cache requested frames. On such files the marker uses
a fresh native reader for each uncached measurement. The modal owns its current full-detail snapshot
for lens changes. On close, the pool can keep the last two marking pictures
across all clips for immediate reuse by subsequent markings. These count toward
the same 48 MiB limit and leave at least a third for navigation. Removing a clip
releases its snapshots. Navigation never waits for refinement.
Nearby prefetch favors the scrub direction, shrinking with active clip count.
A forward gesture reuses an open decoder for nearby targets. Reverse stepping
fills small ascending batches so neighboring pictures can share a keyframe seek.
Card speculation yields to active motion and avoids restarting the stream just
to fill a distant gap. No whole-clip cache is built. Measurement uses the original
source coordinates and sample indices, including variable-rate timing.

Two concurrent interactive reads allow both sides of a comparison to progress.
Other random-access work uses a separate serial priority queue. Interactive
requests interrupt background thumbnails. Samples close after snapshotting and
batch work yields between small groups of frames. Native fallback resumes at the
first undelivered frame. A canceled operation releases its decoder and closes late
results. Failed optional prefetch cannot replace a usable picture with an error.
Two readers at most stay warm: interactive readers idle out after eight seconds,
other readers after 1.5 seconds. Indexing is serialized separately
with a one-minute deadline. Filmstrips start after the card's first picture, use the
same fallback reader, and are canceled during playback, dialogs, route changes or
backgrounding. The native fallback is muted, inline, explicitly loaded/primed, then
paused and sought to the requested frame interior. It mounts a tiny render-viewport
surface in the active dialog or document; an off-screen card/thumbnail host can
report `readyState=4` while WebKit still produces black pixels. Native samples are
owned canvas snapshots so eviction or a subsequent seek cannot change them.

Canceling a session disposes inputs and queues; late decoded samples are closed and
cannot draw over a new session. Compatibility playback reports its performance
tradeoff without disabling synchronized review. Rotation and pixel aspect metadata
are applied when drawing; mirror/crop transforms apply to the review canvas.

Clips and alignment settings live only in memory for the current app visit. The
comparison surface remains mounted across navigation but pauses when hidden.
Removing a clip or unmounting the app cancels indexing/thumbnail work, releases
video decoders and decoded samples, and revokes object URLs. No footage or derived frames enter saves,
project-file middleware, service-worker caches or a remote service.

### Compatibility and comparison export

Container recognition, WebCodecs decoding, native video decoding, and output
encoding are distinct capabilities. MP4/MOV extensions do not specify the codec,
profile, level, bit depth or device decoder support. A successful native manual
seek therefore does not imply `track.canDecode()` will succeed. The reader tries
both decode paths, including recovery from runtime WebCodecs failure. Formats that
cannot be indexed or decoded by either path require conversion, typically to
H.264 MP4. Adding software/WASM codecs could extend local support at a download,
CPU and memory cost; server transcoding would require a separate upload service
and privacy model. Neither is part of the current local-only implementation.
See [Mediabunny codec support](https://mediabunny.dev/guide/supported-formats-and-codecs)
and [WebCodecs codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection).

Export plans snapshot included clips, contact marks, excerpts, crops, clip speeds,
mirror flags, time range and layout. Stable row IDs support arbitrary per-row clip counts;
moving a clip removes its old slot and any empty row. The compositor assigns equal
row heights and equal cell widths within each row, then contains each source at
its cropped aspect ratio. Image sheets instead flatten the chosen column order
and sample shared comparison times down the vertical axis.

The export dialog uses persistent random-access decoders for its timeline preview,
with native fallback when WebCodecs is unavailable. Requests are serialized per
clip and coalesced across rapid scrubs. A revision check prevents stale pictures
from replacing newer configuration or timeline requests. All clips finish before
a frame is composed. The preview and final render share crop, grid, label and
image-row drawing functions. Preview canvases are bounded to 1280 × 720; the output
uses the configured resolution. Starting export or closing the dialog releases
preview decoders. Preview playback is capped at 30 refreshes/sec and waits under
load; offline export preserves the chosen output FPS and duration.

Offline export uses the same indexed frame reader as playback, with monotonic
requests for each output sample. Decoding is concurrent across clips; rendering
waits for all pictures before writing a frame. The output clock is independent of
render duration, so native fallback latency cannot alter export speed or alignment.
Video encoding probes H.264/MP4, then VP9/VP8 WebM at the selected dimensions/FPS.
Mediabunny CanvasSource writes explicit timestamps and durations to an append-only
bounded output (fragmented MP4 or append-only WebM), without real-time screen
recording. A refresh/sample interval crossing zero includes the marked contact
pictures. Encoders and frame iterators are canceled on close, cancellation or failure.

PNG sheets keep common row timecodes and column headers. A logical sheet larger
than a safe canvas is partitioned into vertically consecutive pages, at most
8192 pixels per side and 16 megapixels each. A ZIP32 store-only archive groups the
already-compressed PNG pages; a single page downloads as PNG. Explicit work limits
(36,000 video frames, 10,000 image rows) and a 256 MB result budget bound local work.
Only an explicit download writes the result outside the session; outputs are not
persisted in app saves or service-worker caches.

## Persistence, localization and delivery

Production saves use versioned browser localStorage. Explicit configs are stored
per Quick Practice mode; unfinished editor drafts are separate from saved drills.
Saved browser overrides take precedence over bundled defaults. Reset config
restores the mode defaults without deleting overrides; saving explicitly replaces
them. Project-file writes are restricted to Vite development middleware and are
absent from the deployed application. There is no silent destination fallback.

English/Simplified Chinese fixed UI and built-in content share stable identities.
User-authored names, descriptions and cues are never translated automatically.

Vite produces static files with a service worker for cached/offline reuse. Optional
video decoder, export and indexing-worker chunks are excluded from installation
precache so they do not compete with first-page downloads. A bounded cache stores
their content-hashed JS/CSS after first use. Runtime assets and their cache policies
are versioned; uncached resources need a network.
Build and delivery commands live in [AGENTS.md](../AGENTS.md). Device and broader
acceptance limits are tracked in [open work](open-questions.md).

## Serve-speed reconstruction

`video-comparison/speed/` implements browser-only endpoint reconstruction, adapted
from Tennis Match Edit's deterministic `launch_speed.py` (see attribution). There
is no agent, visual model, upload or backend dependency. The opt-in module worker
handles line suggestions, camera fitting and explicit speed estimation in separate
cancellable instances. Completion, changed evidence, cancellation, page deactivation
and clip removal release the worker. Calibration and estimation retain the input
signature and frame-index identity.

**Detect contact and bounce** uses the indexed clip decoder with a cancellable
scan worker. The search covers up to three physical seconds around the playhead
inside the excerpt. The controller transfers at most 361 pictures in order, one
at a time at up to 1280 px on the long edge. Only five consecutive images and
bounded spot lists are needed. A saved calibration takes precedence. A provisional
local court fit can guide the detector and populate the card preview. No automatic
court observations are committed by the serve dialog.

Two-sided temporal contrast, yellow chroma and backlit silhouettes produce
candidates. Timestamp gaps and scene changes split sequences. A regular duplicate
cadence can adjust exposure times without renumbering the source. The search
associates the toss, a projected flight and a distinct rebound, then estimates
both change times by a joint fit with shared impact centres. It checks support
in each third of the flight, launch height, depth, rebound and separation from
an uninterrupted incoming arc. At 36 effective frames per second or below,
a brief rebound needs at least two clear observations after impact. A faint
incoming flight from the far end can also qualify when at least eight marks
cover three quarters of its frames, span all thirds, and have a clear toss
and sustained rebound on either side. Weak evidence leaves the manual flow available.
The user reviews contact then bounce. One final write replaces the ball set,
removes the old streak and updates the card contact. Cancel changes neither.
Each reviewed event retains the closest source index and an optional
`offsetSeconds` relative to its PTS. A manual replacement drops that offset.
Fixed cameras use fitted offsets before correcting for recording slowdown.
Two-reference mappings use picture timestamps. The original frame uncertainty
is still included. JSON distinguishes frame times from fitted trajectory times.

**Detect court lines** on the card starts a debounced
scan of the already painted, oriented, lens-corrected preview. It transfers one
RGBA copy capped at 1280 pixels on the long edge. No video file or model weights
are sent over the network. Local paired-edge contrast and density weighting
separate candidate paint from texture. Normal voting and a weighted orthogonal
line fit propose transverse and converging stripes. Candidate homographies are
scored against the rest of the court, including the centre line and doubles
alleys. Occlusion and boundary checks limit suggestions to reviewable spans.
A half needs evidence of the T or centre tick. Net tape, strap and doubles
post checks require local contrast at the projected locations. Singles sticks
remain manual. Calibration still checks the reviewed measurements independently.

The card keeps its preview tied to frame, trim, mapping, lens and crop.
The read-only overview and line list stay outside the dialog. Visible pairs
return to original source points with a resolution-dependent uncertainty
floor. Display mirroring applies only when drawing. Batch save fills empty
keys on the selected anchor and frame. A single-line dialog receives only
its selected pair. Clear and Cancel operate on the local draft.

Annotations use original oriented source coordinates, independent of crop/mirror.
Each baseline/service-line or net segment retains its source frame, annotation
precision and optional half-width span. Fixed views can mix frames across lines.
Both endpoints of a segment always use one frame. `courtCoverage` accepts the complete near
centre service segment, the far baseline, one other transverse baseline/service
line, and the net-centre vertical in reduced mode. Both transverse lines may use
half width. The far baseline must be distinct from the other transverse reference. The original three-cross-line/centre-and-side-support
coverage also remains available. The centre segment preserves semantic endpoint
order: (0, 5.485, 0) at the service-line T, then (0, 11.885, 0) under the net centre.
It is a 6.4 m reference, not an infinite-line constraint for arbitrary fragments.
Near service Y is 5.485 m, far service Y is 18.285 m. Any baseline/service half span
uses its centre and one singles sideline; the centre segment anchors side inference.
Without it, half spans retain the original two-full-far-line requirement.

The four-segment minimum with only one elevated point does not determine an unrestricted projective camera.
`reducedCamera` fits seven metric parameters: camera X/Y/Z, yaw/pitch/roll and log
focal length. It assumes square pixels, zero skew and a principal point at the
source-image centre. Physical search bounds place the camera above ground on the
near side, with positive observed depths. Deterministic multiple starts, weighted
Huber loss and damped finite-difference Gauss–Newton solve the nonlinear fit;
an undamped Jacobian rank check rejects missing constraints. Distinct poses remain
candidates, so the ambiguity margin also rejects near-equal camera solutions, not
only ambiguous half assignments. No side-support observations are fabricated.
Sparse sensitivity trials warm-start from the fitted pose and still check rank,
residuals and correspondence. Eight extra principal-point offsets span ±10% of the
source-image diagonal in each pixel axis. This conditional envelope does not
identify an unknown crop or guarantee camera accuracy; metadata and UI state the
assumptions. Full-width plus side-support evidence retains the existing unrestricted
3 × 4 projective fit. Without a side support, or with only half-width references,
the centre-assisted mapping uses the constrained metric fit. All marked lines
contribute. Full-width quadrilateral checks run only with two complete width lines.
Absent observations are never fabricated. Portrait source dimensions are accepted.
The court is 8.23 × 23.77 m, supports are 1.07 m high and the centre strap is 0.914 m
high. Doubles posts are 12.798 m apart; singles sticks are 10.058 m apart.

`courtControls` enumerates each half's left/right correspondence and, when only
one support is present, its side. With both supports, original-image ground ordering
sets A/B correspondence. Each candidate jointly fits the observed controls and is
ranked by standardized Huber reprojection loss. A gap below 9 between the best two
candidates is rejected as ambiguous; this is a deterministic margin, not a statistical
confidence level. Calibrations retain resolved sides, observed world control points
and coverage counts. Preview badges account for mirroring while exports retain
original-image/world sides. Individual removal invalidates calibration/results and
cancels obsolete worker jobs; incomplete coverage never reuses a previous camera.

For the unrestricted projective fit, weighted linear initialization is refined in image pixels using damped Gauss–Newton
and a Huber loss. Every observation, including downweighted endpoints, retains a
reported residual. All landmarks contribute to fitting; these residuals are fit
diagnostics, not held-out validation. Per-mark screen precision supplies a lower
uncertainty bound. Moderate mismatch produces a named review hint and raises the
perturbation scale; gross mismatch uses precision- and court-span-aware rejection
thresholds with the offending mark and error. Crossed full-width reference
quadrilaterals, coincident supports, insufficient net elevation and behind-camera
projections remain invalid.

For a moving view, each of two sets owns one source picture. Contact and bounce
are the defaults. The two ordered anchors must lie inside the flight and span
at least 25% of it. Each fit can use different controls. Normalize both matrices
to unit depth at net centre on the ground, then interpolate all 12 coefficients
by elapsed source PTS before lens distortion. This preserves height-dependent
projection of the airborne ball. Interior anchor times imply extrapolation at
one or both ends. A nine-landmark RMS court displacement above 20% of the image
diagonal rejects incompatible maps. The shift measured between the two actual
reference pictures is also compared to the root sum of squares of their
marking errors. This diagnostic precedes extrapolation so a short span cannot
amplify a tiny difference into apparent evidence of movement. Both sets are
perturbed independently and
re-fitted in sensitivity trials. When the optical centre is assumed, both views
share each trial's offset. The overlay reprojects world samples into the current
camera and displays observations on their own frames.

Optional centred radial correction
maps original image coordinates to a rectilinear approximation before fitting. For
`d = (image - .5) * (width,height) / (hypot(width,height)/2)`, use
`d_corrected = d * (1 + k*r²/(1+r²)) / (1 + max(k,0)/2)`, with `r² = dot(d,d)` and
`k ∈ [-.8,.8]`. This monotone map is invertible throughout the image and outside it;
it is a manual single-parameter approximation, not automatic lens calibration.
`Camera.p` projects to corrected coordinates; `camera.lens` records the inverse
needed for source-image overlays. Marks and reported residuals stay in raw pixels.
Contact and bounce rays use corrected pixels, while projected flight overlays are
inverted back to original coordinates. No crop, mirror or lens edit mutates footage.

The contact ray intersects a plane at the assumed depth inside the selected serving
baseline, solving lateral position and height together. The default is 0.5 m ± 0.2 m
inside the near baseline; users can adjust it or select the far end. Height is thus
derived from the elevated net calibration and contact pixel **conditional on depth**,
not independently observed from one view. The first-bounce ray intersects a
ball-centre plane 0.0335 m above the court. Airborne points are never mapped as if
they were on the ground. Source presentation timestamps
provide elapsed time, divided by an explicit recording-slowdown factor. Playback
rates are intentionally absent from this calculation.

A second ball centre on the contact image can constrain the launch instant.
Let Δ be the next local PTS interval divided by recording slowdown and τ the
time of closest approach to that centre along the outgoing projected path
within Δ. The model uses source pixels and accounts for lens and camera motion.
An unresolved or inconsistent mark is reported and ignored. Treating the
nominal picture time as the frame centre bounds contact advance to
[τ − Δ/2, Δ/2]. Without further observations the estimate is the midpoint τ/2.
Additional flight marks can adjust phase in this window via a robust bounded fit.
Reproject and refit until stable or four passes. Raw PTS remain unchanged. A
model time t maps to source PTS(contact) + hitOffset + (t − advance) × slowdown. Actual
shutter phase and exposure duration are unknown, so the sensitivity envelope
still includes the original frame uncertainty.

With at least four consistent intermediate marks spanning both halves of
the flight, a robust horizontal residual fit can support a circular ground
arc. The signed midpoint displacement uses the direction perpendicular to
the contact-to-bounce chord, bounded to 5% of its length and at most 0.9 m.
The solver uses arc length, the actual net crossing and the initial tangent.
JSON retains horizontal chord distance for compatibility and exposes the
tangent and bend when used. A straight-line trial remains in the sensitivity
envelope. Sparse or contradictory marks cannot add a lateral parameter.

In the vertical plane along the ground path, RK4 integrates gravity and quadratic
drag. A damped Newton solve recovers launch velocities that reach the bounce at its
measured time. Default drag is 0.020 /m. Without intermediate marks the central
zero-lift calculation is unchanged. With marks, bounded deterministic search fits a
signed effective Magnus coefficient (±0.04 /m) against original-pixel projections.
The acceleration is `u′ = -D*v*u - L*v*w`, `w′ = -g-D*v*w+L*v*u`, with
`v = hypot(u,w)`; negative L gives downward topspin curvature. Capped normalized residual loss establishes consensus.
at least 60% of marks must agree within three marking-uncertainty units (5 px floor).
Every excluded mark and residual is exposed, including in JSON. Flat evidence within
one uncertainty unit preserves L=0. A profile of accepted observations supplies an
additional lift sensitivity range. Camera/endpoints never move to fit flight points.
Only the final fitted central path must clear the net and avoid early ground contact. This does not implement the reference's
partial-flight optimization route or infer unseen bounces/sideways spin.

Deterministic sensitivity trials vary local frame timing (including VFR intervals),
contact depth, pixel/region marks, drag and lift, using parameter corners, independent
annotation perturbations and combined independent/correlated perturbations. Each
scenario re-derives contact height; both speed and height ranges are retained.
With corrections, warm-started least squares also refits accepted observations under
perturbed geometry/timing/drag; combined trials perturb their pixels. Trial paths
with independent lift variation remain in the envelope, preventing the fit from
hiding model sensitivity. Intermediate fractions use source PTS and scale with the
trial flight duration. No fit claims spin rate or a statistical confidence interval.
Perturbations touch only observed annotations. The trial count is 16 parameter corners,
8 per marked line, 8 ball-position trials and 64 combined trials, plus 8 optical-centre
trials for reduced cameras. Correspondence is
re-evaluated during geometry perturbations; ambiguity or a changed half/support side
rejects the estimate as unstable. This preserves uncertainty checks for reduced
geometry rather than treating a partial view as equally precise. The
reported min/max envelope includes net-collision variants with a warning. Numerical
instability or a range wider than half the central speed blocks reporting. It is
not a statistical confidence interval or a guarantee of real-world accuracy.
The panel presents ball marking before court mapping; annotations remain independent
until estimation. Preview overlays use the same result with the actual presented-frame
clock. Court lines and ball positions/flight have separate visibility flags. These
flags are excluded from the estimation signature, so toggling them neither cancels
a job nor invalidates its result. Saved measurement overlays are temporarily hidden
during annotation; only the active guide is drawn. Completing or cancelling the
annotation restores the selected overlay groups.
`SpeedMarkingModal` opens a full-viewport native dialog for each court/ball item.
Its lazily loaded `ReviewSession` shares the clip's bounded navigation cache with
the card and enables marking only for the actually drawn source frame. It owns
one current detail snapshot in addition to its share of the global cache;
VideoFrames close immediately. Interactive requests outrank background preparation
and filmstrips. The previous picture stays visible during an uncached seek, with a
250 ms delayed status below the timeline instead of a mask over the picture.
Background prefetch and detail refinement show no waiting status. Initial loading
and errors before the first picture still provide loading/retry feedback.
Lens edits redraw a snapshot without decoding. Optional WebGL warping owns one
context; a cached bilinear software remap, capped at 1280 px long edge, handles
unavailable/lost WebGL. Disposal releases snapshot, map and GPU resources.
The native fallback mounts inside the visible dialog so WebKit presents decoded
pixels even when its review region is scrolled out of view. A separate short-lived
reader prepares its thumbnail lane through the shared priority queue, without
moving the review frame; both readers release media elements and URLs on disposal.
The full-source canvas is displayed through the card's crop and mirror transform;
native fallback frames are painted into that same canvas. Annotation and draft
coordinates invert crop/mirror and lens correction while storing original normalized
coordinates and screen precision. Lens correction stays centred on the full image.
The magnifier samples the matching crop from that same canvas without a new bitmap.
Its `ClipTimeline` inherits the crop and marking bounds, reusing zoom/pan without trim
handles; review never drives linked playback. Background analysis and comparison
playback pause during marking. Closing releases the decoder, restores document
scrolling and returns focus; late tool loads cannot reopen the dialog.
Two releases establish a line. Subsequent presses choose the nearest endpoint in
display pixels on the selected line only. Dragging locks that endpoint
until release. Clearing re-enables the two-release gesture. Keyboard users can
select either end with 1 or 2. Ball contact, bounce and flight marks
commit the exact release position, including tiny adjustments; dragging moves a
single crosshair without forming or averaging a region. Screen/source resolution
still supplies an uncertainty floor without changing the saved point. Pointer
cancellation cannot commit a partial drag. A shared floating 4× canvas magnifier
samples the displayed frame for all court/ball markings and motion-tracking start,
end and correction selections.
In the court/ball dialog, a five-second stationary press also confirms the last
exact point. A two-CSS-pixel radius tolerates touch jitter; cumulative movement
beyond it restarts the timer. Confirmation consumes the press, so movement and
release cannot change the mark or place the next endpoint. Cancellation, lost
capture, blur, hidden document, resize, frame/readiness or geometry changes, and
unmount cancel the timer. Automatic confirmation leaves the draft local until Save.
Pending and completed modal endpoints/balls use crosses only; main-card overlay
markers are unchanged.
The magnifier respects the visible crop and mirror orientation, clamps the glass within the
picture, and uses the existing canvas without allocating a decoder. Canvas image
smoothing is disabled after every resize, and CSS pixelated rendering preserves
pixel boundaries when scaling the magnifier. The modal
passes its lens-corrected canvas; the inverse transform saves original coordinates.
Release, pointer cancellation or a frame change dismisses the glass; tracking
selection also resets an active gesture when frame readiness or crop/mirror changes.
Drafts and
lens edits are local until Save; frame/span/lens changes clear the active draft. Contact saves update the
ball annotation and synchronization anchor together; invalid subsequent endpoints
and flight checks are removed. All marking bounds respect the card excerpt; ball
bounds also respect contact/bounce order. Source frame IDs and timestamps are never
rebased to the excerpt. Existing annotations outside the crop/excerpt remain intact.
Short landscape layouts put controls
beside the picture; other layouts place the timeline below it.
The section's JSON export retains partial annotations, calibration, dimensions
assumed from standard court geometry, assumptions and checks, plus the complete
speed result. Model path samples carry world XYZ alongside image projections;
their 3D polyline arc length is separate from horizontal contact-to-bounce distance.
Physical flight time and source time are both provided using recording slowdown.
Court and ball overlay toggles share one row. Grid exports snapshot only a current
serve result via the pane's result lifecycle; stale/cancelled jobs never provide one.
Per-clip speed-label toggles default off and use the same cell compositor in interactive
preview, video and image sheets. Text renders outside crop/mirror transforms. It is
visible for `0 <= sharedTime / outputRate < 3`, bounded by the clip's excerpt end in
the shared clock; held end frames cannot extend it. Measurement edits invalidate
eligibility; visual overlay toggles do not.
Validation uses analytical ballistic cases and synthetic projected
courts with known launch motion; field calibration against radar remains open.

## Storage ownership and lifecycle

| Location | Role and retention |
| --- | --- |
| `src/`, `server/`, `scripts/`, `docs/` | Application logic, authored content and contracts retained in Git. |
| `assets/` | Venue Blender masters, textures, audience sources and provenance. Excluded from Vercel upload, but present in Git checkouts; ignored Blender backups can also live here. |
| `public/assets/` | Static delivery. Vite copies every file into `dist/`, including historical opponent bundles excluded from precache. |
| `artifacts/venue-build/` | Reproducible raw exports alongside historical models, validation records and visual evidence. These have different retention requirements. |
| `artifacts/character-source/` | Pinned source archive, extracted model, character masters and earlier evidence. The character builder reads the selected source model and the neutral rig in `public/assets/opponents/`. |
| `.tools/` | Installed Blender and its bridge; shared with the sibling laboratory. Tool installation and active bridge processes are independent of the web app. |
| `node_modules/`, `dist/` | Reinstallable dependencies and generated deployment output. Asset-authoring dependencies currently share the frontend installation. |
| Sibling motion laboratory | Recipes, fitting, source previews, motion candidates, editable masters and named comparison baselines. Its ignored `work/` and `output/` are not disposable as a whole. |

Local workspace bytes, deployed bytes, browser storage and decoded CPU/GPU memory
are separate budgets. Removing local intermediates does not reduce frame time.
Vite splits Three's core and WebGL modules from the practice code so the browser
can reuse them on subsequent releases when their exports are unchanged. The
service worker precaches only the selected opponent GLB. Venues load on demand.
Venue caching permits twelve model responses for thirty days, while audience and
audio caches have their own limits. These are entry/age limits, not byte budgets.
Browser drill/configuration saves are separate from these replaceable asset caches.

Inactive venues release geometry, materials, textures and instance buffers. During
a quality replacement, the old model stays drawable while the new model downloads
and parses. The download path retains chunks and then assembles a contiguous
buffer, so switch-time memory can exceed steady-state model memory. Adaptive
resolution and performance variants already exist; profile their behavior before
changing the renderer.

Audio has a 32 MiB decoded-buffer limit with 4 MiB reserved for transitions and
resampling. Contact WAV bytes also appear in a lazy application chunk to avoid
browser media requests. The public WAVs remain authoring/verification inputs;
removing one representation requires updating those consumers.

Each session compiler retains three completed exact-input results and one idle
worker. Practice preview, practice launch and player drills have separate compiler
instances. This bounds result count per instance, not retained trajectory bytes or
the number of concurrent distinct jobs. Cancellation remains subscriber-owned.

Content-hashed publication updates selectors without retiring older public motion
bundles. Historical bundles can still support laboratory evidence. A delivery
allowlist and an explicit evidence archive would separate these responsibilities;
changing precache rules alone does not shrink a deployment. Removing a tracked
binary in a new commit also leaves its older versions in Git history.
