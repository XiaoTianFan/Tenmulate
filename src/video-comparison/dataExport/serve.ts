import { cameraAt, mappingFrame } from '../speed/cameraMotion';
import type { Camera, CourtAnchor, CourtLines } from '../speed/types';
import { cameraPoint } from '../speed/lens';
import { atDepth, atHeight, contactCourtDepth, COURT } from '../speed/geometry';
import { COURT_LINES, isNetLine, newServeSetup, type BallMark, type GroundLine } from '../speed/types';
import { exportMetadata, frameReference, timeAt } from './common';
import type { DataExportRequest } from './types';
export function serveSpeedData(request: DataExportRequest) {
  const { clip, result, calibration, issue } = request,
    setup = clip.serve ?? newServeSetup();
  const camera = result?.camera ?? calibration;
  const moving = !!setup.motion?.enabled,
    motion = result?.motion ?? request.cameraMotion;
  const second = motion?.second ?? request.secondCalibration;
  const advance = result?.streakFit?.advanceSeconds ?? 0;
  const reference = (key: CourtAnchor) => {
    const frame = mappingFrame(setup, key);
    return frame === undefined ? null : frameReference(clip, frame);
  };
  const pixel = (p: { x: number; y: number }) => ({
    x: p.x * clip.sourceWidth,
    y: p.y * clip.sourceHeight
  });
  const ball = (mark?: BallMark) =>
    mark
      ? {
          ...mark,
          ...frameReference(clip, mark.frame),
          imagePixels: pixel(mark),
          radiusUnit: 'source pixels'
        }
      : null;
  let contactPosition: number[] | null = null,
    bouncePosition: number[] | null = null;
  if (camera && (!moving || motion)) {
    const hitView = cameraAt(
      camera,
      motion,
      advance ? -advance / result!.streakFit!.nominalFlightSeconds : 0
    );
    const landView = cameraAt(camera, motion, 1);
    try {
      if (setup.contact?.frame === clip.contact)
        contactPosition = atDepth(hitView.p, cameraPoint(hitView, setup.contact!), contactCourtDepth(setup));
    } catch {
      /* Export annotations even if geometry is incomplete. */
    }
    try {
      if (setup.bounce)
        bouncePosition = atHeight(landView.p, cameraPoint(landView, setup.bounce), COURT.ballRadius);
    } catch {
      /* See calibration diagnostics. */
    }
  }
  const describeLines = (lines: CourtLines, camera?: Camera) =>
    Object.entries(lines).map(([key, mark]) => ({
      id: key,
      name: COURT_LINES[key as keyof typeof COURT_LINES],
      ...frameReference(clip, mark!.frame),
      pointsNormalized: mark!.points,
      pointsPixels: mark!.points.map(pixel),
      span: isNetLine(key) ? 'vertical' : key === 'nearCenter' ? 'centre' : (mark!.span ?? 'full'),
      detectedHalf: camera?.mapping?.halves[key as GroundLine] ?? null,
      courtPointsMeters:
        camera?.controls
          ?.filter((c) => c.mark === key)
          .sort((a, b) => a.endpoint - b.endpoint)
          .map((c) => c.world) ?? null,
      pixelFloor: mark!.pixelFloor
    }));
  let totalLength = 0;
  const trajectory = result?.path.map((point, i, path) => {
    const previous = path[i - 1];
    if (previous) totalLength += Math.hypot(...point.world.map((v, axis) => v - previous.world[axis]));
    return {
      physicalSecondsSinceContact: point.time,
      sourceTimeSeconds:
        timeAt(clip, setup.contact!.frame)! +
        (result?.fittedTiming?.hitOffset ?? 0) +
        (point.time - advance) * setup.slowdown,
      imageNormalized: { x: point.x, y: point.y },
      imagePixels: pixel(point),
      courtPositionMeters: point.world,
      cumulativeLengthMeters: totalLength
    };
  });
  return {
    ...exportMetadata(clip, 'serve-speed'),
    method:
      'Endpoint reconstruction with quadratic drag and optional robust Magnus-lift fitting from intermediate ball points. Consistent flight marks can support a circular horizontal arc. No spin rate is inferred. Sensitivity envelope, not a statistical confidence interval.',
    reference:
      'https://github.com/XiaoTianFan/tennis-point-edit-review/tree/2b63d12ad7dfb85c30d4c2e3d38e5c9d873a6b78',
    status: result
      ? 'estimated'
      : issue
        ? 'needs-review'
        : camera && (!moving || motion)
          ? 'calibrated'
          : 'annotations-only',
    issue: issue ?? null,
    units: {
      annotations:
        'Normalized source-image coordinates, except radius/pixelFloor/pixelError in source pixels. Centre spans join the near service-line intersection to the ground beneath the net centre (6.4 m), in that order. Half spans join the centre to a singles sideline; detectedHalf uses original unmirrored sides. courtPointsMeters contains only calibrated observed endpoints.',
      camera:
        'Row-major 3×4 projective matrix: [u,v,w] = P × [courtX,courtY,courtZ,1]; corrected image position = [u/w,v/w]. If camera.lens is present, use the inverse centred radial correction to obtain original source-image coordinates. Correction: d=(image-[0.5,0.5])*[width,height]/(hypot(width,height)/2); corrected d = d*(1+k*|d|²/(1+|d|²))/(1+max(k,0)/2).',
      court:
        'Metres: origin at near baseline centre on ground, x rightward in original image, y toward far baseline, z upward.',
      result:
        'launchKph/rangeKph/horizontalMeanKph: km/h; distance: horizontal contact-to-bounce metres; velocity: [horizontal along-flight, vertical] m/s; flightSeconds: physical seconds; path x/y: normalized image, z/world: metres, time: physical seconds since contact.',
      errors:
        'camera rms/checkError/residuals/pixelError and flightRms: source pixels. netClearance/contact3D/contactHeightRange/bounce3D: metres.',
      fittedTiming:
        'offsetSeconds is the motion fit relative to a source frame in seconds. hitOffset and bounceOffset are the offsets actually used, before recording slowdown. Manual events use original frame times.',
      lateralBend:
        'lateralBendMeters measures signed horizontal midpoint displacement toward (-dy, dx) relative to the contact-to-bounce chord. launchDirection is a horizontal unit tangent.',
      assumptions:
        'contactDepth/depthError: metres; frameError: frames per endpoint; slowdown: source-seconds / physical-second; drag/dragError/liftError and fitted lift/liftRange: 1/m. Negative lift bends the flight downward (topspin); this is not a spin-rate measurement. lens: dimensionless radial correction, held fixed in the sensitivity trials. flightFit reports per-point residuals and excluded outliers.',
      cameraMotion:
        'driftPixels covers the estimated contact-to-bounce shift. referenceDriftPixels covers the selected frames. Both use RMS over nine ground landmarks in source pixels. withinMarkError compares the latter to the two marking errors in quadrature.',
      streak:
        'Two ball centres on the contact image. Physical frame interval bounds visible travel, exposure is unknown. Positive advanceSeconds places contact before the nominal frame centre. Ignored marks leave timing unchanged.',
      trajectory:
        'Reconstructed model samples, not observed ball detections or source-frame samples. Length is the 3D polyline arc length.'
    },
    courtDimensionsMeters: {
      basis:
        'Standard court/net dimensions assumed for calibration, not independently measured from the video.',
      singlesWidth: COURT.halfWidth * 2,
      doublesWidth: 10.97,
      length: COURT.length,
      nearBaselineY: 0,
      farBaselineY: COURT.length,
      netY: COURT.net,
      nearServiceLineY: COURT.nearService,
      nearCentreServiceLength: COURT.net - COURT.nearService,
      farServiceLineY: COURT.farService,
      netSupportHeight: COURT.postHeight,
      netCenterHeight: COURT.centerHeight,
      netSupportSpan: setup.netSupports === 'doubles' ? 12.798 : 10.058,
      ballRadius: COURT.ballRadius
    },
    annotations: setup,
    courtMarks: describeLines(setup.lines, camera),
    cameraMovement: moving
      ? {
          method: 'two-frame',
          firstFrame: reference('first'),
          secondFrame: reference('second'),
          secondCourtMarks: describeLines(setup.motion!.lines, second),
          secondCalibration: second ?? null,
          fit: motion
            ? {
                driftPixels: motion.driftPixels,
                referenceDriftPixels: motion.referenceDriftPixels,
                withinMarkError: motion.withinMarkError,
                extrapolated: motion.extrapolated,
                firstFraction: motion.firstFraction,
                secondFraction: motion.secondFraction
              }
            : null,
          interpolation:
            'Normalize each camera to unit depth at the net centre on the ground. Interpolate matrices linearly in source PTS, then reapply lens distortion.'
        }
      : null,
    ballMarks: {
      contact: ball(setup.contact),
      streakEnd: ball(setup.streak),
      firstBounce: ball(setup.bounce),
      flightChecks: setup.flight.map((mark) => ball(mark)),
      contactMatchesSelectedFrame: !!setup.contact && setup.contact.frame === clip.contact
    },
    calibration: camera ?? null,
    calibrationModel: camera?.reduced
      ? {
          name: 'reduced-pinhole',
          assumptions:
            'Square pixels, zero skew, optical centre at image centre; camera above ground on the near side. Cropping may violate the optical-centre assumption.',
          principalNormalized: camera.reduced.principal,
          principalSensitivityPixels: camera.reduced.principalErrorPixels,
          parameterUnits:
            'Camera X/Y/Z in metres, yaw/pitch/roll in radians, log focal length in source pixels.',
          sensitivity:
            'Eight optical-centre offsets at ±10% of the source-image diagonal, plus annotation, timing and physical-model trials. Conditional envelope, not a calibrated confidence interval.'
        }
      : camera
        ? {
            name: 'projective',
            assumptions:
              'Unrestricted 3×4 projective camera fitted to observed court and elevated net endpoints.'
          }
        : null,
    derivedPositions: {
      contactMeters: result?.contact3D ?? contactPosition,
      firstBounceMeters: result?.bounce3D ?? bouncePosition,
      conditionalOn:
        'The contact depth assumption and fitted camera; first-bounce centre is one ball radius above the ground.'
    },
    result: result ?? null,
    trajectory: trajectory
      ? {
          samples: trajectory,
          arcLengthMeters: totalLength,
          horizontalDistanceMeters: result!.distance,
          launchVelocityMetersPerSecond: [
            result!.velocity[0] *
              (result!.launchDirection?.[0] ??
                (result!.bounce3D[0] - result!.contact3D[0]) / result!.distance),
            result!.velocity[0] *
              (result!.launchDirection?.[1] ??
                (result!.bounce3D[1] - result!.contact3D[1]) / result!.distance),
            result!.velocity[1]
          ]
        }
      : null
  };
}
