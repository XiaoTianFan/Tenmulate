# Tenmulate

**[Open Tenmulate](https://tenmulate.xiaotianfanx.com)**

A first-person tennis rehearsal tool for shadow-swing timing, reading incoming
balls, and visualizing tactical shot sequences. Use a large display with enough
clear space to move and swing safely.

![An incoming forehand viewed from behind the grass baseline](docs/images/grass-return.jpg)

## What you can practice

- **Quick Practice:** Rally, Return, Volley and Overhead describe the shot you
  want to play. Configure the opponent's incoming ball, camera and landing zones;
  Reset config restores the selected mode's defaults.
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

## Court views

These frames show tablet **Auto** rendering. The closer camera angles show
the racket at contact and the seam on the incoming ball.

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
