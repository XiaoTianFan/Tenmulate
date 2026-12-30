import * as THREE from 'three';
import { isClayArenaStyle, isGrassArenaStyle, type ArenaStyle, type VenueId } from '../../domain/environment';
import { dressArena, finalsRoof, desertRoof } from './circuitArenas';
import { londonRoof, petalRoof } from './tourArenas';
import { dressClayArena, romanRoof, coastalRoof } from './clayArenas';
import { metalRoof } from './steelCourt';
import { riverRoof } from './riverArena';
import { baselRoof, parisRoof } from './indoorGalleries';
import { islandRoof, canopyRoof } from './tropicalStadiums';
import { oasisRoof } from './oasisArena';
import { buildUpperDeck, hasUpperDeck, lowerDeck, usesLowerDeck, type UpperDeck } from './upperDeck';
import { mapleRoof, parkRoof } from './summerStadiums';
import { diamondRoof } from './diamondStadium';
import { duneRoof } from './duneArena';
import { harbourRoof } from './harbourArena';
import { viennaRoof, rotterdamRoof } from './tourHalls';
import { pacificRoof } from './pacificArena';
import { gardenRoof } from './gardenClub';
import { cableRoof } from './cableCanopy';
import { metropolitanRoof, openBowlRoof } from './metropolitanArena';
import { capitalRoof } from './capitalPark';
import { iberianRoof } from './iberianHall';
import { clubRoof, dressGrassArena, westphaliaRoof } from './grassArenas';
import { hillRoof } from './hillClub';
import { rivieraMasts } from './rivieraClub';
import { antwerpRoof } from './antwerpHall';
import { marseilleRoof, metzRoof } from './frenchHalls';
import { cologneRoof } from './cologneHall';
import { sofiaRoof, malagaRoof } from './internationalHalls';
import { belgradeRoof, nisRoof } from './serbianArenas';
import { trierRoof } from './trierArena';
import { glasgowRoof, birminghamRoof } from './teamHalls';
import { plazaRoof } from './iberianRings';
import { benidormRoof } from './benidormClay';
import { sevilleRig } from './sevilleClay';
import { riverbankRoof } from './riverbankArena';
import { lagoonRoof } from './lagoonArena';
import { bayRoof } from './bayStadium';
import { lotusRoof } from './lotusStadium';
import { archRoof, steppeRoof } from './indoorStages';
import { nordicRoof, bluffRoof } from './clubHalls';
import { pavilionRoof, valleyRoof } from './exhibitionArenas';
import { pacificBowlRoof } from './pacificBowl';
import { bavarianRoof, adriaticRoof } from './summerClay';
import { exhibitionBlackRoof } from './teamArena';
import { lakeRoof, milanRoof, nevaRoof } from './indoorCourts';
import { classicRim, classicFlags } from './classicClay';
import { melbourneRoof } from './melbournePark';
import { houstonRig } from './houstonClub';
import { bowls, halls } from './venueSections';
import { VenueTrim } from './venueTrim';
import { detailBowl } from './bowlDetails';
import { detailHall } from './hallDetails';
import { installDisplays } from './venueDisplays';
import { installPennants } from './venuePennants';
import { installClayGallery } from './clayGallery';
import { installLuminaires, type FixtureUniforms } from './venueLuminaires';
import { addGalleryGlazing } from './standMaterials';
import { jamorLights, vilasLights } from './openClayClubs';
import { queensRoof } from './queensGrandstand';
import { campusLights, parkLights } from './openGrandstands';
import { adelaideRoof, sydneyRoof } from './australianCourts';
import { partitionSeatInstances, supportSeats } from './seatSectors';

