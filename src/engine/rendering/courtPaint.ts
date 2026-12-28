import { COURT } from '../../domain/court';

/** A 5 cm stripe becomes narrower than a pixel at the far baseline. Integrate
 * the visible fraction of paint instead of dropping the line or widening it
 * to a screen-space minimum. All dimensions refer to the outside of the line. */
export const courtPaint = (singlesOnly = false) => `
  float stripeCoverage(float distanceToAxis, float halfWidth, float pixelsPerMetre) {
    return clamp(.5 + (halfWidth - distanceToAxis) * pixelsPerMetre,
      0., min(1., 2. * halfWidth * pixelsPerMetre));
  }
  float courtMarking(vec2 point) {
    vec2 pixel = max(fwidth(point), vec2(.0005));
    vec2 p = abs(point);
    const float singles = ${COURT.singlesWidth / 2};
    const float outerEdge = ${(singlesOnly ? COURT.singlesWidth : COURT.doublesWidth) / 2};
    const float service = ${COURT.serviceLineFromNet};
    const float baseline = ${COURT.halfLength};
    float side = min(abs(p.x - singles + .025), abs(p.x - outerEdge + .025));
    float base = abs(p.y - baseline + .05);
    float box = abs(p.y - service + .025);
    // Most fragments touch no paint. Only shade the thin bands around each axis.
    if (min(p.x, side) > .025 + .5 * pixel.x && min(base, box) > .05 + .5 * pixel.y) return 0.;
    vec2 scale = 1. / pixel;
    float sidelines = stripeCoverage(side, .025, scale.x) * clamp(.5 + (baseline - p.y) * scale.y, 0., 1.);
    float back = stripeCoverage(base, .05, scale.y) * clamp(.5 + (outerEdge - p.x) * scale.x, 0., 1.);
    float serviceBox = stripeCoverage(box, .025, scale.y) * clamp(.5 + (singles - p.x) * scale.x, 0., 1.);
    float centre = stripeCoverage(p.x, .025, scale.x)
      * max(clamp(.5 + (service - p.y) * scale.y, 0., 1.),
        stripeCoverage(abs(p.y - baseline + .10), .10, scale.y));
    return max(max(sidelines, back), max(serviceBox, centre));
  }
`;

export const COURT_PAINT_GLSL = courtPaint();
