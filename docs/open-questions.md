# Known limitations and open work

These items are unresolved scope or validation work, not promises of a release
schedule. Completed features belong in the user guide and architecture.

- **Technique and reach calibration:** independent coach review of contact poses,
  grips, footwork and reaction/coverage assumptions. The model does not measure
  the user's physical movement or fitness. A dedicated one-handed topspin
  backhand remains future work. Step selection and braking are procedural.
  The leg solver preserves segment lengths but does not simulate forces
  or guarantee clearance for every combination of user-authored shots.
- **Device coverage:** real Safari/iOS, lower-power hardware, TVs and projectors
  need broader performance, audio-latency, display-calibration and interaction
  testing. Desktop tests do not establish device-wide compatibility.
- **Match replay** depends on reviewed singles analysis in the draft exchange
  format. A stacked export verifies the local recording against the package.
  File integrity cannot establish consent, the accuracy of estimates or
  server revision history. Direct opening requires a browser that
  preserves the opener for the initial cross-site message. Device testing
  remains open. Sparse tracks can leave gaps.
  Camera, footwork and grip are estimates. The simulator models one alternate
  shot. Doubles, live account retrieval, inferred replies and automatic scores
  remain outside this format. Export on phones depends on WebGL resources,
  browser encoder availability and storage quota. Direct writes and private
  browser storage can handle larger selections. Check real iOS/Android limits.
  A mapped editor MP4 needs the matching approved cut. Unknown footage and
  arbitrary transcoded edits have no reliable source clock. Test camera heights
  and lower-confidence drawings on more independent club recordings before
  treating any single-camera reconstruction as a measurement.
  Timing precision of the original review limits the contact alignment.
- **Video analysis:** nine high-resolution/high-frame-rate videos require
  target-device decoder and memory testing. Shared decoded-frame playback preserves
  contact alignment and can skip intermediate refreshes or buffer on slower
  devices. Check sustained rates and rapid direction changes on real phones,
  especially with long keyframe intervals and indexed native fallback. Real-device codec/profile coverage, export encoder support and large
  image-sheet memory use need broader validation. Browser codec support, untagged color profiles, canvas HDR
  rendering and phone slow-motion/edit metadata vary; encoded presentation timing
  is used, not an inferred capture frame rate. Comparison sessions are visit-only.
- **Long-session and offline reliability:** extended mixed-session testing and
  a complete deployed service-worker upgrade/offline lifecycle check remain useful
  acceptance work. Uncached content cannot be promised offline.
- **Delivery asset ownership:** introduce an explicit set of runtime assets derived
  from active motion, venue, audience and audio manifests. Retain historical motion
  evidence and character-authoring inputs outside that delivery set, with a tested
  restore path. Validate all required URLs, hashes, licenses and service-worker
  upgrades; distinguish deployment savings from Git history and GPU memory.
- **Toolchain separation:** evaluate an optional asset-authoring package and an
  external versioned tool location shared by the frontend and MotionLab. The lab's
  production and pose-diagnostic requirements currently install into one environment;
  separate them before retiring optional packages. Resolve the diagnostic lockfile's
  overlapping OpenCV distributions rather than uninstalling one in place.
- **Measured runtime budgets:** measure cold/warm startup, launch latency, venue
  switch peaks, long-session memory and frame-time percentiles on target devices.
  Evaluate byte-bounded session reuse, concurrency limits and fewer download-buffer
  copies while preserving deterministic results, stale-result rejection and each
  subscriber's cancellation. Existing quality variants and adaptive resolution are
  the baseline.
- **Renderer upgrades:** evaluate KTX2/Basis textures and measured geometry/shadow
  budgets before a renderer migration. A WebGPU prototype needs explicit material,
  custom-shader, capture and device-compatibility validation; it is not an assumed
  speed improvement. Keep the current renderer available until parity is proven.
  Moving shadows in gameplay approximate the silhouette of the rig. Crowd
  members use seated cards, so close side views can reveal flat profiles
  and repeated faces. The stadiums are original court designs.
- **Casting:** the current app offers local court capture and screen-mirroring
  instructions. Direct website-to-existing-TV-receiver transport is not provided;
  the website cannot confirm a mirroring connection.
- **Audio realism:** venue acoustics are authored approximations, not measurements
  of the depicted buildings. Volley/drop-shot and overhead contact sounds reuse
  related recorded shot families; broader shot-specific recordings and physical
  speaker/device evaluation remain possible improvements.
- **Accessibility:** broader keyboard, screen-reader and touch-device validation
  remains needed, particularly for the spatial editor.
- **Licensing:** a repository-wide source-code license has not been selected.
  Third-party asset notices remain in force; a broader distribution-rights review
  is separate from build success. See [asset attribution](asset-attribution.md).

- **Motion-analysis acceptance:** real-device Safari/iOS memory, thermal and
  preparation-time profiling remains necessary, especially with nine clips and
  long high-FPS excerpts. Browser-only point tracking cannot guarantee fast-ball
  identity through occlusion or distinguish identical targets. Anchored reconstruction
  now connects uncertain sections continuously, but estimated geometry is not recovered
  visual evidence. Adaptive appearance and candidate-path selection retain observed
  turns without manual turn labels, but confidence thresholds and inferred-impact
  detection still need broader real-footage evaluation, including long occlusion,
  severe motion blur and rapid racket rotation. Corrections remain useful when
  visually indistinguishable targets cross. MoveNet estimates one player's projected pose, not persistent
  multi-person identity or racket geometry. Full-frame pose recognition uses automatic
  recovery regions and short missing limbs can be estimated. Temporal joint curves
  reduce derivative noise, but severe blur, body occlusion and crossing players
  still need broader real-footage and physical-device validation. Automatic capture-time/slow-motion metadata,
  camera stabilization, calibrated physical units for general tracks/poses, general 3D reconstruction and durable
  analysis-session storage are not implemented.

- **Serve-speed validation:** reviewed court/net calibration and endpoint flight
  reconstruction provide a conditional launch-speed estimate. Court-line suggestions
  target clear baseline views. Side angles, clutter, occlusion, severe crops or
  distortion can still produce missing or incorrect references. Test more devices
  and surfaces, particularly when tape overlaps distant paint. Validate against
  radar and accurately measured camera/court geometry across real footage and
  physical mobile devices before making accuracy claims. Contact height is now
  derived conditional on an assumed depth inside the serving baseline; contact
  depth and recording slowdown remain explicit assumptions. Two-frame calibration
  estimates smooth drift. Nonlinear shake, rolling shutter, and uncertain exposure
  during a contact streak still need validation. Mild calibration residuals expand
  uncertainty and gross discrepancies need correction. Manual centred radial correction and
  intermediate-point lift fitting help with distortion and kick serves, but need
  real-world validation. Off-centre/strong fisheye distortion, sidespin, wind, camera
  motion and missing first bounces remain limitations. Partial courts work only with
  sufficient independent references. Four-line reduced mapping uses square-pixel, zero-skew
  camera assumptions and an optical-centre sensitivity envelope; arbitrary crops,
  very short net references and sparse-pose ambiguity need more real-footage
  validation. The sensitivity envelope is not a confidence
  interval. Speed annotations are session-local; optional grid-export labels snapshot
  the current estimate.

Automatic technique assessment, accounts, cloud sync and video-to-drill
reconstruction are outside the current implementation.