const circuitRig = {
  'indoor-finals': finalsRoof, 'desert-arena': desertRoof, 'river-arena': riverRoof,
  'london-indoor': londonRoof, 'petal-stadium': petalRoof,
  'basel-indoor': baselRoof, 'paris-indoor': parisRoof,
  'island-arena': islandRoof, 'canopy-arena': canopyRoof, 'oasis-arena': oasisRoof,
  'maple-arena': mapleRoof, 'park-arena': parkRoof, 'diamond-stadium': diamondRoof, 'dune-arena': duneRoof,
  'roman-clay': romanRoof, 'coastal-clay': coastalRoof, 'metal-clay': metalRoof,
  'harbour-arena': harbourRoof, 'vienna-indoor': viennaRoof, 'rotterdam-indoor': rotterdamRoof,
  'pacific-arena': pacificRoof, 'garden-clay': gardenRoof, 'canopy-clay': cableRoof,
  'metropolitan-hard': metropolitanRoof, 'metropolitan-open': openBowlRoof,
  'capital-hard': capitalRoof, 'iberian-indoor': iberianRoof, 'blue-clay': metalRoof,
  'westphalia-grass': westphaliaRoof, 'club-grass': clubRoof,
  'riverbank-arena': riverbankRoof, 'lagoon-arena': lagoonRoof,
  'bay-stadium': bayRoof, 'bay-blue': bayRoof, 'lotus-stadium': lotusRoof,
  'steppe-indoor': steppeRoof, 'arch-indoor': archRoof, 'hill-grass': hillRoof,
  'nordic-charcoal': nordicRoof, 'nordic-indoor': nordicRoof, 'bluff-indoor': bluffRoof,
  'pavilion-indoor': pavilionRoof, 'valley-indoor': valleyRoof, 'pacific-bowl': pacificBowlRoof,
  'bavarian-clay': bavarianRoof, 'adriatic-clay': adriaticRoof,
  'exhibition-black': exhibitionBlackRoof, 'neva-indoor': nevaRoof, 'milan-indoor': milanRoof,
  'lake-indoor': lakeRoof, 'lake-clay': lakeRoof,
  'classic-clay': classicRim, 'melbourne-green': melbourneRoof, 'houston-hard': houstonRig,
  'buenos-aires-clay': vilasLights.rig, 'estoril-clay': jamorLights.rig,
  'queens-grandstand': queensRoof,
  'los-angeles-hard': campusLights.rig, 'eastbourne-grass': parkLights.rig,
  'sydney-open': sydneyRoof, 'adelaide-hard': adelaideRoof,
  'hill-clay': hillRoof, 'riviera-clay': rivieraMasts, 'antwerp-indoor': antwerpRoof,
  'marseille-indoor': marseilleRoof, 'metz-indoor': metzRoof, 'cologne-indoor': cologneRoof,
  'sofia-indoor': sofiaRoof, 'malaga-indoor': malagaRoof,
  'belgrade-indoor': belgradeRoof, 'nis-indoor': nisRoof, 'trier-indoor': trierRoof,
  'glasgow-indoor': glasgowRoof, 'birmingham-indoor': birminghamRoof,
  'madrid-ring': plazaRoof('madrid-ring'), 'valencia-ring': plazaRoof('valencia-ring'), 'benidorm-clay': benidormRoof,
  'seville-04': sevilleRig('seville-04'), 'seville-11': sevilleRig('seville-11'),
} satisfies Record<ArenaStyle, typeof finalsRoof>;

