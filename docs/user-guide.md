# User guide

Tenmulate is for shadow-swing timing, incoming-ball judgment and tactical mental
rehearsal. Use a large display and clear enough space for your full swing and
movement. The app cannot check your room or measure your actual stroke.

You can bookmark `/quick-practice`, `/drills`, `/editor`, `/video-analysis`
and `/match-replay`, open them in new tabs or use browser Back and Forward.
Refreshing keeps the current section. Reselect local comparison videos and
match analysis files after a refresh.

## Quick Practice

Choose the shot you want to practice. **Opponent shot** controls the ball coming
to you. Rally, Return, Volley and Overhead each have their own starting setup.
All four start with **Trajectory** off and **Shot interval** at **5.8 s**.
Saved setups keep their values. Use **Reset config** to try the defaults
for the current mode.

The interval sets the requested time between opponent contacts. In a
connected rally the opponent plays your return when the ball reaches the
racket. The displayed **Physical contact interval** can therefore be shorter
or longer than the setting.

1. Choose a mode, then adjust the incoming shot, pace, spin or timing if needed.
2. Drag a landing zone to move it; drag an edge or corner to resize it.
   **Top-down court** makes the opponent and zones easier to place. Drag the blue
   camera icon to move your receiving position; drag its direction handle to turn
   your view. Release to apply, or press Escape to cancel the drag.
3. Under **Practice set**, choose **Reps per set**, **Number of sets**, and
   **Rest between sets**. The total is calculated for you; a single set has no
   rest break. **Timing variation** remains under **Ball & rhythm**.
4. Select **Start practice** to begin a fresh timed set.

### Set your view

Choose a starting point under **Camera positions** below the preview or place
the blue camera in **Top-down court**. Use **Perspectives** to choose your
viewing direction and zoom.

The continuous preview and timed set both follow each shot. Watch the opponent
prepare, then pick up the flight and bounce. The view shifts toward the contact
area, holds through the hit and returns toward your starting position. A short
volley can cut that recovery short. On a lob, the view steps back and tilts up.
The camera keeps your chosen field of view throughout.

**Camera motion** starts at **25%** for a gentle shift. Adjust it in the
upper left of the player view or in **Settings** during a set. At **0%** the
camera stays at your starting view. **100%** gives the full movement.
Quick Practice and Drills share this setting while the app
is open. Changing it keeps the set running. Your device's **Reduce Motion**
setting temporarily fixes the view at 0%.

Very close balls, high lobs and tight zoom can put one subject outside the
frame. A wider perspective gives the camera more room. A missed ball can
continue behind you while the view stays on court.

[Compare 25% and 100% in the same three exchanges](images/practice-camera.mp4).
The top view uses 25%. The lower view follows farther as the ball approaches.
If a high lob leaves the top of the frame too early, try increasing camera
motion. In the [player-view frames](images/practice-camera.jpg), look for
the lob above the scoreboard, then compare the ball's position at the
same instant in Quick Rally.

### Read the court

The yellow zone is the incoming ball's landing area. The blue zone is the target
for your illustrative return. In Quick Practice and the drill editor, either
zone can span its [entire singles half-court](images/landing-zones.jpg)
(8.23 m wide by 11.885 m deep).
Drag opposite corners out to the singles sidelines, net and baseline. If both
zones meet at the net, start the drag just inside the colour you want to resize.
Serves stay in the diagonal service box.

Both targets appear only while you configure shots. They stay hidden during
[Quick Practice playback](images/practice-court.jpg), drills and sequence
previews, even when you pause.
A [white ring](images/bounce-marker.jpg) appears where the incoming ball
first bounces. It fades out within 0.6 seconds. If you volley the ball before
it lands, no ring appears.

**Trajectory** controls the incoming flight line independently of those zones.
Top-down editing shows incoming trajectories; the illustrative Quick Practice
return never shows its own trajectory line.

### Adjust hard court colors

Open **Venue** and select a hard surface. On a small screen, tap **Court colors**
in the court preview to adjust the colors while keeping the ball and court in
view. In **Hard court colors** choose one of eight combinations or edit the
two swatches. **Inside court** covers the marked court, including the doubles
alleys. **Surround** covers the run-off area. Each accepts a six-digit hex
value such as `#164D8F`. Both update the live scene. **Reset colors** brings
back the venue's original finish. Sun, shadow, lamps and wetness still affect
the colors you see.

Switching to clay or grass hides the palette. Returning to hard brings back
your selection. Colors are visual only. To change how the ball bounces in
practice, change **Surface**. Save the practice setup to keep your pair.

### Read the opening feed

When the opponent starts a point without serving, watch the free hand.
The opponent turns with the ball, pushes it down, steps in as it bounces
and hits it on the rise. The countdown sits to the side so you can see
the preparation. The same cues appear in continuous preview and drills.
During a rally the opponent plays the incoming ball directly.

![Four stages of an opening forehand feed, timed from contact](images/opening-feed.jpg)

[Watch three feeds at full and half speed](images/opening-feed.mp4),
including a left-handed feed for Volley and the first shot of Corner switch.

Across Quick Practice, Drills and Editor, the opponent turns its preparation and
racket contact toward the ball's launch direction. Groundstrokes, slices and
volleys also vary foot placement with the direction of travel and the time
left to plant. Serves keep their own toss and jump. Read the feet alongside
the racket and ball. Several stances can produce either a down-the-line or
cross-court shot.

**Reset config**, above Save config, restores the current mode's defaults:
camera, both zones, opponent, shot settings, timing, practice set and display/
environment settings. It does not erase saved configs; select **Save config** to
replace a saved setup with the reset one. **Reset view** changes only the view.

Your camera position represents your on-court receiving position. A ball may be
physically valid yet too far from that position to receive, or your return may not
connect to the next opponent contact. If edits produce an unreachable setup, Reset
config provides a working starting point. Natural trajectory fitting can adjust
pace/spin within bounds; exact settings can be impossible for a chosen target.

Rally connects exchanges. Return, Volley and Overhead use independent feeds with
an illustrative player response. Volley starts between the service T and net;
Overhead starts near the T with an upward view. Starting a set clears the preview
and resets the clock. A newly changed, complex setup can still need calculation.
You can start while the live preview is updating; preparation uses your current
settings. Editing those settings while preparing cancels the pending launch.
Practice and drills begin once their opening shots are ready; later shots prepare
in the background. If preparation falls behind playback, **Preparing next shots…**
appears and the clock waits, then continues automatically. A manual pause stays
paused. Skipping ahead reaches only prepared shots. If later settings cannot form
a valid sequence, playback stops with an explanation so you can return and adjust
them.
Older saved totals are preserved, including a shorter final set. Changing reps
per set or the number of sets switches that setup to complete sets.

## Drills and editor

Drills rehearse a sequence of **your shots**, with opponent feeds/returns and
movement between views. Choose an existing drill and **Edit drill**, or select
**Create new drill**. Opening **Editor** directly offers **Create new drill**
and **Go to Drills** unless a draft is available. Select a shot in the left
column to start the preview.

