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
- **Video Comparison:** review up to nine local videos side by side, mark contact
  frames and synchronize playback or frame stepping with independent clip speeds.
  Zoom into frames, trim excerpts and crop each clip. Preview and export arranged
  grid videos or contact sheets with selected clips and time ranges.

Six court environments, venue-aware sound, adjustable views and ball highlight
support the rehearsal. The interface and built-in content support English and
Simplified Chinese; your own content stays in the language you wrote it.

## Movement and court views

[Watch Rally, Overhead and Corner switch from the player's view](docs/images/practice-camera.mp4).
Follow the ball from the opponent's preparation through your contact and
recovery. The [camera guide](docs/user-guide.md#set-your-view) shows how to
adjust the movement, and the [close-ups](docs/images/practice-partner.jpg)
show the ready position and both groundstrokes.

[Watch Corner switch at normal speed and half speed](docs/images/crosscourt-recovery.mp4).
Follow the split step into the first push, then watch the opponent brake
after a running backhand. The last sequence shows a short lateral adjustment.

![Forehand, recovery, split landing, push, run and backhand](docs/images/crosscourt-footwork.jpg)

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

The app uses React, TypeScript, Vite and Three.js. No repository-wide open-source
license has been selected; third-party assets retain their own licenses.