/** Add only profiles belonging to a registered Blender assembly. */
export function detailArchitecture(
  root: THREE.Group, venue: VenueId, performance: boolean, fixtures: FixtureUniforms, style?: ArenaStyle,
) {
  let upperDeck: UpperDeck | undefined;
  const trim = new VenueTrim();
  const roof = new VenueTrim();
  const bowl = bowls[venue];
  const hall = halls[venue];
  if (bowl && root.getObjectByName('Tier_1_precast_terraces')) {
    // Trim the seat matrices before building the performance supports or
    // partitioning the detailed seats into frustum-cullable sectors.
    const section = isClayArenaStyle(style) ? dressClayArena(root, trim, style, performance)
      : isGrassArenaStyle(style) ? dressGrassArena(root, trim, style, performance)
      : usesLowerDeck(style) ? lowerDeck(root) : bowl;
    if (hasUpperDeck(style)) upperDeck = buildUpperDeck(root, style, performance);
    if (performance) supportSeats(root, trim, bowl.tiers[0].base);
    else partitionSeatInstances(root);
    detailBowl(trim, section, venue, performance, roof,
      style === 'canopy-clay' || style === 'metal-clay' || style === 'blue-clay');
    if (venue !== 'hard-open-arena' && section.tiers.length > 1) addGalleryGlazing(root, venue, fixtures);
    if (style && !isClayArenaStyle(style) && !isGrassArenaStyle(style)) dressArena(root, trim, style, performance, fixtures);
    installDisplays(root, venue, trim, roof, style);
    if (!style && venue === 'clay-sunset-arena') {
      installClayGallery(root, trim, fixtures);
      installPennants(root, venue, roof);
    }
    if (style === 'classic-clay') installPennants(root, venue, roof, classicFlags);
  } else if (hall && root.getObjectByName('Primary_roof_portal_ribs')) {
    if (performance) supportSeats(root, trim);
    detailHall(trim, roof, hall, venue, performance);
  }
  const rig = style && circuitRig[style];
  installLuminaires(root, roof, venue, fixtures, rig && (panel => rig(roof, performance, panel)));
  trim.install(root);
  const canopy = roof.install(root, true);
  if (canopy && (style === 'adelaide-hard' || style === 'harbour-arena' || style === 'riverbank-arena'
    || style === 'seville-04' || style === 'seville-11') && canopy.material instanceof THREE.MeshStandardMaterial) {
    // Fabric admits diffuse skylight over these courts. Brighten
    // neutral panels without a transmissive surface or a second pass.
    canopy.material.color.setScalar(2.45);
  }
  if (canopy && (style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor'
    || style === 'nis-indoor' || style === 'trier-indoor' || style === 'glasgow-indoor'
    || style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor'
    || style === 'lake-indoor' || style === 'lake-clay' || style === 'neva-indoor' || style === 'antwerp-indoor')
    && canopy.material instanceof THREE.MeshStandardMaterial) {
    // The shallow club ceilings receive more bounced light than deep
    // arena rafters. Lift the lining without bleaching the playing slab.
    canopy.material.color.setScalar(style === 'bluff-indoor' ? 1.75 : 1.55);
  }
  if (canopy && style === 'metropolitan-hard' && canopy.material instanceof THREE.MeshStandardMaterial) {
    // Soft spill from the banks lifts the pale roof at night. Weight by
    // vertex colour so braces stay dark, including from above the bowl.
    const material = canopy.material;
    canopy.onBeforeRender = () => material.color.setScalar(1 + 1.35 * fixtures.fixtureLevel.value);
  }
  // Opaque overhangs interrupt direct daylight as the sun crosses the
  // court. Keep the silhouettes in the existing static shadow cache.
  if (canopy && (style === 'metal-clay' || style === 'blue-clay' || style === 'river-arena' || style === 'island-arena'
    || style === 'canopy-arena' || style === 'oasis-arena' || style === 'diamond-stadium'
    || style === 'maple-arena' || style === 'park-arena' || style === 'dune-arena'
    || style === 'lagoon-arena' || style === 'bay-stadium' || style === 'bay-blue' || style === 'lotus-stadium'
    || style === 'pacific-bowl' || style === 'adriatic-clay' || style === 'bavarian-clay'
    || style === 'classic-clay' || style === 'melbourne-green' || style === 'houston-hard'
    || style === 'hill-clay' || style === 'riviera-clay' || style === 'buenos-aires-clay' || style === 'estoril-clay'
    || style === 'los-angeles-hard' || style === 'sydney-open' || style === 'queens-grandstand'
    || style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay'
    || style === 'metropolitan-hard' || style === 'metropolitan-open' || style === 'capital-hard' || isGrassArenaStyle(style)
    || style === 'pacific-arena' || style === 'garden-clay' || style === 'canopy-clay')) canopy.castShadow = true;
  return upperDeck;
}
