import type { CameraConfiguration } from '../rendering/TennisScene';
import type { ResolvedTrajectory } from '../trajectory/physics';
import { appendFlightCues } from './sessionCues';
import { AudioCueCursor, type SpatialCue } from './spatialCues';
export type PreviewFlight = Readonly<{ trajectory: ResolvedTrajectory; time: number; endTime?: number }>;
export type PreviewAudioFrame = (time: number, flights: readonly PreviewFlight[], camera: CameraConfiguration, feedBounce?: SpatialCue) => void;

/** Flight age comes from the renderer, including continuous-preview batch offsets. */
export function previewFlightCues(time: number, flights: readonly PreviewFlight[]): SpatialCue[] {
  const cues: SpatialCue[] = [];
  flights.forEach(({ trajectory, time: age, endTime }, index) => {
    const start = time - age;
    appendFlightCues(cues, trajectory, `${Math.round(start * 1000000)}:${index}`, start, endTime);
  });
  return flights.length > 1 ? cues.sort((a, b) => a.time - b.time) : cues;
}

/** Keep only the flights from the last draw. A batch can replace a ball between frames. */
export class PreviewAudioCursor extends AudioCueCursor {
  private flights: readonly PreviewFlight[] = [];
  private schedule: readonly SpatialCue[] = [];

  override reset() {
    super.reset();
    this.flights = []; this.schedule = [];
  }

  advanceFlights(time: number, flights: readonly PreviewFlight[], running: boolean, feedBounce?: SpatialCue) {
    const delta = time - this.previous;
    if (!running) flights = [];
    const same = (a: PreviewFlight, b: PreviewFlight) =>
      a.trajectory === b.trajectory && a.endTime === b.endTime && Math.abs(a.time + delta - b.time) < 1e-8;
    let timeline = this.schedule;
    if (delta < 0 || flights.length !== this.flights.length || !flights.every((flight, i) => same(this.flights[i]!, flight))) {
      // A half-volley can follow a bounce during one slow frame. Keep the final
      // crossing only if the previous physical flight really expired this frame.
      const expired = running && delta > 0 && delta <= .2 ? this.flights.filter(flight =>
        flight.endTime !== undefined && flight.endTime > this.previous && flight.endTime <= time
        && !flights.some(active => same(flight, active))) : [];
      this.schedule = previewFlightCues(time, flights);
      timeline = expired.length
        ? this.schedule.concat(previewFlightCues(this.previous, expired)).sort((a, b) => a.time - b.time)
        : this.schedule;
    }
    if (feedBounce && feedBounce.time > this.previous && feedBounce.time <= time) {
      timeline = timeline.concat(feedBounce).sort((a, b) => a.time - b.time);
    }
    this.flights = flights;
    return this.advance(timeline, time, running);
  }

  override advance(cues: readonly SpatialCue[], current: number, running: boolean) {
    // A zero-time opening sounds once on each editor loop.
    if (running && current === 0 && this.previous > 0) super.reset();
    return super.advance(cues, current, running);
  }
}