Open **Venue & court colors** in the drill library or editor to choose the court,
surface and lighting. Hard courts include the [same color controls](#adjust-hard-court-colors).
The editor preview and the next run share the current practice settings with
Quick Practice. Editing these controls leaves the drill file unchanged.

- Add shots from the library to the timeline. Configure your blue landing zone,
  the opponent's yellow return zone, each ball's settings and your shot view.
- In **Top-down zones**, drag the camera icon or its direction handle to edit the
  selected shot's position or heading. Height, tilt and field of view stay unchanged.
  For camera events, use the capture controls to store the adjusted intermediate view.
- Configure the opening opponent feed/serve for each point. Opening serves retain
  their authored receiving view and serve pace; the illustrative return adapts.
- Select a narrow camera event between shots to configure movement and focus.
  **Automatic** keeps the opponent and moving ball together where the view
  allows, then settles into the next shot's camera. Choose an explicit focus to
  direct the view elsewhere. Capture an intermediate position or direction
  without changing the shot view.
- **Preview actual shot** includes resolved contact and movement; **Preview
  sequence** plays the complete authored sequence. Isolated previews are estimates.
- **Player handedness** mirrors court setup for left-handed play while retaining
  the opponent's chosen hand.
- **Add New Shot** creates a preset; **Save shot** creates or updates a named one.
  Right-click a shot-library item or use its menu to delete it. Existing timeline
  shots retain their own settings when a library preset changes.

Before **Run drill**, set the total repetitions of the whole drill and rest between
repetitions. One repetition includes every authored player shot. The final ball
finishes before rest; there is no extra rest after the last repetition.

### Reading the opponent

At the ready, the opponent holds the racket upright with the strings
facing sideways. The lower frames show a forehand and a two-handed
backhand at contact.

![A ready stance and both groundstrokes on court](images/practice-partner.jpg)

Open **Drills → Corner switch**. Choose **Right-handed** on hard court,
set **Shot interval** to 5 s and leave **Stroke rhythm** and
**Movement pace** at 100%. Tap **Run drill**. On a tablet, scroll past
**Practice set** to find it.

Watch the opponent push back toward the middle while finishing the swing.
After a wide shot the opponent moves toward the middle of your possible
return angles. A short ball can keep the opponent up near the net.

Look for the split step around your simulated contact. The opponent
can land while recovering, load the outside leg and push into the next move.
The shoulders turn as the ball crosses the net. The feet can still
adjust for the bounce while the upper body stays coiled. On a fast exchange
near the net the turn can finish just after the crossing.

On a slow ball close to the body, look for a small weight shift before the
feet move. On a quicker ball the opponent pushes off as the split lands.
For a sideways adjustment the leading leg opens from the hip and the trailing
foot draws in, keeping a wide base. On a longer chase the hips turn into the
run. The opponent can hit a difficult ball in stride, then brake and turn
back toward the court. A retreat usually keeps the player facing the net.
A deep lob past a player in the forecourt can require turning away to chase it.

The opponent's **Contact timing** defaults to **Automatic** in Quick Rally
and new drill responses. The opponent looks for a comfortable strike that
needs little movement from the split step. A deep ball may be easier on
the rise, while a short ball can come closer on the way down. Choose
**On the rise**, **At the apex** or **Early descent** to practise a specific
timing. Your own contact setting is independent. Half-volleys stay on the
rise. Saved timing choices carry over.

For a flat or topspin drive, the opponent looks for the ball at least
65 cm above the court. A **Natural target** shot can take a higher arc
to the same landing spot. If a skid still leaves only a low pickup,
an opponent using **Automatic** timing and **Natural target** can cut
a slice instead. The outgoing ball carries backspin. Choosing a specific
timing or an exact trajectory for the reply keeps the requested spin.
Between volleys the opponent can aim closer to your side of the target
zone to give you time to reach the next ball.

With **Stroke side** set to **Automatic**, the opponent reads the ball
from the recovery position. A ball clearly to one side commits the
opponent to that wing. A body ball can leave time to make space for a
forehand. If you prescribe a forehand or backhand, the opponent uses the
known feed zone to start making room during recovery.

### Choosing a stance

Watch the last step. On a wide or rushed return the opponent can brake
on the outside leg with the feet nearly parallel to the baseline. On
an approach, the last running stride can carry the front foot toward
the net. With enough time and space that foot can step across the line
through the rear ankle into a closed stance.

[Watch seven returns and recovery sequences at normal speed and half speed](images/crosscourt-recovery.mp4).
The distances measure travel from split landing to the hitting position.
At 0:37, watch the green front foot in the overhead view as the
opponent steps across on a forehand. The inset tracks both ankles and
shows the angle of the stance at the plant.

The close camera is for these illustrations. In the three examples below,
read the shoulders and racket during preparation on the left, then check
the feet at impact on the right. All three use automatic stroke selection.

![A close forehand, a forehand adjustment and a running backhand](images/crosscourt-footwork.jpg)

These four right-handed forehands meet the ball at the same height,
1.09 m to the nearest centimetre. The angle measures the line between
the ankles relative to the baseline. At 90° the feet line up toward the
net. In the last row, the left foot lands 72 cm ahead of the right and
11 cm across it. The diagram uses the ankle positions at impact.

![Open, semi-open, step-in and closed forehands with a plan view of each stance](images/forehand-stances.jpg)

### Reading a low ball

On the run the chest can turn toward the sideline while the head tracks
the ball. In this 3.06 m forehand the opponent is still moving at about
2 m/s at impact. The outside leg absorbs the remaining speed before
the push back into court. Times below are relative to contact.

![Running forehand from the first strides through contact and recovery](images/running-forehand.jpg)

For a lower backhand, the hands lower the racket and the legs take
the load during the final step. The trunk stays inclined through the
first part of the follow-through, then rises as the front foot releases.
Compare the two-handed drives with the one-handed pickup on the last row.
The height measures the ball's centre above the court at impact.

![Two backhand drives and a low slice during the plant, at impact and in the finish](images/stance-and-height.jpg)

### Comparing strokes

[Compare eight strokes at half speed](images/stroke-sequence.mp4).
Watch which foot takes the weight on the hard-court drives, clay slices,
indoor volleys and grass serves. At 0:24 the two serves play side by side,
synchronized at contact.

- A rising ball or a rushed return shortens the backswing. Topspin drives
  finish higher than flat drives. On a two-handed backhand the guide hand
  stays on the handle through the swing.
- On a slice the racket travels forward and down. The guide hand leaves
  early on the backhand slice. Volleys use a short punch with a steadier
  racket face. [Compare drives, slices and volleys at contact](images/stroke-contacts.jpg).
- In **Quick Practice**, choose **Return** and change **Serve rhythm**.
  **Normal** uses a longer windup with the feet apart. **Compact** brings
  the back foot forward during the toss. [Compare the two serves](images/serve-rhythms.jpg)
  at the same time before contact. On both serves the front foot lands as
  the trailing leg swings back. An overhead skips the service toss.

## Video Analysis

Open **Video Analysis** and select **Choose videos**, or drop up to nine
clips onto the page. Use **Add videos** to the right of the loaded clips to
add more. At nine clips, remove a clip to free a slot. Files are read on your device and
never uploaded. Each video initially displays its full image, including portrait
clips. Drag a pane's grip to reorder it and its right edge to change
its width. Arrow buttons also reorder panes; a focused grip or resize edge accepts
the left/right arrow keys. Wide arrangements scroll horizontally. Each pane
adapts to the picture's aspect ratio. Tall clips can fill the lane height.
Scroll down within the lanes for clip controls. Shared playback controls
stay visible below the lanes.

Use the **Mirror video horizontally** button beside a clip's close button to flip
that video and its thumbnail images left to right, for example to compare
left-handed and right-handed swings. The button stays highlighted while mirroring
is on; select it again to restore the original orientation. Each clip toggles
independently, without changing playback, contact alignment or timeline direction.

Use the **Crop video** button to the left of Mirror to enter crop mode. Drag on the
image to draw a crop, move the selection, or drag its corners. **Draw crop** lets
you replace the selection by drawing a new rectangle. Choose freehand,
a preset aspect ratio, or **Fit preview zone**. Crop mode shows the original,
unmirrored image so source coordinates stay consistent. **Done** applies the crop;
**Cancel** restores the previous crop; **Reset crop** restores the full frame.
The selection and corners support arrow keys (Shift for larger adjustments).
The cropped image fits the card without stretching and is mirrored afterward.

Scroll over a thumbnail lane or pinch with two fingers to zoom around that point.
The +/− buttons also zoom; **Fit full timeline** zooms out. Shift-scroll, horizontal
trackpad scrolling, or the pan slider moves the visible window. Zoomed views load
thumbnails for the visible interval. Zoom never changes the clip or excerpt.

Drag the yellow handles on a clip's lane to select an inclusive source-frame
excerpt. **In** and **Out** use the current frame; **Reset excerpt** restores the
whole clip. Handles support arrow keys and Home/End. Review, frame stepping,
synchronized playback and export all stay within the excerpt; shorter excerpts
hold their first/last selected frames. Contact marks keep their original source
positions. If you trim contact out, the card reports it and holds the nearest
excerpt boundary at contact time; reset/extend the excerpt to include contact again.

1. Scrub each clip's thumbnail lane to find racket–ball contact. The narrow lane
   below it provides fine adjustment (eight pixels per frame); its left/right
   arrow keys move one source frame at a time when focused.
2. Select **Set contact**, beside **Clip speed**, in each pane. The button's tooltip
   shows the marked frame and time. Once every clip has a contact, the timelines
   link automatically and jump to contact time zero.
3. Play/pause together, drag the shared timeline or any clip's lane, or use the
   shared frame-step buttons. The shared buttons move to the next/previous frame
   boundary across all clips, so a higher-rate clip may advance while a lower-rate
   clip still shows its current frame. **Contact frame** returns every clip to its mark.
4. Adjust each **Clip speed** from 0.10× to 2.00× to compare motion rhythms. Speed
   changes pause and return to contact; the shared timeline and manual scrubbing
   use the same factor. At 0.50×, one second after contact advances that source by
   half a second. Uncheck **Link timelines** to adjust clips independently.
5. Use **Playback speed** beside the shared controls to play the whole comparison
   at 0.25×–2×. It multiplies each clip's speed: a 0.50× clip at 0.50× global speed
   plays at 0.25× its source speed. Changing global speed during playback preserves
   your position and contact alignment. Scrubbing and frame stepping keep their
   original source-frame precision at every global speed.

During a fast drag, linked cards update together as matching pictures become
available. Release the cursor to land on the selected source frames. The app
can skip intermediate pictures to catch up during playback. It still shows
the marked contact together when crossing zero. For individual pictures,
pause and use the frame buttons. Longer waits appear in the footer.

Nearby frames are cached automatically for quick forward/backward scrubbing in
both cards and the full-screen marking dialog. Cached pictures appear immediately
and sharpen after you pause the cursor. The app prepares nearby frames in the
background with a shared memory limit; the available range is smaller when many
clips are active. The app creates no proxy files. Long jumps and reversing
through widely spaced keyframes can still take time to decode. The last
picture remains visible during a seek, and any waiting status stays outside the
picture. You can return to cached frames while another seek is pending. Marking
only becomes available when the selected frame is actually displayed.

### Motion analysis

Open **Motion analysis** below a card's controls. Select an excerpt first; short
3–15 second strokes or rallies work best. Analysis is local, visit-only and opt-in.
It supports up to 60 seconds / 7200 source frames per job. One clip analyzes at a
time, yielding during playback, export or when the page is hidden. **Cancel analysis**
stops it; closing a card cancels its jobs. First pose use downloads about 6 MB of
model/runtime resources from this site; subsequent requests can use the local cache.

- **Add point or region track** pauses review and brings the video into view.
  Choose a start frame and tap the ball/racket head or drag a small textured area
  around it. Hold the mouse or finger down for a floating 4× magnifier while placing
  start, end or correction points and dragging regions. It follows the visible
  crop and mirror orientation; release to select, or cancel to discard the gesture.
  Then choose an end frame and select the same target there. Use the
  existing preview lane or fine-scrub lane to navigate while selecting either point;
  there is no separate selection slider. The end must be later than the start,
  inside the excerpt. Canceling the second selection
  keeps the start so you can finish it with **End position**. Keyboard users can
  aim with arrows (Shift for larger steps) and press Enter.
- **Track between anchors** analyzes every source frame in both directions between
  those two positions. Up to six tracks have their own names, colors and visibility.
  A point is the center of the selected area, not a recognized object boundary.
  Tracking adapts to changing appearance, rotation and scale, and searches around
  both the last position and predicted motion to follow reversals. Competing matches
  from both directions are retained and compared across the range. Observed loops
  and turns are kept; smoothing can move an observed position by at most 0.75 original
  pixels. Nothing is extrapolated beyond the chosen start and end.
- Lighter solid trail sections, hollow markers and **≈** distinguish estimated
  portions, including gaps filled without image evidence. Short gaps use observed
  entry/exit directions where available; longer gaps cannot reveal hidden turns. Continuity is not proof
  of accuracy: an obscured or indistinguishable target can still take an incorrect
  inferred path. **Review estimates** jumps through these sections. At a visible
  frame, choose **Set correction here**, place an anchor and rerun tracking. Changing
  anchors clears the old result. Small, blurred or very fast balls can need several
  corrections. The supported-frame count includes manual anchors and accepted matches.
- Turns and abrupt changes are detected automatically from the tracked motion;
  there is no turn-frame checkbox. You do not need to add a correction at every
  turn. Image-supported short loops are distinguished from unsupported outward-and-back
  spikes. Acceleration exactly at an inferred instantaneous impact is undefined;
  velocity uses the outgoing side. Contact marks align playback and do not instruct
  the tracker to invent a turn. Corrections still help when appearance is ambiguous.
- **Analyze pose** estimates one player's 17 body landmarks automatically from the
  full frame; there is no player-region selection. Weak detections may retry an
  automatically followed body region. **Draft** samples up to 15 times/second;
  **Every source frame** is preferable for fast movement.
- Pose stabilization removes brief unsupported out-and-back landmark jumps and
  repairs short missing joints using a visible parent/body. Interpolation spans at
  most 250 ms; extrapolation stops after 120 ms and cannot extend itself. Longer
  occlusions remain gaps. Hollow landmarks, dashed bones and **≈** distinguish
  estimates in preview and export. Severe blur, crossing players or limbs pointing
  directly toward the camera can still be ambiguous. Track racket heads separately.
- Joint labels use a confidence-weighted temporal curve (100 ms by default).
  Angular velocity and acceleration come from that same curve, reducing noise
  amplification while retaining sustained fast motion and repeated turns. Original
  model detections remain available with **Raw** in plots; draft intervals there
  still use interpolation. Smoothing cannot make inferred motion into a measurement.
- Toggle trajectories, skeleton and projected joint angles independently. Choose
  a trailing duration or the full trajectory. All eight joint angles and the full
  trajectory are enabled by default. Crop and mirror apply to overlays
  exactly as they do to the image. Completed analysis stays aligned while changing
  contact marks and clip/global playback rates; it does not run again during playback.
- **Motion plots** opens independently of **Motion analysis**, so you can collapse
  configuration while keeping charts visible. **Add plot** adds up to four charts
  per card. Select a track, body landmark or
  joint and a parameter: positions, velocity, speed, acceleration, confidence or
  joint angle and its derivatives. Plots follow the lane's zoom window and review cursor. Drag or use arrow keys in a plot to seek, including linked timelines.
  A fixed dashed line and diamond mark the contact frame whenever it is inside
  the zoom window; the solid cursor shows the current review frame. The marker
  updates when contact changes and also appears in exported plots.
  Point positions and the overlay share the same reconstructed path. **Derivative
  smoothing** controls the time window for velocity/acceleration, without changing
  that path. For joints, **Smoothing** controls a shared angle/velocity/acceleration
  curve; 100 ms matches the overlay labels. Fits stop at point impacts and unsupported
  pose gaps. Derivative readouts influenced by estimates also show ≈.

Positions and derivatives use original source pixels and encoded source seconds,
not resized preview pixels or slowed playback time. Y increases **upward** from
the bottom of the original image; upward velocity and acceleration are positive.
Crop and mirror change the view, not the measurement coordinate system. Angles
are 2D projections, not 3D joint measurements; camera movement, perspective and
tracking noise affect all measurements, especially acceleration. These tools provide
visual review estimates, not calibrated real-world speed or technique assessment.

**Export overlays** in the export dialog controls trajectories, skeleton, angles
and plots independently for each included clip, for both grid video and grid images.
The rendered preview and final output use the same cached source-frame data. An
unfinished job pauses while the dialog is open; only completed results are included.
Close export to resume analysis. No analysis survives closing/reloading the page.

Frame rate and frame stepping use the file's actual presentation timestamps,
including variable-rate footage. The displayed FPS is an average. Shorter clips
hold their first or last frame outside their coverage; the full comparison range
remains available. Sound is muted. Playback decodes frames ahead and presents all
clips at the same contact-relative time. The actual marked contact pictures appear
together when playback crosses zero, as they do when scrubbing or stepping. Global
and individual speeds use this same alignment, including very low combined speeds.
If a decoder falls behind, **Preparing synchronized frames…** appears and the
pictures and cursors wait together; playback resumes from that position without
jumping ahead. On a device that cannot decode fast enough, playback may run slower
than requested to preserve alignment. Leaving the page or hiding the tab pauses
playback. Pause/step remains available for inspecting every source frame.

Clips, contact marks, order, widths, individual and global speeds, mirror, excerpt
and crop settings survive navigation within the app but are not saved across a reload or
closing the app. Removing a clip releases its local resources. MP4/MOV/WebM support depends on the browser's codec support.
Review and synchronized playback prefer WebCodecs decoding. If that API cannot decode the
file, the app automatically uses the browser's native decoder in compatibility
mode, keeping contact alignment. Compatibility playback can be slower because it
prepares individual frames. A browser can support a file in its native video player
without supporting the same codec/profile through WebCodecs. If neither decoder
can read the file, try converting it to H.264 video in an MP4 container.
A card shows **Preparing video preview…** while decoding and automatically tries
recovery after a failed attempt. **Retry preview** reopens the decoder without
removing your clip or annotations. Review and thumbnail work are scheduled to limit
simultaneous decoders; unused readers are released and the last drawn picture stays
visible. Large sources use a smaller display canvas to reduce memory; measurements
still use original source pixels and final exports keep their configured resolution.
If retry still fails, try a shorter/lower-resolution H.264 MP4. Codec/profile support
and available device memory still limit which files can be decoded. Clips and frames
are not saved in site caches or session storage; clearing site data is unnecessary
for decoder recovery and would erase unrelated practice saves. Very long files with
more than one million video frames require a shorter excerpt.

### Download numerical analysis

**Export JSON** beside each section heading saves a separate file for that clip,
even when the section is collapsed, once the video's dimensions are loaded.
These downloads contain numerical data and
annotations, not video footage. JSON preserves the nested landmarks, calibration
and time series for analysis in Python, R or similar tools.

- **Motion analysis:** every track, manual anchor, full-resolution position series,
  confidence/state, retained tracking evidence before repair, pixel trajectory
  length and position/velocity/acceleration metrics. Pose exports include all 17
  landmarks, skeleton connections and all eight joint definitions with stabilized
  and unsmoothed angles, angular velocity and angular acceleration. Direct model
  detections, including low-confidence detections, are separate from interpolated
  and stabilized coordinates. Hidden tracks and joints are included.
- **Motion plots:** all configured plots, their targets, units and smoothing
  settings, and every available sample. Downloads are not clipped to the chart's
  current zoom, excerpt or screen resolution. Estimated samples are identified.
- **Serve speed:** all court/ball annotations and source frames, standard court
  dimensions used for calibration, camera fit and diagnostics, assumptions,
  reconstructed contact/bounce coordinates, speed results and the modeled 3D
  flight samples and arc length. Incomplete measurements can be saved before
  calibration or estimation; unavailable results are `null`.

Each file has schema `tenmulate.analysis-data`, version `1`, and a `section` field.
The `clip` object includes original source dimensions and frame timestamps, current
excerpt/contact and presentation settings. `conventions` documents coordinates,
time and missing data. Frame indices are zero-based; `displayFrame` is one-based.
Parallel arrays share a frame column. `null` means unavailable, not zero. Sample
states are `0` missing, `1` observed, `2` manual and `3` estimated. Normalized image
coordinates are right/down from the original top-left corner; derived motion
metrics use original pixels with upward-positive Y. Rates use source seconds,
independent of playback speed. Serve trajectories additionally identify physical
flight seconds after applying recording slowdown. Standard court dimensions and
model reconstructions are assumptions/estimates, not independent measurements.

Generation runs locally in a cancellable background task and pauses playback.
The button becomes **Download JSON** when ready; tap it if the browser did not
automatically save the file. Editing the underlying data clears that old download.
Keep the page open until saving finishes; there is no analysis-file import yet.

### Export a comparison

Select **Export** to the right of **Link timelines**. Opening the dialog pauses
review; export uses separate local decoders and does not move the review cursors.
Switching to the comparison tab does not wait for video tools to download. Decoding
and export tools load only when needed; first use needs a connection if they are not
already cached. Export loading can be canceled. A stalled or failed tool download
reports an error and allows a retry without discarding the loaded clips.

- Choose **Grid video** or **Grid images**, and include/exclude individual clips.
  Each included clip needs a contact mark. Excluding a clip affects only the export.
- The rendered preview below the layout shows the included clips with their crops,
  mirrors and excerpts. Drag its timeline, step source frames, jump to contact, or
  play/pause to review the selected layout. Image mode previews one time row.
  Drag the yellow handles to set export start/end, or use **Start at cursor** and
  **End at cursor**. Times remain relative to contact. The timeline also supports
  zoom and pan. **Use full selected range** restores the included excerpts' range;
  shorter excerpts hold their boundary frames. Preview waits for all decoded
  pictures before advancing; it may run slower on busy devices. Export duration
  remains deterministic regardless of preview or rendering speed.
- For video, choose aspect ratio, resolution (or custom even width/height), 24–60
  fps, playback speed, and Auto/MP4/WebM. Export speed multiplies each clip's speed.
  Names and the contact-relative timecode can be hidden. Drag thumbnail grips
  between clips or rows to reorder, create rows, or join rows. Each row can hold a
  different number of clips, including a 3 × 3 arrangement for nine clips. Select a
  clip and then an insertion point for a keyboard/touch alternative; single-row, single-column and automatic presets
  provide starting layouts. Each edited clip fits its cell without stretching or further cropping.
- For images, clips form columns and shared contact-relative times form rows.
  Reorder columns, choose evenly spaced rows or every distinct synced frame, and
  set cell width/aspect ratio. Contact gets a dedicated row whenever it lies in
  the range, so the actual row count can be one greater than the sampling setting.
  Column names and row timecodes are included. Large sheets split into PNG pages
  with repeated headers, downloaded together in one ZIP; the dimension summary
  shows the complete logical sheet and page count.

Select **Start export**, then **Download export** when rendering finishes. Cancel
or close the dialog to stop a job and release its decoders. Exports are silent and
preserve clip speeds, contact alignment, and mirror settings. Processing and
downloads stay on the device; there is no upload or server conversion.

Auto output prefers H.264 MP4 and falls back to VP9/VP8 WebM according to the
browser's encoder support at the chosen dimensions and frame rate. If no encoder
is available, try a lower resolution, another browser, or grid images. Native
compatibility decoding also works for export, where rendering can take longer
without changing the exported timing. Video export accepts at most 36,000 frames;
image sampling is bounded to 10,000 synced rows. PNG pages stay within 8192 pixels
per side and 16 megapixels; completed output is limited to 256 MB. Reduce the time
range, sampling density, or resolution if a limit is reached.

### Estimate serve speed

Open **Serve speed** below **Motion plots** on a comparison card. This is available
for portrait and landscape source clips. For slight camera drift, use **Two frames**.
Each mapping needs its own set of visible references. The four-line option
uses the complete near centre service line, the far baseline, one other
baseline or service line, and the net-centre vertical. Both transverse lines
may use half or full width. Wider views can use three transverse lines, the
net-centre vertical and at least one side support.
Partial views can work when these references and
the contact/first-bounce ball positions are visible. Use standard court and net dimensions. Mild centred lens distortion can be corrected manually;
strong or off-centre fisheye views may still be unsuitable.

1. Pause near the toss and choose **Detect contact and bounce**. For slow-motion
   footage, set **Recording slowdown factor** first. The scan looks around the
   playhead for up to three seconds of real play inside the excerpt. It runs on
   your device and works best with a fixed baseline camera, a visible toss,
   a clear flight and several pictures after the first bounce.

   Check the contact crosshair, then choose **Review bounce**. Use the arrows to
   step one frame, zoom to inspect the ball and tap or drag to its centre. Hold
   to magnify. With the picture focused, arrow keys move one source pixel,
   Shift moves ten and Enter places the mark. The crosshair button restores
   the initial mark. Check the first ground impact, excluding shadows, earlier
   bounces and net touches. You can keep or omit the intermediate ball marks.
   **Save serve** applies the pair together, replaces the prior ball marks
   and sets the card's synchronization frame. **Cancel** leaves the card alone.

   A suggestion is the nearest indexed picture to a fitted event. The ball can
   be blurred or between exposures. On a fixed camera, reviewed suggestions
   can keep a timing correction within that frame. Moving a mark or selecting
   another frame uses the selected picture's timestamp for that event.
   Reopen either mark to adjust it. Check **Near baseline** or **Far baseline**
   before estimating.

   For manual review, open **Contact ball position** and **First bounce ball
   position** in turn. Pick the frame on the thumbnail timeline, place the
   ball centre and choose **Save measurement**. A steady five-second hold
   confirms the position. Lift before marking another point. If the ball
   disappears or the camera cuts away, leave that event unmarked.
   If detection needs a camera map, complete step 2 and retry.

   If the contact image shows an outgoing streak, use **Mark streak end**. A cyan
   ring marks the original contact centre. The dialog starts with an
   [enlarged view of contact](images/serve-contact-detail.jpg).
   **Full view** and **Enlarge contact** change only your view while marking.
   [Hold to magnify the streak](images/serve-contact-magnifier.jpg) and drag
   the open centre of the crosshair to the last visible ball centre in that
   picture, one ball radius inside the tip. Skip this
   step for a sharp ball or when the streak belongs to the racket. Changing contact
   to another frame removes this optional point. The result shows the estimated
   travel time, the local frame interval and a signed correction to flight time.
   Short or inconsistent streaks are flagged and ignored. Unknown shutter timing
   still contributes the full timing uncertainty.

   Optional **flight corrections** at intermediate frames fit upward/downward flight
   curvature, especially for kick serves. They keep the marked endpoints fixed and
   can refine timing within the contact image when you also marked a streak.
   Add clear ball positions at several times where possible. A consistent majority
   can exclude an obvious outlier; excluded frame numbers are shown and retained in JSON.
   Incompatible observations request review instead of forcing an implausible path.
2. In **Map the court**, review any dashed suggestions from the serve scan
   or select **Detect court lines** on a clear frame. Use a view from behind
   a baseline showing both sidelines. The overview is read-only. Choose a
   line by name **on the card**. Only that line opens in the drawing dialog.
   Tap or drag its nearest endpoint, or use **Clear canvas** to draw the
   chosen line from scratch. **Save measurement** applies that line alone.
   **Cancel** leaves the saved line intact.

   Dismiss unwanted suggestions with ×. **Save lines** fills the remaining
   empty entries without replacing saved marks. To scan another frame, close
   the overview, move the playhead and use the same detection button.
   To draw manually, choose a missing line directly or select another
   frame. Side views, clipped corners, lens distortion, low contrast and people
   in the way can hide landmarks. Only use a half when you can see its centre
   and one singles endpoint. Mark singles sticks manually. Save your edits
   before changing frames or adjusting the lens.

   Use **Fixed camera** for a stationary view. You can
   select a clear frame for each line. For slight handheld movement, choose
   **Two frames** after marking both ball positions. Draw the first set on the
   contact frame, then switch to **Second mapping** to scan or mark the court again on
   the bounce frame. Both sets need enough lines. Use **Choose reference frame**
   on either set if a player blocks a landmark. Pick two frames in order, at
   least a quarter of the flight apart. Saving a new reference clears only
   incompatible lines in that set. Cancel keeps all marks. The further the frames
   are from contact and bounce, the more camera motion needs extrapolation.
   If the shift between the two pictures is small enough to come from marking
   error, compare the result with **Fixed camera**. Switching modes retains
   both mappings. A fixed view uses the first one.

   For reduced mapping, draw the **Near centre service line**, the **far baseline**,
   **one other baseline or service line**, and the **net-centre top-to-ground line**.
   Both the far baseline and the other transverse line may use **half width** or
   **full width**. The far baseline is a separate required reference; selecting it
   does not also satisfy the other-line requirement. No side post is required in
   this mode. The far service line can supply the other width when near lines are
   cropped out. Draw the centre line from
   the near service-line T intersection to the ground directly beneath the net
   centre, in that order. Its known length is 6.4 m. A cropped or occluded fragment
   is not a substitute for those endpoints; use another clear frame if necessary.
   Extra lines remain useful and all contribute to calibration. Reduced mapping
   assumes square pixels, zero skew and an optical centre near the image centre.
   Cropping can violate this assumption; the speed envelope includes optical-centre
   offsets of ±10% of the source-image diagonal. This is a sensitivity check, not
   proof of accuracy for arbitrary crops. Add full-width lines and a side-support
   vertical to use the stronger projective fit. The original three-cross-line plus
   centre-and-side-support workflow also remains available. Minimal
   coverage permits a fit but does not guarantee stable speed: the usual geometry
   and uncertainty checks still apply. Each marking or saved-frame button opens
   the full-screen dialog at its saved frame. New lines open at the chosen reference
   frame in two-frame mode. Near and far are relative to the camera.
   For any near or far baseline or service line, choose **Line span → Full singles
   width** or **Half width** inside the dialog. A half line runs
   from the baseline's centre mark, or the service-line/centre-line intersection,
   to one singles sideline; an arbitrary cropped fragment does not establish scale.
   Half-line detection uses the **complete near centre service line**, or the
   original pair of **full far baseline and far service line** references.
   The app compares left/right assignments and displays the detected half in the
   current preview orientation. Ambiguous fits request more or clearer references.
   Mark **the centre strap** from top to ground. Add visible side supports for
   stronger calibration and select their type (doubles posts or singles sticks).
   Either support can be A
   or B; the app infers the side. Add the other support when visible. Follow the
   physical post or strap even when it leans in the image. To draw, press, move
   and release once per end. Once both handles appear, a click or tap moves the
   closest endpoint. A drag keeps the same end selected until release. Hold for
   the 4× magnifier. A steady five-second hold also confirms the position.
   With the picture focused, press **1** or **2** to choose an endpoint, aim with
   the arrow keys and press **Enter**. Hold Shift for larger adjustments. For
   a complete redraw choose **Clear canvas**. Cancel keeps the saved line.
   The modal inherits the card's image crop,
   mirroring and selected time excerpt, including in its thumbnail lane.
   Marks stay in original-video coordinates and source time, so cropping does
   not change their calibration or the speed estimate. Reset or expand the card's
   crop/excerpt first if a needed court reference lies outside the current view.
   Both endpoints of each segment use the same frame. Remove individual marks
   with their × buttons, or reset them together. Ball review additionally respects
   contact/bounce order. In fixed mode court marks outside the current excerpt
   still contribute. Expand the excerpt to review their original frame.
3. **Contact height is derived automatically** from the marked ball, the calibrated
   court/net and an assumed contact depth. Court mapping defaults to the near serving
   baseline, **0.5 m inside it with ±0.2 m depth uncertainty**. Adjust the depth or
   choose the far serving baseline as needed; negative depths lie behind the baseline.
   The displayed height is conditional on this depth assumption. Keep recording
   slowdown at 1 for real-time video; enter 4 if the source plays four times slower
   than the original action. Clip and global playback-rate controls have no effect
   on the estimate. Advanced controls expose pixel/timing uncertainty and assumed
   aerodynamic coefficients. Each court mark remembers its screen precision; ball
   marks also retain their point uncertainty. Increase the minimum pixel
   uncertainty for blur or imprecise
   marks. Arrow keys adjust the marker by one source pixel (Shift: ten).
4. Select **Estimate serve speed**. The result separates estimated **launch speed**
   from horizontal distance divided by flight time, with a sensitivity range and
   calibration/flight checks. Cyan overlays show court marks, white circles show
   observations and the dashed yellow curve shows the reconstructed flight. Its
   cursor follows the displayed source frame during scrubbing and linked playback.
   Under **Measurement overlays**, toggle **Court lines** and **Ball positions and
   trajectory** separately: either group, both, or neither. Ball positions include
   contact, first bounce and optional flight checks. In two-frame mode, the
   court and flight are projected into the current view during the flight. Raw
   observations appear on their own frames. Visibility changes preserve
   the estimate and saved marks. During marking, saved measurement overlays are
   temporarily hidden so only the active guide is visible; completing or cancelling
   restores the selected groups. Changes to measurements, contact or excerpt
   invalidate the result. **Export JSON** beside **Serve speed** saves the complete
   measurement data, including partial annotations before an estimate is available;
   see **Download numerical analysis** above. It also records full/half spans, the
   inferred half/support sides in original unmirrored coordinates, observed endpoints
   in court metres and the actual reference counts. Two-frame exports include
   both camera fits and reference times. Raw marks keep their source timestamps.
   Model samples include any estimated contact-time adjustment. JSON contains no footage.

The full-screen review timeline does not move the other clips or change excerpts.
The vertical **Lens** slider on the right optionally adjusts centred barrel/pincushion
curvature in either direction. Adjust until visible court lines look straight; zero
keeps the original image. It applies to this clip's calibration as well as the modal
picture. Saved coordinates remain in the original video; the source file and ordinary
playback/export image are unchanged. Correction is saved with the measurement;
cancelling discards a changed setting. Changing it invalidates an existing estimate.
The last picture stays visible during seeks; a small delayed status appears for slower
requests, and marking stays disabled until the requested frame is actually shown.
Only **Save measurement** applies a draft; **Redraw** starts again, and **Cancel**,
the close button or Escape discards it and returns focus to the opener. Moving to
another frame clears the draft, including any half-drawn line. Saved court/ball
overlays remain hidden while marking. If a revised contact moves beyond the saved
bounce, that bounce and invalid flight checks are cleared. On short landscape
screens the review controls move beside the video to leave more room for the image;
the review controls can scroll when the available height is small.

Court fitting runs automatically once the minimum references are present. It combines
every marked endpoint and reports image-space fit error. Partial and half-width
mapping uses fewer references, so small annotation errors can have more influence;
additional full lines and a second side support can reduce sensitivity. Fewer marks
are not guaranteed to be as accurate as a full view. A modest mismatch identifies the line
to review and increases the speed uncertainty rather than blocking estimation.
Large disagreement, overlapping supports or a collapsed top-to-ground segment
requires correction. Re-mark the named line on another clear frame, verify support
type and check for camera movement or lens distortion. Two frames can only estimate
smooth drift. Use a continuous take without cuts or sudden shakes. Small residuals alone do not
prove the depth assumption or camera model is correct.

The app estimates launch speed from video. Gravity and quadratic drag determine
the endpoint-only estimate. Intermediate points can support vertical lift.
With four or more consistent positions spread across the flight, the model
can also fit sideways bend. The reported bend is the horizontal distance from
the straight path at its midpoint. A single video cannot independently measure
spin rate, wind or radar speed. The original zero-lift result is retained when
points already agree within their marking precision. Timing, geometry, contact depth,
drag and lift are varied for the sensitivity range, with height re-derived in each
scenario. The manual lens setting is held fixed in these trials.
That envelope is not a statistical confidence
interval and does not cover every lens, spin, wind or annotation error. A missing
first bounce cannot be inferred by this feature. Speed annotations last for the
current loaded clip/session. In grid video or image export, clips with a current
estimate offer **Estimated serve speed · 3 s after contact** under **Export overlays**.
This is off by default. The label appears at contact for three seconds of output
playback, ending earlier if the clip excerpt ends; it does not persist on held end
frames. Export preview, video and image rows use the same rule, including clip/global
playback speeds. Changing measurement inputs removes the option until re-estimation.

## Match Replay

Open [**Match Replay**](https://tenmulate.xiaotianfanx.com/match-replay).
The page starts empty. Choose **Upload JSON** for your own analysis,
**Tour library** for charted singles matches or **Open demo** for nine
points and 58 estimated shots.
In the demo, try **Point 2**, shot three, for the forehand volley. Exporting
the demo requires a separate confirmation and the movie carries a demo label.
**Close match** returns to the entry page. Failed imports leave the sample closed.

Ask your agent for **one match.json** from the reviewed singles project.
Choose **Use an agent** to copy a request or open the instructions. The
[tennis video skill](https://github.com/XiaoTianFan/tennis-point-edit-review)
can load your own match directly, open the view you requested or deliver a
verified MP4. An agent that can only prepare a file dialog will need a
local file selection to finish the import.

Choose **Play all** to start at the first playable point in your selection. On a narrow screen, open
**Match details** with the information icon to find **Play all**. Turn
**Play next point** off to stop at the end of each point.

![Player A approaching the net for the forehand volley on point two in Practice Hall 1](images/match-replay.jpg)

### Study a match or tactic

[Tour library](https://tenmulate.xiaotianfanx.com/match-replay?study=1)
opens separately from personal matches. Pick a player or pairing, search for
an event or year and choose a match. Click the head-to-head score to see
all recorded meetings, including results with no replay. Scores in this
history list the winner first. Retirements count and walkovers are excluded.

- You can search the match list while the first replay loads. On a phone,
  tap **Browse**. Use **Retry** if loading stalls, or choose another match.
  You can play, drag the timeline and switch ends as soon as the point
  opens. **Settings → Rendering** controls the court for this browser.
  **Auto** shows the ball in perspective immediately. On devices with
  graphics acceleration the venue joins at the current time. Choose
  **Light court** to skip venue downloads, **Full venue** to request
  the stadium explicitly or **Overhead only** to study placement.
  Both perspective views use the same lens, timing and ball path.
- Open **Sources & methods** to check this match. The first duration sums
  one clip per point with a video cue, including any lead-in and tail. The
  second counts the subset with contact times. Alternate cuts add no time.
  **First to last hit** sums the intervals between the first and last
  timed contact of each point. Single-hit points add zero seconds. This
  excludes time after the last stroke, including the flight of an ace.
  A chart can cover every point even when only a few have video timing.
  The ≈ mark beside a game number means the game was inferred from reports.
  Open **Sources & methods** for the evidence, any contacts timed by sound
  alone and the reviewer's estimated margin in frames where available.
  The sizes beside each recording describe the review copy and, if used,
  a higher-resolution pass on the ball. Estimates and tracking may overlap.
  To compare a missed first serve with the second, choose **Speed source →
  Both serves on radar**. Speed limits apply to the second serve. Open
  **Sources & methods** for both readings and links to the display in
  the recording. The speed display can change several seconds after impact.
  Only the last serve counts towards the usual speed statistics.
  To find clips cut during play, choose **Point footage → Partial footage**.
  The source panel lists the shot numbers and time in the recording for
  identifiable contacts. Replay uses the chart for these points. Their
  timestamps are excluded from the totals for fully timed rallies.
  When both give a landing, the shot details show the separation in metres.
  A warning marks differences over two metres. Replay follows tracking.
- Use the source link to check what happened. A chart can specify a
  forehand into a corner without reporting the exact bounce. In that case
  the replay estimates the arc and pace. A short return brings the server
  forward and a drop draws the receiver toward the net. Only recorded data
  can qualify a shot for a timing or location filter. The animation cannot
  settle a line call.
- On first opening a court you can start the point while the stands fill in.
  The automatic court uses event and year, including the purple surface
  seen in Toronto in 2004. Open **Settings** to change the court or follow a player.

- In **Settings** under **First-person camera**, set eye height, setback,
  field of view and head tracking. Try increasing **Opponent** when
  reading the returner or **Ball** to watch a close volley. **Landing
  target** shifts attention toward your shot's destination. **Split step**
  and **Footwork** start at 25%. Set both to zero for a steadier viewpoint.
  The same settings follow the queue until you reset the camera or leave
  the library. Camera movement is estimated. It does not measure head
  motion, gaze or footwork. Prediction mode hides the outgoing direction
  from the lens until you reveal the shot.
- Choose **H2H** beside the player selector to browse the whole collection.
  Rows set your viewpoint and columns pick the opponent. Click a cell or use
  the arrow keys. On a phone, choose a player and tap an opponent. The
  **Matches** and **Points** counts include selections. **With footage**
  counts playable points with a recording timestamp, once per point.
  Blank diagonal cells and dots have no meeting in this archive. Opening a
  pairing starts a new search from the chosen player's end. The swap button
  reverses the viewpoint and the order of the win totals.
- **Matches** loads the current match first when the index covers your
  filters. You can browse another pairing without downloading every rally.
  Moving past either end opens the adjacent match. Switching to game,
  point or shot results, applying a tactical filter or opening **Filtered
  stats** loads and checks the whole selection before showing totals.
- Click the set and game above the scoreboard to open **Match map**. Each
  cell shows the game number and playable points. A blue line marks a game
  with a link to the recording. Empty cells preserve the original order,
  including sets missing from highlights. Choose a game to inspect each
  score, or queue the set, game or match. Select **Current filter** to
  retain a tactical search or **With footage** for timestamped points only.
  **All playable** restores all available rallies in this match. The view
  stays on your chosen end. Selection numbers refer to the excerpt.
- In **Filters**, put the two groups of players on opposite sides of the net.
  To study one player's serve, set **Server** and choose **Service games only**
  to exclude tiebreaks. A point winner, game winner and match winner can be
  three different filters. Point scores show the server first before the
  point. The court scoreboard keeps the players in a stable order and marks
  the server with a dot. A dash in the point column means the clip identifies
  the game, server and point winner but lacks a reliable point score. Choose
  **Unknown** in **Server score first** to find these selections. They can
  have a visible serve side. Exact scores, break points, set points, match
  points and consecutive-point searches exclude them. The JSON uses two
  nulls for the missing score and the exported CSV leaves it blank.
- Under **Tournament tracking**, **Net point** uses tournament credit for
  the whole point. Combine **Player at net** with **Lost at net** to find
  points where a specific player came forward and lost. Add a winning
  stroke filter to narrow this to, for example, backhand winners. A volley
  filter by itself cannot find an approach that forced an error before
  the volley. **No net credit** excludes unreported points. **Filtered stats**
  gives separate denominators for net points and points against a net player.
  The view follows the credited player unless a hitter takes priority. Under
  **Settings**, choose either player, the server, the returner or 3D at any time.
- **Finish unclear** preserves the point winner and known contacts without
  guessing how the point ended. These points are excluded from direct
  winners, misses and the **Won on this shot** filter.
- **Serving situation** selects the whole game, including the opening
  point. Choose **Serving for the match** to see a player serve with a
  chance to close, including attempts broken back. Choose **Serving to
  stay in the match** for cases where a break would end the match.
  Both exclude tiebreaks. Use **Sets before play** to restrict the search
  to the deciding set or to compare servers ahead or behind in sets.
- Under **First four shots**, combine **Speed source** with a speed range
  in km/h to isolate broadcast radar, tournament logs or tracking data.
  Speeds describe the last service attempt. A clip can supply the replay
  clock while its serve speed comes from a different record. **Sources &
  methods**, the point CSV and the match JSON identify the speed source
  separately. Points with no speed are excluded by these controls.
- **Shot record** tells you what each point can support. For combinations,
  choose **All stroke types known**. This still allows unknown targets.
  **Frame timing** selects points with shot clocks from a recording.
  **Tracked marks** and **Manual marks** select points with spatial data.
  **Tournament count** includes points reconstructed from the result and
  number of successful strokes in the event log. The replay adds the
  terminal attempt on an error. Intermediate strokes remain unknown.
  An explicit final forehand or backhand can still match a winner search.
  Use **Exclude count-based replays** to leave those points out.
  The source badge follows each shot. **Timed · modelled** means the video
  supplies a contact time and the player models the flight. **Tracked
  contact** refers to the contact alone. A **Tracked bounce**, **Film
  estimate** or **Marked bounce** refers to that shot’s landing. Open
  the badge for coverage and source frames. Match JSON includes the basis
  on each hit. A recording link alone supplies no shot timing.
- **Order unknown** means the first reliable score of a game establishes
  how many points each player won. These points count in the totals. They
  stay out of the replay and any search that depends on point order.
- In **First four shots → Ace cross-check**, compare tournament log aces,
  aces reported by both sources, or points with different calls. **Finish**
  and the replay use the stroke chart. An event ace can have a charted
  return attempt. Open **Sources & methods** to see both readings. An
  unverified serve has a blank event field in CSV and null in JSON.
- **Final miss** distinguishes shanks and unspecified misses from confirmed
  long, wide and net errors. If the chart records an error without its location,
  the **Modelled miss** badge identifies a visual estimate. It never counts
  as a recorded out ball. A foot fault may still land in the service box.
- Under **Match, game & score**, choose **Set or match point**. To review how
  a player defended a match point, choose **Match point saved** and set
  **Point won by** to that player. To see chances they failed to convert,
  put their name in **Set / match point for** instead. Set points include
  match points. The opportunity comes from the score before play. A missing
  rally contributes no replay. A no-ad deciding point counts as both a
  service game point and a break point. The receiver can choose the side.
  Filtered statistics and the point-list CSV identify whose chances these
  were. Counts of saved and converted opportunities include only the
  selected playable points. The full match file also counts known outcomes
  with no replay.
- **Matches**, **Games**, **Points** and **Shots** change the unit of the list.
  On a phone, the list icon opens the browser. Pick a shot to see its lead-in
  and reply. Play advances to the following match in the list of hits, even
  when several shots qualify in one rally. Switch to **Points** to watch
  from the serve. Use the repeat control to loop the list, repeat one entry
  or stop at its end. Space toggles playback and the arrow keys step between
  strokes outside the controls.
- Shot one is the final service attempt. Terminal misses count. A missed
  first serve has its own field. **Forehand winner** means a forehand drive.
  To include slices or volleys, choose **Winner**, **Last shot** and
  **All forehands**. The hitter of an error is the player who lost the point.
- The match map marks a **Penalty point** or **Game awarded** separately
  from a missing sequence. These rows preserve the score. A game awarded
  without play may have four score entries. They have no playable serve.
  In the study JSON, `finish` is `award`, `award` identifies the scope
  (`point` or `game`), and `scheduledServer` preserves the turn. The server
  and serve side are null. Score totals include awards. Service, return and
  rally statistics exclude them.
- **Call upheld · point awarded** records a point decided by stopping play
  for an unsuccessful challenge. The sequence ends at the shot ruled in.
  It counts towards points won. Winners and errors exclude these decisions.
  In **Sources & methods**, individual stadium radar readings are labelled.
- **Between points** finds responses within a single game, including a
  tiebreak. Select **Missed match point**, then choose the player who held
  that chance. Leave **Same player now** open to compare outcomes. For
  back-to-back errors choose **Consecutive errors**. Forced, unforced and
  unclassified shot errors count. A double fault has its own option.
  The other filters apply to the response. The results and statistics count
  each response once, even when multiple shots qualify. The player follows
  the chosen subject across points unless you change the view.
  Use **Play** with the two point numbers on court to watch the lead-in
  and the result together in continuous playback. In a selection, a pair
  needs explicit adjacency review. Gaps, score-only points and game
  boundaries interrupt the sequence. CSV exports include both links.
- In **Shot sequence**, choose an incoming stroke, your shot, the opponent's
  reply and your follow-up. Set directions for each one. **Incoming** measures
  the time between the previous contact and this one. **To reply** measures
  the time from this contact to the following one. These filters require a
  reviewed recording clock. Left and right for tracked positions face the
  net from the hitter's end. Chart directions use a right-handed receiver as a fixed reference.
  **To opponent’s side** and **Incoming to hitter’s side** use the actual
  playing hand. The same lane can be Federer's forehand corner or Nadal's
  backhand corner. Corner filters exclude serves, the middle and unrecorded
  lanes. To see how the player actually struck the ball, add a stroke filter.
- In **Film estimates · stance & bounces**, pick the previous ball’s
  bounce, the current hitter’s position and their outgoing bounce. Both
  lanes face the net from that hitter's side. The preceding ball plays
  first when you filter its bounce. Choose **Outside singles** to see
  how a player replies from beyond a singles sideline. The hitter can be
  outside the court even when both balls land in. Depth is distance from
  the net. The inner lane is the middle third of the singles court.
  The depth bands end at the service line, 9.1 m and the baseline.
  Estimates are rounded to half a metre. A missing bounce or stance
  cannot satisfy that filter. Tracked contacts and modelled paths never
  substitute for a missing estimate.
- Open the chart icon to see **Filtered stats**. Select a sequence to queue
  every occurrence from the hitter's end. The triangle plays a single example.
  A pattern can occur more than once in a rally. Its shot count includes
  repeats and its win rate counts each point once. Remove the highlighted
  sequence in the list to return to the underlying filters.
- In the same panel choose **Serve**, **Return** or **Rally** under a player.
  Read across a row to see how they directed the ball from the same service
  side, against a given serve, or when the ball came to the same corner.
  Corners follow each receiver's playing hand. They describe direction,
  which can differ from the stroke used. Rally starts with shot three.
  Darker cells mean a smaller share of the recorded shots in that row.
  Each cell shows shot count, point win rate and points won over points
  played. A point can appear in several cells and counts once per cell.
  Missing directions are excluded. **Coded** gives the coverage. Select
  a cell for the exact contacts with the preceding ball when available.
  Remove its direction tag to go back to the same population.
- In **Court zones**, pick a phase and the type of observation. Incoming
  bounce, player position and contact are on the near half. Target bounce
  is on the far half. Left and right always face upcourt with the hitter.
  Colour shows shot frequency relative to the busiest cell. Select a cell
  to open those shots in POV. Reopen stats to narrow them again, for
  example deep incoming balls followed by a mid-court bounce on the right.
  Each area tag can be removed separately. Each point counts once per cell.
  Tracking, hand charts and estimates from film are separate layers. Missing
  locations and positions inferred by the renderer are excluded. A player's
  stance is not their racket contact. Dots may overlap at the source resolution.
  Lanes divide at ±1.37 m, including wider balls in the outer lanes.
  Bounce depth bands end at 6.4, 9.1 and 11.95 m from the net. Position
  bands use the service line, baseline and 2 m behind it. These are descriptive
  bins. Use the charted outcome for line calls.
- Pause on a shot and open **Choices** beside the shot number. Compare
  **This match**, **Head to head** and **All opponents**. The last two
  exclude selected highlights. The comparison starts fresh, including
  points won and lost. Each row shows the share of recorded strokes and
  the share of distinct points won with that choice. Click a row to watch
  those plays from the hitter's end. A rare option may have few examples.
  For instance, on a second-serve return, look for different replies to
  the same serve direction on the same side. Use the condition buttons to
  narrow the comparison. Match the court surface across matches, the
  scoreboard situation, the hitter's previous stroke and target, or the
  same serving role during longer rallies. For returns you can restrict
  serve speed to ±10 km/h or match the recorded serve type. Incoming time
  uses ±150 ms. Match a tracked contact height to ±20 cm, or select the
  incoming bounce and contact areas together. Each area uses the same
  left, centre and right lanes as **Court zones**. A specific contact
  area replaces the broader lane. Hand charts can also match the hitter’s
  position. Missing observations stay out of the comparison. The win rate
  above the choices counts each matching point once, including points
  where the player chose several different replies.
  **Shot sequence** also lets you set the hitter’s previous shot and
  direction manually. Those clips begin two contacts before the decision.
- Use **Court** to follow a fixed end, server, receiver or selected hitter.
  Drag and zoom **3D**, toggle the overhead map or choose a court until you
  restore **By event**. **Predict** pauses before a decision. Pick a lane
  or reveal the shot. From the points list the pause uses the matching
  stroke or defaults to shot three (the last stroke for shorter points).
  In **Shots**, choose a specific stroke, including the serve.
  **Choices → Predict** queues all recorded directions
  in similar situations. It keeps repeated opportunities within a single
  point and drops shots without a charted direction. The running score counts
  only your first guess on each shot. Revealing, then repeating, adds nothing.
  Turn prediction off and on for a fresh score. The share button copies the
  filters, point, shot, view and prediction mode. Your practice score carries
  across matches in this tab. Shared links exclude scores and private
  files. If a correction adds or removes a point, the list shows the new
  order. Links keep their original point IDs. Saved shots on a removed
  point are marked unavailable. The same applies to points added in earlier editions. In a corrected chart, use each point's
  `shareId` in the JSON as the `point` query value.
- Tap the bookmark beside **Choices** to save the active stroke. Open
  **Saved** below the results to see up to 32 strokes kept in this browser.
  Pick one to review it or use **Review shots** to watch them from the
  hitters' end with the incoming ball and reply where available.
  **Whole points** groups multiple bookmarks on a point into one rally.
  **Predict** pauses before the chosen shots. The queue follows the
  library's match order, then the point and shot numbers in each match.
  Continue filtering a list by player, shot or situation. Clear the list
  filter to search the full library again.
- **Share list** includes every saved shot ID, even when a filter hides
  part of the queue. Check the list before sharing it. Opening that
  link leaves the recipient's own bookmarks intact. Editing bookmarks
  doesn't change an open queue or links already shared. Reopen **Saved**
  for your updated list.
- **Coverage** defaults to match charts for broad tactical queries. Selections
  such as highlights and serve-only examples are included for an exact pair
  or match. **Every played point** excludes selections and missing rallies.
  Awards with no serve do not interrupt complete coverage. A discrepancy
  in service totals excludes a match from the complete filters.
  **Complete · service totals agree** also requires a separate event record
  confirming service points played and won for both players. Totals alone
  cannot confirm shot type, stroke order or ball position. Open the sources
  panel to compare listed points with the event total when available.
  In **Matches**, use the menu beside search. **Any timed points** includes
  full and partial timing. **Every played point timed** requires a contact
  clock for every playable exchange in a complete match. **Partial timing**
  includes highlights and matches where only some points have those clocks.
  **Clip timing only** has point windows without shot clocks. A badge such
  as **Timed 18/120** counts timed points out of all replayable points in
  that match. These filters apply before point or shot filters. Use **Shot
  record → Frame timing** for the actual timed points. Timing does not imply
  that every stroke or bounce was identified.
  Incoming and reply times measure contact to contact, including time after
  a bounce. The filters accept up to 8,000 ms for high defensive lobs.
  For a long lob before a smash, replay can estimate when the ball bounced
  if the footage gives only contact times. This estimate affects the
  animation alone. It adds no bounce to your search or download.
  Use **Shot record** for the evidence behind a particular point. Rates describe
  the filtered list only. Some charts have gaps. Score-only records never
  enter playback. Point numbers in sparse selections refer to that selection.
- **Match source** describes available recordings. Use **Point footage** to
  require a timestamp for the point. **Source** opens the corresponding
  external recording near the selected point. Different edits have separate
  clocks. **Partial or edited** finds isolated strokes and slow-motion
  footage. Even when every shot is visible in an edit, its timestamps only
  locate pictures. Replay uses the chart and the timing filters exclude it.
  In a multi-part broadcast, each point links to its own part. Frame
  numbers in the download start at zero for each recording. Use the frame rate
  of the selected point's clip. A highlight can fill a broadcast gap at a
  different frame rate. Select frame timing to require a contact clock. Availability and
  precision vary. Ball tracks, manual marks, film estimates, event statistics
  and shot codes are separate evidence. A model supplies the rest of the
  flight and court-end view. It cannot establish exact line calls or body
  movement.
- **Sources & methods** shows the contributor and coverage and downloads the
  whole chart as a `.tour.json` file. **Upload JSON** recognizes its key and
  offers a link to the public entry. Use a private `match.json` for your own
  match and movie tools.

The collection is for noncommercial study under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
See the [source log and credits](https://tenmulate-study-data.vercel.app/).

### Open a reviewed analysis

Choose **Upload JSON** or drop `match.json` on Match Replay. Wait for
**Match verified** and check the point and contact counts, revision and
short file ID. Choose **Open match**. You can reuse the same file with
your local agent for analysis and player history. The site checks the
file structure and the links between its parts. Review the shots against
your video to check what happened on court.

No account, link, verification code or movie is required. A technical
report, editor project or video receipt lacks the replay inputs. For an
older replay JSON choose it directly. With a plain [analysis JSON](../collaboration/match/README.md)
you can also add matching **Replay cues** under **Separate timing file**.

For a synchronized comparison, select **Match video (optional)** before
opening the match. Use the original recording or the exact approved edit
paired with that match. You can drop the JSON and video together or in either order. A different edit or transcode has a different
identity. Tenmulate verifies the local file and uses the approved cuts for
an edit. Press **Play** or **Play all** to watch the two views together.

In **Camera and cuts**, use **Video above**, **Video below** or **Replay only**.
**Replay only** hides the video. **Remove** detaches it. **Add synced video**
lets you pair one later. Preview video is muted. Scrubbing, playback speed
and point changes follow the replay. An unmapped interval has no picture.
Simulated alternatives temporarily hide the real footage.

An authorized match service can also start a verified transfer from its own
match page. Keep both tabs open until the replay appears. If it expires,
start again at the match page.

Choose **Open JSON** to switch matches. Canceling or failing a check leaves
the current replay intact. Files stay in this tab as you switch sections.
Use **Close match**, reload or close the tab to clear them. Practice saves
and official results are independent.

An app update can finish in the background while you review a match. Save
your export before reopening the app to use that update.

### Watch while the analysis grows

Your analyst can export a series of reviewed points with `match-export
--through N --follow-dir DIR`. After the first export appears, choose **Open
JSON → Follow a review folder** if your browser offers folder
access. Select that folder. Keep Match Replay visible. **Play next point**
lets playback continue as new points arrive. Choose **Stop following** to
keep the current replay and stop checking for new files.

On other devices, open the first file normally. Select the next revision
under **Open JSON** and choose **Add reviewed points to this
replay**. You keep your point, time and viewpoint. Each revision must extend
the previous one without changing earlier shots. If an earlier point needed
correction or you missed a revision, use **Open match** to start from the
latest complete file instead.

### Set the pace and view

Open **Configuration** at the upper right of the court. On a small screen,
use the sliders icon. Choose **Camera and cuts**, **Venue** or **Sound**.

In **Camera and cuts**, set the first and last points, minimum rally length and
playback speed. **Play selection** starts the same cut used by the exporter.

| Cut | What plays |
| --- | --- |
| Compact | The default keeps supported exchanges and trims long waits and superseded faults or lets. Adjust the lead and tail around contacts and flights. |
| Full points | Review the supplied intervals, including pauses and timing-only shots within a playable interval. |
| Shot reel | Choose the hitter and stroke. Try returns by the viewpoint player to compare their preparation on different points. |
| Editor cut | Available with a linked editor MP4. Follow the approved live intervals, including their exact trims. Holds and unselected clips stay out. |

Under **First-person camera**, adjust **Eye height**, **Setback** and
**Field of view**. **Head tracking** at 100% keeps the original demo feel.
Try 110–125% for quicker responses without extra zoom.

- **Attention** adjusts the relative pull of the **Ball**, **Opponent**
  and **Landing target**. Each starts at 100%. The balance shifts during
  preparation, contact and flight. A target needs a supported landing.
- **Movement** starts at 25% on both sliders. **Split step** lifts the view
  and dips it on landing around the opponent’s strike. **Footwork** adds
  a rhythmic rise and directional sway while your player moves between
  positions. Recorded steps take priority over inferred timing. The camera
  settles when the player stops. Set either slider to 0% to turn it off.
- To compare, open **Full points** in the demo as Player A. Play point 1
  with one slider at 100% and the other at 0%. Watch the net at 1.7–1.9 s
  for the split or 2–3 s for the steps. Try 30% for a lighter effect.
  Your first-person export uses the same settings.
- **Reset camera** restores the demo settings while keeping the cut.

In **3D**, position the camera before exporting.
Switching views preserves the source time even if the clip starts earlier or later.
Choose **Reset camera and cuts** to restore the default settings.

**Fill ball path gaps with labelled estimates** starts on. It uses the
recorded flight, bounce and adjacent contacts where possible, then supported
stances or charted regions for less certain paths. Preview and export use
the same choice. Turn it off to compare with the supplied tracks. In the
export plan, expand **Estimated paths** or **Unresolved ball paths** to
locate a shot and its original time range. Unknown positions can still leave
a gap. Playback never turns a display estimate into a measured shot, a point
result or a training statistic.

Where available, **Include less certain estimates from replay cues** lets you
inspect a second reconstruction of sparse club footage. These estimates can
move the drawn player or ball. The status and movie distinguish them from
reviewed tracks. Inspect the error and landing sensitivity in **Match details**.
Neither changing the camera nor enabling estimates changes the score or stats.

### Review a point

- Pick a point in the list or compact point selector. Choose **Player A** or
  **Player B** to see play from that end, even after the players change ends.
  Match details associates A and B with the two IDs in file order. The opposite
  player uses a neutral practice model. Its stock strokes follow recorded
  contact times, with estimated recovery and preparation between hits.
  First person keeps your hands and racket out of view. You can still
  see the service toss, ball, landing marker and the opponent's swing.
  The view starts turning toward a known landing before the strike, follows
  the approach and holds through the bounce. Missing evidence can leave a
  swing or a landing cue unavailable.
- Choose **3D** to see both players. Drag to rotate, Shift-drag or drag with two
  fingers to move, and scroll or pinch to zoom. The **Orbit** button changes
  dragging to **Pan**. With the court focused, arrow keys rotate, WASD moves,
  + and − zoom, and Home resets the view. The home camera widens for deep
  returns and holds that framing until the cut. A manual camera takes priority.
  Switching back to **A** or **B** keeps the point and playback time.
- In **Camera and cuts** or **Export video**, open **3D camera** to adjust
  azimuth, elevation, target (X across the court, Z towards the far end),
  orbit radius and horizontal field of view. Walls and the roof limit camera
  travel. Widen the lens to see more without moving the camera. **Reset view**
  restores home framing without changing cuts or speed.
- If the camera end is known but player positions are missing, choose **3D**
  to follow a recorded ball track. **Estimated positions** means the models
  use adjacent hits, the ball at contact or a stationary baseline stance.
  A missing first-person view stays unavailable for playback and export.
- Open **Configuration → Venue**. Choose **Practice Hall 1** for the
  truss roof, **Practice Hall 2** for the air dome, or one of the six
  other courts. Choose lighting, direction, intensity and spectator seating
  where available. Neither practice hall has stands. On hard courts you can adjust
  [both court colors](#adjust-hard-court-colors) live, including while paused.
  Outdoors, set a time from 05:00 to 23:00
  in 15-minute steps, weather, wind speed and direction. **Done** closes
  the panel. **Reset court** restores the starting court. Your browser
  remembers the scene for each starting court. The recorded flight,
  timestamps and surface used for alternative shots stay unchanged. Replay
  settings are independent of practice. **Reset colors** restores the current
  venue's colors without resetting the time or other scene settings. In
  [portrait view](images/court-colors-phone.jpg), the court stays above
  the settings panel as you scroll.
- Press **Play** to hear both rackets and known bounces. In
  **Configuration → Sound**, mute or restore all sound, or adjust
  contact, bounce, ambience and crowd levels. These controls also apply to practice
  and drills during this visit. Seeking is silent until you play again.
- Toggle **Trajectory** to show or hide the line. The ball stays visible
  wherever its position is known. A ring marks each known landing and
  pulses on impact. After a supported final in or out bounce or net strike,
  **Simulated finish** keeps the ball moving until the cut. This can include
  a wide miss tracked to just before landing. The ball can pass
  behind the camera. An unrecorded bounce gets no marker. Your browser
  remembers the line setting and uses it to initialize the export dialog.
- The scrubber shows elapsed time within the current clip. Dots mark contacts. Select
  a shot to pause at its exact contact, or use the speed menu and flight path
  switch. The shot row scrolls for longer rallies. With focus outside controls,
  Space toggles playback and Left or Right moves 100 ms. Escape leaves the
  expanded court.
- Tap the point label over the court for the source interval, recording time
  of the selected contact, timing uncertainty, confidence and file identity.
  A partial point contains only known shots. A gap keeps its position in the
  match. Continuous playback skips unavailable intervals. Pressing
  **Play** on a paused gap starts the next available point.
- Camera, body and racket movements are reconstructed. Only a supplied
  measured sample can carry the **Measured sample** label. Interpolated flight
  and fitted rebounds are estimates. An isolated contact has no continuous
  track. If the camera end or player position is unknown, use the timeline.
  No missing ball path is replaced by a practice feed.

![The same contact from above and behind the baseline in 3D, showing both practice players and camera controls](images/match-replay-3d.jpg)

### Export a video

1. Open **Export video** using the video camera icon. Check the source, point
   count, revision and short file digest. Choose **First person only**, **3D
   only**, or a comparison. Set **Video above** or **Video below**.
2. For a comparison, select the exact local file used for the analysis. A watch
   link, a different edit, or a fresh transcode cannot establish the same
   timeline. A source mismatch stops export before the first frame.
   For **Editor cut** choose the exact MP4 linked to the cues instead. The
   video can retain its approved scorecards. An arbitrary edit cannot be used.
   For the built-in demo, use the original 112-second practice excerpt.
   The recording stays on your device. An attached video is preselected
   for its matching cut. Switching clocks requires the corresponding file.
   **Include racket and bounce sounds** follows your replay sound setting.
   Clear it for a silent video. If you select **Include court audio** for a
   comparison at 1×, the selected file's sound replaces those effects. Use mono or stereo
   AAC-LC for MP4 or Opus for WebM.
3. Choose A or B, all playable points, the current point or an inclusive point
   range. The footer keeps the analysis filename or demo name, point count
   and planned duration visible next to the render action. Check them before
   starting. Pick the width and whether to show the flight path. The default
   **60 fps** gives smoother camera turns. Choose **30 fps** for fewer
   frames to render. Neither setting adds detail to the source recording.
   Choose up to 1920 × 1080 per panel if your device can encode it. Lower
   the resolution if your browser runs short of memory or encoder capacity.
   A stacked video has two equal panels. Points without usable tracks or a
   camera position are normally skipped and counted in the summary.
   Expand **Coverage details** to check each omitted shot by point, shot
   number and recording time. An opening serve with an unknown attempt can
   shift the displayed shot numbers. The agent receipt links each number
   to the original shot ID and output frame. **Timing only** is inside a
   retained interval. **No camera position** means that a ball track exists
   but the chosen viewer lacks a reliable stance. Try **3D court** for these
   shots. **No ball track** calls for a review of the source observations.
   An editor cut, serve replacement or shot filter can also remove valid hits.
   Use the approved MP4 with its matching cues for an **Editor cut**.
   New cues retain the exact first and last pictures of each interval.
   At the same frame rate and normal speed a complete cut keeps every
   approved picture. A return can still follow a timing-only serve when
   the original flight is unclear.
   Choose **Camera and cuts → Diagram** to see the same panel throughout,
   even on flights with 3D data. Each new hit clears the old marks.
   Rings mark observed foot placements after contact. When available, the
   hit-to-bounce interval and serve speed appear after the bounce. A range
   is an estimate. A response time on this panel is a recording timestamp.
   Export places your recording or approved cut above the diagram.
   Choose **Keep timing-only clips with a diagram** to keep real footage for
   those contacts. **Shot reel** keeps only hits matching the filters. For
   example, choose your player and returns to review the real return even
   when the ball disappears. **Compact** keeps the shorter windows.
   **Full points** and **Editor cut** keep the supplied intervals. The diagram
   marks recorded contacts and bounces as they happen. It cannot recover a
   missing flight. Points with no timed shot stay out. If the local file
   includes camera marks, the small 2D panel shows the positions seen so
   far in the original picture. The dots stay in the camera's orientation
   when you switch court ends. Hide them with **Show flight path**.
   **Est. contact height** and **Est. net clearance** show ranges in cm when
   the camera supports them. The first measures the ball centre above the
   court. The second measures the gap below the ball at the net and appears
   after the supporting observations. A missing range is unknown. Switching
   off the dots leaves these estimates visible.
4. For a longer selection, enable **Save directly to disk for longer videos**
   if your browser offers it. Choose **Choose file and render** and pick a new
   destination. For a normal export choose **Render video** and preview
   before saving. Keep this tab visible and the screen awake.
   Rendering may take longer than the match. Cancel to change the selection.
   Review the finished video, then choose **Download MP4**, **Download WebM**
   or **Share** if available. On iPhone, try **Share → Save Video** for a
   compatible MP4. Close the dialog only after saving the file.

Export uses the selected pace, court, camera and cut. It follows the reviewed
sequence even if you were trying a simulated alternative. Check the selected
contacts and skipped points before saving. A point may have only some
supported flights. The browser needs a compatible video encoder. A 3D view
also needs WebGL. **Camera and cuts**
can include timing diagrams during interactive review. Only a comparison
export can retain these intervals with the verified recording.
For jobs over the 256 MiB memory budget, use direct saving or temporary
browser storage where available. Keep enough space for the file. If both
options are unavailable, lower the resolution or choose a shorter range.
The original file, analysis and match result remain unchanged.

### Ask a local agent to render

See the [agent instructions](../public/llms.txt). Leave the empty page open in the browser you authorized for the agent, or let
it use a separate browser. Tell it which match and player to use and whether
you want first person alone or a comparison. For example, “Make a 0.75× reel
of B's returns with the original above it. Deliver the MP4.” The agent can
[load the local files and render](technical-architecture.md#local-replay-agent)
without copy and paste. A verified analysis, a preview and a completed movie
are different steps. For a movie, expect the file and a summary of what was
included. Use **Cancel export** to interrupt the job.

### Try another shot

Select one of your own supported contacts, or switch to the hitter's view.
Try **Crosscourt** or **Down the line**. On a supported serve, try **Wide
serve** or **Down the T**. These choices need a supported surface, a plausible
contact and the hitter's position. The simulated ball starts at that exact
contact. It follows the local physics model through the bounce and stops
without predicting the reply or declaring a winner. **Original** returns to
the source instant you left. Neither the analysis nor the official match
record is edited.

## View and playback

Drag outside a zone to look around, use the wheel to zoom, and use WASD to move
the setup camera. The displayed camera controls also allow height and direction
changes. Camera-position and perspective presets can be saved separately.
**Ball highlight** changes the approaching ball's appearance without blurring the
court. Playback provides pause, seek, restart, variation and fullscreen controls.

On touch tablets, start with **Auto**. It loads lighter venue models, keeps
the shadows of moving players and balls, and adjusts resolution as the frame
rate changes. **Performance** limits resolution for a steadier workload.
**Quality** adds finer stadium details and more precise sun shadows, which can
use more battery. The seam follows the ball's spin as it changes on the bounce.

In the [hard](images/outdoor-hard.jpg), [clay](images/outdoor-clay.jpg) and
[grass](images/outdoor-grass.jpg) stadiums the display shows the latest
launch speed in km/h for either side. Slowing playback keeps the same
reading. The [indoor courts](images/indoor-courts.jpg) use hall lighting.

Tour courts include indoor finals halls, a desert arena, riverside stands,
a petal roof, a coastal terrace, a forum, a steel-roof clay court, two eras
of the Miami tournament, indoor galleries, two alternating Canadian stops,
a diamond-shaped roof and two Gulf hard courts. Further settings cover
Sydney under the roof, the halls in Vienna and Rotterdam, Acapulco’s former
hard court, Barcelona’s club grounds and Hamburg’s cable canopy.

Match study uses the event and year to suggest a stylized court. The library
distinguishes the New York and Paris venues across eras, Madrid's indoor
and blue clay editions, and Tokyo before and after renovation. The Olympic
matches use settings for Beijing, London, Rio, Tokyo and Paris. Other stops
include Halle, Queen’s Club, Washington, Brisbane, Stuttgart and Astana.
In the indoor collection, the black team-event court, the singles-only
court in Milan and the hall in St. Petersburg have different layouts.
The two Swiss home ties use indoor clay in 2005 and hard court in 2006.
Melbourne through 2007 has a green court. Before 2019 the Paris clay event
uses an open stadium, and the 2003 and 2004 year-end events use an outdoor
court in Houston. The two team finals in Seville use different covered
clay settings for 2004 and 2011. Other stops include Antwerp's indoor
court, Nice and Stuttgart's earlier clay venue. The 2022 matches in
Metz and Sofia have their own halls. Cologne in 2020 and Marseille in
2021 open with empty stands. The 2023 team knockout rounds use Málaga.
The three outdoor Spanish ties in Madrid, Benidorm and Valencia each
have a distinct clay setting. The indoor ties in Birmingham, Alabama,
Belgrade, Glasgow and Niš use the host city and season. The 2023
Germany–Switzerland qualifier opens on Arena Trier’s green indoor hard
court with a charcoal surround. You can also play on the older Sydney
open court, Los Angeles hard court, Estoril and Buenos Aires clay,
Eastbourne grass and Adelaide hard court. The relocated 2020 Cincinnati
meeting between Murray and Zverev opens on the outdoor Grandstand
in Queens, with blue paint, a green surround and empty seating.
For events that move between cities, the round can matter too. When a
team event omits both countries, the year, round and player pairing
can identify the host, including the two first-round ties in 2009. You can
override the suggestion. Other matches use a court with a similar surface.

Two indoor practice halls are available in practice setup, drills, the editor
and Match Replay. You can save the venue with your practice session.

- [**Practice Hall 1**](https://tenmulate.xiaotianfanx.com/venue-review.html?venue=paris-practice&camera=corner) has green curtains and overhead trusses.
- [**Practice Hall 2**](https://tenmulate.xiaotianfanx.com/venue-review.html?venue=air-hall&camera=corner) puts the blue court under an air-supported roof with indirect lighting. The nets on either side separate the neighboring courts.

[Inspect all courts](https://tenmulate.xiaotianfanx.com/venue-review.html?venue=clay-sunset-arena&quality=performance&audience=full&camera=corner).
Drag to look around, then pinch or use the wheel to zoom. Choose a camera
to return to its starting view. You can change the time of day outdoors
or the lamp settings indoors. Copy the address to share the selected
court, camera preset, quality, crowd, lighting and any hard-court colors.
[Preview a two-tone blue court](https://tenmulate.xiaotianfanx.com/venue-review.html?venue=hard-open-arena&court=%2315539b&runoff=%23378cc3&camera=corner).
Viewer settings are separate from your practice setup.

**Sound** is available while configuring and during playback. If prompted, select
**Tap to enable sound**. Adjust contact, bounce, training cues, ambience and crowd
levels; **Crowd sound** and **Mute all sound** are independent controls. The mix
follows you between setup and playback for this visit; reload restores defaults.
Stereo playback places impacts relative to the camera. The court surface changes
the bounce sound. Outdoor wind and rain follow the weather settings. Seeking
skips the intervening sounds. Speaker and Bluetooth latency can still affect
when you hear an impact.
Pause/backgrounding fades sound. Loading/failure status offers **Retry sound**;
procedural fallback keeps cues available when recorded samples are unavailable.

**Cast** provides screen-mirroring instructions and an optional local court-capture
preview. iOS uses Control Center to connect to a receiver. The app cannot establish
or verify that connection. Capture can include practice audio; master mute also
silences captured sound.

## Saving, language and offline use

**Save drill**, **Save shot**, **Save config** and **Save preset** save to this
browser on this device. Quick Practice keeps one saved config per mode. Camera
position presets store location; perspective presets store viewing direction and
field of view. In development only, the save dialog also offers project defaults.

Unfinished editor drafts recover separately and do not overwrite saved drills.
Export important drills as JSON before clearing browser data. Browser saves are
not synchronized across devices. Previously loaded assets can work offline;
missing assets still require a connection.

Chinese browser languages start in Simplified Chinese; other browser languages
start in English. Change this with the language selector. Built-in content has
both languages; your own names, descriptions and cues remain as you wrote them.
