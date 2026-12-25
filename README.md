# Tenmulate

**[Open Tenmulate](https://tenmulate.xiaotianfanx.com)**

A first-person tennis rehearsal tool for shadow-swing timing, reading incoming
balls, and visualizing tactical shot sequences. Use a large display with enough
clear space to move and swing safely.

![An incoming return viewed from behind the grass baseline](docs/images/grass-return.jpg)

## What you can practice

- **Quick Practice** lets you rehearse Rally, Return, Volley and Overhead.
  Choose a starting view and landing zones. The preview and timed set follow
  the incoming ball and the opponent. Set **Camera motion** to 0% for a fixed view.
- **Drills:** rehearse combinations of your shots, opponent returns and camera
  movement, with configurable repetitions and rest.
- **Editor:** open or create a drill from the library, arrange reusable shots,
  and preview the sequence before practicing.
- **[Video Analysis](https://tenmulate.xiaotianfanx.com/video-analysis)** lets
  you compare up to nine local videos, synchronize contact frames and step
  through each clip at its own speed. For serve speed, review court lines
  detected in the current frame, adjust endpoints or draw them manually.
  Zoom into frames, trim excerpts and crop each clip. Preview and export arranged
  grid videos or contact sheets with selected clips and time ranges.
- **[Match Replay](https://tenmulate.xiaotianfanx.com/match-replay)** starts
  with **Upload JSON** and **Open demo**. Choose the demo to explore nine
  practice points. Open **Configuration** for camera, cuts, venue and sound.
  Review either end or orbit the 3D court, adjust pace and cuts, then export
  a replay on its own or below a verified recording or linked editor cut.
  A [local agent](docs/technical-architecture.md#local-replay-agent) can
  load a match from the empty page and hand it back or render a video.

Six arenas and two practice halls, spatial sound and ball highlighting
support the rehearsal. The interface and built-in content support English and
Simplified Chinese; your own content stays in the language you wrote it.

## Movement and court views

[Compare camera motion at 25% and 100%](docs/images/practice-camera.mp4).
The top view uses the default 25% setting. Both views follow the same rally,
lob and corner switch. The [camera guide](docs/user-guide.md#set-your-view)
explains how to adjust tracking. See the [practice partner](docs/images/practice-partner.jpg)
in the ready position and on both groundstrokes.

[Watch seven sequences at normal speed and half speed](docs/images/crosscourt-recovery.mp4).
The distances below measure travel from the split landing to the hitting
position. Compare the [four forehand stances](docs/user-guide.md#choosing-a-stance)
at the same contact height or see how the opponent [plays a low backhand](docs/user-guide.md#reading-a-low-ball)
when the bounce stays below the knees.

![A weight shift, a forehand adjustment and a running backhand, each shown in preparation and at contact](docs/images/crosscourt-footwork.jpg)

The stadium views use **Quality** with full stands and elevated cameras.
In the [interactive viewer](https://tenmulate.xiaotianfanx.com/venue-review.html?venue=clay-sunset-arena&quality=performance&audience=full&camera=corner),
drag to look around and pinch or use the wheel to zoom.
See the [three indoor courts](docs/images/indoor-courts.jpg) for the
timber hall, covered clay and indoor grass settings.

![Late sunlight crossing the clay stadium](docs/images/outdoor-clay.jpg)

![Evening lights around the hard court](docs/images/outdoor-hard.jpg)

![Grass court viewed from the corner stands](docs/images/outdoor-grass.jpg)

These closer views use **Auto** rendering at tablet dimensions.

![Evening light and slide marks on the clay court](docs/images/clay-evening.jpg)

![A serve at the worn grass baseline](docs/images/grass-serve.jpg)

![The felt and seam of an incoming ball on hard court](docs/images/ball-detail.jpg)

## Saves and privacy

On the website, drills, shots, configurations and view presets save in this
browser on this device. There is no account sync or cloud database. Clearing site
data removes those saves; export important drills first. Previously loaded
content can be reused offline, but uncached assets still need a connection.

## Scope

Tenmulate visualizes ball timing and tactical sequences. It does not track your
body or racket, assess your actual reaction speed, or replace live-ball practice
and coaching. Casting to a TV uses your device's screen-mirroring controls; the
website cannot establish or verify that receiver connection.

## Documentation

- [User guide](docs/user-guide.md)
- [Architecture](docs/technical-architecture.md)
- [Known limitations and open work](docs/open-questions.md)
- [Asset attribution](docs/asset-attribution.md)
- [Build and contributor guidance](AGENTS.md)
- [Match replay collaboration and draft analysis format](collaboration/README.md)

The app uses React, TypeScript, Vite and Three.js. No repository-wide open-source
license has been selected; third-party assets retain their own licenses.
