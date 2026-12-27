import * as THREE from 'three';
import type { ArenaStyle, VenueId } from '../../domain/environment';
import { dressArena, finalsRoof, desertRoof } from './circuitArenas';
import { bowls, halls } from './venueSections';
import { VenueTrim } from './venueTrim';
import { detailBowl } from './bowlDetails';
import { detailHall } from './hallDetails';
import { installDisplays } from './venueDisplays';
import { installPennants } from './venuePennants';
import { installClayGallery } from './clayGallery';
import { installLuminaires, type FixtureUniforms } from './venueLuminaires';
import { addGalleryGlazing } from './standMaterials';
import { partitionSeatInstances, supportSeats } from './seatSectors';

/** Add only profiles belonging to a registered Blender assembly. */
export function detailArchitecture(
  root: THREE.Group, venue: VenueId, performance: boolean, fixtures: FixtureUniforms, style?: ArenaStyle,
) {
  const trim = new VenueTrim();
  const roof = new VenueTrim();
  const bowl = bowls[venue];
  const hall = halls[venue];
  if (bowl && root.getObjectByName('Tier_1_precast_terraces')) {
    if (performance) supportSeats(root, trim, bowl.tiers[0].base);
    else partitionSeatInstances(root);
    detailBowl(trim, bowl, venue, performance, roof);
    if (venue !== 'hard-open-arena') addGalleryGlazing(root, venue, fixtures);
    if (style) dressArena(root, trim, style, performance);
    installDisplays(root, venue, trim, roof, style);
    if (venue === 'clay-sunset-arena') installClayGallery(root, trim, fixtures);
    installPennants(root, venue, roof);
  } else if (hall && root.getObjectByName('Primary_roof_portal_ribs')) {
    if (performance) supportSeats(root, trim);
    detailHall(trim, roof, hall, venue, performance);
  }
  const rig = style === 'indoor-finals' ? finalsRoof : style === 'desert-arena' ? desertRoof : undefined;
  installLuminaires(root, roof, venue, fixtures, rig && (panel => rig(roof, performance, panel)));
  trim.install(root);
  roof.install(root, true);
}
