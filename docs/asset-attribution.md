# Asset attribution

This inventory identifies shipped sources. It does not grant a license over
Tenmulate source code or replace original third-party notices. No repository-wide
open-source license has been selected.

## Video file reader

Local video analysis and match replay export use [Mediabunny](https://mediabunny.dev/)
1.62.1 by Vanilagy, licensed under MPL-2.0. Its corresponding source is available
in the [versioned npm package](https://www.npmjs.com/package/mediabunny/v/1.62.1)
and [upstream repository](https://github.com/Vanilagy/mediabunny).
[The Vite plugin](../server/replayMp4.ts) shortens the chunk interval only
for multitrack MP4 exports with reserved metadata space. The app ships the
[license and notice](../public/licenses/mediabunny.txt) and the complete
modified muxer source at `/licenses/mediabunny-replay-source.txt`.
User-selected videos are private local inputs and are not distributed with it.

When a browser lacks native AAC encoding, MP4 exports with generated
effects can load the [Mediabunny AAC encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.66.8)
1.66.8 by Vanilagy (MPL-2.0). Its WASM module includes an unmodified
[FFmpeg build](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b)
under LGPL-2.1-or-later. See the [source links, build instructions and
license](../public/licenses/replay-aac.txt).

Source verification uses [@noble/hashes](https://github.com/paulmillr/noble-hashes)
2.5.1, MIT, © Paul Miller ([license](../public/licenses/noble-hashes.txt)).
Hashing reads local video chunks without uploading them.

The [replay demo](../src/match-replay/paris.json) uses estimated
trajectories fitted to the [2023 Paris Masters practice recording](https://www.youtube.com/watch?v=C4Gl-T2dtss).
It contains anonymous A/B positions and estimated ball paths. The bundled
practice models perform stock strokes at the supplied contact times. Recording
metadata supports local file verification. The source video and its audio
are excluded from the app.

## Browser motion analysis

Opt-in comparison analysis uses [JSFeat 0.0.8](https://github.com/inspirit/jsfeat)
by Eugene Zatepyakin (MIT; [notice](../public/licenses/jsfeat.txt)) for pyramidal
Lucas–Kanade proposals, together with the app's normalized-template tracker.
[TensorFlow.js 4.22.0](https://github.com/tensorflow/tfjs/tree/tfjs-v4.22.0)
core, converter and single-threaded WASM backend run
[Google MoveNet SinglePose Lightning v4](https://www.kaggle.com/models/google/movenet/tfJs/singlepose-lightning/4).
The runtime and model are Apache-2.0; the [license](../public/licenses/tensorflow-movenet.txt)
is included. The [upstream model documentation](https://github.com/tensorflow/tfhub.dev/blob/master/assets/docs/google/models/movenet/singlepose/lightning/4.md)
specifies its license, 192×192 RGB input and 17-keypoint output.

Unmodified model.json and the two float16 weight shards are served from this site.
Their lengths, SHA-256 hashes and source archive hash are recorded in the
[delivery manifest](../public/assets/analysis/movenet-lightning-v4/manifest.json).
WASM delivery files are emitted from the exact npm-locked backend package at build
time. Analysis assets are downloaded only when used and are not precached on app
startup. Local frames and measurements are never uploaded. No example footage or
research fixtures are shipped.

## Opponent

The practice opponent uses the continuous body, eye geometry and skeleton
from Quaternius's CC0
[Universal Base Characters Kit](https://quaternius.com/packs/universalbasecharacters.html).
The rig also retains the alignment of the CC0
[Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html)
mannequin. Tenmulate reshapes the body and face, weights the neck independently
of the shoulders, and adds a fitted shirt, shorts, cap, wristbands, socks and
shoes. The practice partner has a generic face and unbranded kit. Tennis
animations use authored joint motion informed by visual references. Source
footage has separate rights and is excluded from the model.

- [Model provenance and source checksums](../public/assets/opponents/tennis-athlete-v1.manifest.json)
- [Mannequin notice](../public/assets/opponents/LICENSE.quaternius-mannequin.txt)
- [Base-character notice](../public/assets/opponents/LICENSE.quaternius-neutral-male.txt)
- [Character source record](../scripts/characters/source.json)
- [Active model](../src/content/opponent-asset.json) and
  [motion manifest](../src/content/opponent-motion.json)
- [Published motion provenance](../public/assets/opponents/tennis-local-v1.manifest.json)

## Audio

The current recorded-contact bank contains twelve independent forehand, serve and
slice excerpts from Jamesdrake89's CC0 tennis recordings. Crowd sources are
qubodup's **Well Done** and jayfrosting's **Murmur 1.wav**, also CC0. Bounces and
environmental layers use authored synthesis. Contact excerpts use publicly served
HQ MP3 previews; they are not lossless original recordings.

The [shipped notice](../public/assets/audio/NOTICE.txt) and
[audio provenance](../public/assets/audio/provenance.json) retain source/license
URLs, authors, hashes and transformations. The former kletton97 contact source is
historical provenance, not the current twelve-take contact bank. Volley/drop-shot
and overhead mappings reuse related recorded families; they are not separately
recorded or calibrated examples of every shot type.

## Tour library

The optional [public study collection](https://tenmulate-study-data.vercel.app/)
credits Jeff Sackmann, Tennis Abstract, Match Charting Project contributors and
each chart author. The site groups and decodes shot sequences and associates
source times and event records for noncommercial research. The adapted data uses
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
Each chart download and the collection's source index identify the relevant
datasets and modifications. Sources include the tournament point files,
point-by-point archives, Hong et al. (ECCV 2022) event annotations,
OpenSportsLab excerpts, CourtVision numeric observations and separate manual
markings by Gerald Lim (CC0) and Robert Seidl (CC BY 4.0). Retain the input
notices with redistributed data. Broadcast links point to their publishers.
No match footage, audio or broadcast graphics are bundled. The illustrated
flight and court-end camera are generated locally.

## Venues and audience

The touring styles are original procedural variations on the base
geometry. Their distinct stands, canopies, foreground vegetation, galleries,
lights and backdrops are built at runtime. Proportions are approximate.
The designs use no licensed tournament artwork, sponsor graphics or venue scans.
Architectural references include the [Toronto stands](https://canada.constructconnect.com/dcn/news/others/2004/08/natural-setting-a-point-for-rexall-centre-dcn029514w),
[Montréal stadium](https://provencherroy.ca/en/projects/stade-iga),
[Beijing roof](https://cadg.com.cn/en/works/653/) and
[Doha grounds](https://visitqatar.com/intl-en/things-to-do/adventure-sports/sports-venues/khalifa-international-tennis-and-squash-complex).

Additional references include [Sydney’s roof and stands](https://www.arup.com/en-us/projects/ken-rosewall-arena-sydney/),
[Vienna’s Hall D](https://www.stadthalle.com/en-gb/rental/hall-d),
[Rotterdam’s arena seating](https://portal.ahoy.nl/files/files/rotterdam_ahoy_venueguide-arena-en.pdf#page=9),
[the former Acapulco stadium](https://www.indoinnovations.com/images/Partner-Brands/Euro-Seating/Stadium_2018.pdf#page=13),
[Barcelona’s club grounds](https://www.rctb1899.es/sites/default/files/noticia/adjunt/carta-socios-venta-entradas-godo-2026_esp-1.pdf#page=3)
and [Hamburg’s cable canopy](https://www.wernersobek.com/projects/rothenbaum-stadium/).

The roof and ventilation in Brisbane draw on [Populous](https://populous.com/projects/queensland-tennis-centre)
and [WSP](https://www.wsp.com/en-au/projects/queensland-tennis-centre).
The Olympic settings refer to [Beijing’s petal tiers](https://www.bvn.com.au/project/beijing-2008-olympic-and-paralympic-games-tennis-centre/),
[the Rio complex](https://www.lacapitalmdp.com/difunden-imagenes-del-parque-olimpico-de-rio-de-janeiro/),
[Ariake’s roof](https://www.miyaji-eng.co.jp/technology/newsletter/media/08/no08-p071-078.pdf)
and [the renovated seating](https://www.kotobuki-seating.co.jp/en/projects/list/detail.html?pdid1=01079).
Other references include [Stuttgart’s temporary stands](https://www.nussli.com/en/projects/boss-open-stuttgart),
[Astana’s hall](https://www.sports.ru/tennis/blogs/3091643.html)
and [the Paris move to La Défense](https://www.prod.rolexparismasters.com/en/news/article/new-area-paris-la-defense-arena-cedric-pioline-alexander-zverev-feeling).
Additional references informed the arena shapes and seating arrangements
of the [Stockholm hall](https://scanlight.se/projekt/kungliga-tennishallen/),
[Bangkok](https://application.impact.co.th/en/pictures-impact-arena),
[San Jose](https://commons.wikimedia.org/wiki/File:HP_Pavilion_06.jpg),
[Memphis](https://lwasser4.wixsite.com/racquetclub),
[Acapulco from 2022](https://www.elfinanciero.com.mx/viajes/2022/04/18/inauguran-la-nueva-arena-gnp-seguros/),
[Munich before 2025](https://sz-erleben.sueddeutsche.de/pages/bmw-open-tennis-munchen)
and [Umag](https://www.croatiaopen.hr/hr-hr/tournament/goran-ivanisevic-court).

The black exhibition court combines features of a travelling indoor series,
including the [Chicago conversion](https://lavercup.com/news/2018/09/17/united-center-transforms-for-laver-cup).
The smaller halls draw on the [St Petersburg arena](https://www.tohology.com/en/travel-stories/events/tennis-tournament-st-petersburg-open-2015/),
[Milan’s staging](https://www.stipa.it/en/fit-next-gen-atp-finals)
and [Geneva’s temporary seating](https://www.nussli.com/en/projects/davis-cup-semifinals).
The two Lakeside surfaces share an approximate exhibition hall structure.

The historical outdoor settings draw on the [open Paris stands](https://commons.wikimedia.org/wiki/File:Court_Philippe_Chatrier_-_1er_tour_de_Roland_Garros_2010_-_tennis_french_open.jpg),
[green court in Melbourne](https://commons.wikimedia.org/wiki/File:Australian_Open_2007_Night_Session.JPG)
and [Houston’s outdoor hard court](https://www.tennisserver.com/lines/lines_03_11_02.html).
Capacity, fixtures and stands are approximate. Small lights on the Paris
parapets support optional night previews of an originally daytime setting.
Each scene uses custom meshes. References are linked for context only.

The Seville conversions put covered clay courts at one end of an open
athletics stadium. The 2004 canopy follows [the engineer’s project area](https://www.lanik.com/es/cubierta-estadio-olimpico-sevilla-copa-davis)
and [the reported height](https://elpais.com/diario/2004/11/11/andalucia/1100128957_850215.html).
The 2011 model draws on [the federation’s description of both canopies](https://www.rfet.es/es/noticia/la-cubierta-del-estadio-de-la-cartuja-cubre-ya-la-futura-pista-de-la-final-de-la-copa-davis)
and [the change from four towers to two with side supports](https://www.europapress.es/andalucia/sevilla-00357/noticia-nuevas-instalaciones-estadio-cartuja-davis-eliminan-vigas-mejorar-visibilidad-20111031152805.html).
Both settings keep the playing surface dry. The surrounding oval, practice
areas and seating densities are approximate.

Club and hall references include [Antwerp’s indoor arena](https://www.lotto-arena.be/en/about-us/about-lotto-arena-antwerpen),
[the Stuttgart club before its grass conversion](https://www.tcweissenhof.de/Geschichte)
and [the setting in Nice](https://nice-weekend.com/tennis-open-de-nice-cote-dazur/).
The two Hill Club surfaces share grounds, media cabin construction and light towers.

Indoor references include [the Marseille hall plan](https://palais-des-sports.marseille.fr/sites/default/files/2025-02/dimensions_psm.pdf)
and [the screen installer’s gallery](https://tav.fr/10-ans-que-nous-partageons-lexperience-open-13-a-marseille/).
The Metz model draws on the [arena’s tennis layout](https://www.arenes-de-metz.com/pro/la-destination/organisateurs/manifestations-sportives/)
and [photos of the 2022 stands](https://www.tennis.de/content/dam/tennis/lv/stb/verband/presse---medien/TI_01_2023_1010.pdf.coredownload.pdf#page=49).
Its ochre surround is an estimate based on earlier event photographs.
Cologne uses a temporary rig with [80 lamps](https://glp.de/en/news/news-stories/highlander-wash-for-atp-doppelpack-in-cologne-s-lanxess-arena).
Sofia’s [long steel spans](https://www.horizontivanov.com/en/projects/new-sports-hall-in-sofia/?pid=96)
and [seating](https://eheim-moebel.de/wp-content/uploads/2020/10/eheim-spots-arena-2020-04-14-lr.pdf#page=59)
informed its two-tier model. Málaga combines a [reinforced space frame](https://www.malagadeporteyeventos.com/wp-content/uploads/2009/02/cuelgue-peso-estructura.pdf)
with [the green gallery treatment seen in 2023](https://cramborental.com/en/news/sports/davis-cup/).
These layouts approximate each hall around the same regulation court.

The two open Spanish rings use concentric galleries and radial seating.
Madrid’s [larger ring](https://www.las-ventas.com/informacion-general.html)
has a double arcade. Valencia’s [lighter iron columns](https://arquitectosdevalencia.es/arquitectura/plaza-de-toros/)
overlook a [temporary clay court](https://www.rfet.es/es/noticia/espectacular-transformacion-de-la-plaza-de-toros-de-valencia-para-acoger-la-copa-davis).
The shared lower tennis bowl determines the transition to each upper ring.
Benidorm uses scaffold stands with a [25 m commentary platform](https://www.rtve.es/deportes/20090306/cien-escalones-para-comentar-la-davis/244846.shtml).
Seat counts, stair widths, skyline and temporary structures are approximate.

Belgrade’s [two-way roof](https://dnec.com/wp-content/uploads/2013/10/DNEC-Company-Profile-pojedinacne-strane.pdf#page=37)
uses seven curved spans. Niš has a [circular concrete and cable roof](https://arhitektonskivodic.istorijanisa.rs/en/the-cair-sports-hall/)
widened to clear the tennis stands. Glasgow combines a [converted athletics hall](https://www.srm.com/projects/emirates-arena/)
with [blue and yellow seating](https://www.clarin.com/deportes/tenis/estadio-jugaran-Argentina-Gran-Bretana_0_BksfQaE3.html).
Birmingham, Alabama uses the [earlier tennis layout](https://commons.wikimedia.org/wiki/File:Birmingham%E2%80%93Jefferson_Convention_Complex,_Legacy_Arena_tennis.jpg)
with a hanging four-sided display. Surface colors and lighting are estimates.

Arena Trier uses the [2023 Germany–Switzerland indoor hard court](https://www.itftennis.com/media/9235/2023-davis-cup-qualifiers-preview-notes.pdf#page=18)
and the operator’s [hall plan](https://swtarena-trier.de/wp-content/uploads/MVG_Broschuere_Arena-1.pdf#page=5).
The red control booth, folded partitions, dark curtains and green and
charcoal surface are visual estimates from the match. The single tier
uses the shared hard-court seat map, so its capacity differs from the
[4,000 spectators at the tie](https://www.presseportal.de/pm/16996/5433003).

The Buenos Aires layout draws on the [club’s concrete stadium](https://www.baltc.net/el-estadio-mas-grande-de-latinoamerica/)
and [central court](https://www.baltc.net/court-central-guillermo-vilas/).
Estoril evokes the [earlier Jamor site](https://imovel.patrimoniocultural.gov.pt/detalhes.php?code=6393798)
with green boxes and white railings. Los Angeles pairs a high sideline
stand with the adjacent [campus courts](https://uclabruins.com/news/2013/04/17/facilities-los-angeles-tennis-center).
Eastbourne uses the low [Devonshire Park setting](https://www.geograph.org.uk/photo/5011157)
and free-standing galleries. The press rooms, surrounding streets, landscaping,
signs, light masts and pavilion details are illustrative.

Queens Grandstand follows the [asymmetric seating and two-thirds canopy](https://www.usopen.org/amp/en_US/news/articles/2016-08-29/grandstand_makes_its_debut.html)
and the architects’ [sixteen-sided facade](https://www.archdaily.com/802628/grandstand-stadium-rosetti).
The [larger west stand](https://www.shadedseats.com/shaded-seats-us-open-grandstand/)
and short ends share a curved shade. The empty blue seats, navy boards,
blue surface and green surround refer to the [2020 New York match](https://www.youtube.com/watch?v=GM1jCxrzdyo).
The model adapts the shared lower bowl. Panel divisions, lighting towers,
press area, landscaping and seat counts are approximate.

The older [open Sydney stadium](https://www.bvn.com.au/project/sydney-2000-olympic-and-paralympic-games-tennis-centre/)
uses [24 radial bays](https://www.arup.com/globalassets/downloads/arup-journal/the-arup-journal-2001-issue-2.pdf#page=32)
with a partial cantilever roof. Adelaide’s [Memorial Drive canopy](https://www.makmax.com.au/project/memorial-drive-tennis-centre-canopy/)
has four corner supports and an open perimeter. Both roofs are scaled to
the existing hard-court bowl. The canopy uses diffuse covered-court lighting.

The models use original geometry and neutral signs. No reference images ship with them.

Practice Hall 1 adapts the project's original comparison-render scene.
`src/engine/rendering/parisHall.ts` builds the curtain folds, overhead structure,
fixtures and court equipment procedurally. It uses the shared regulation court,
net and lighting. No recording, image of an athlete or tournament artwork is
part of the venue.

Practice Hall 2 is original procedural geometry in `airHall.ts`,
`airHallFabric.ts` and `airHallFixtures.ts`. Two user-supplied indoor court
views informed the proportions, lighting and fixtures. The hall dimensions
are estimates. The playable court uses the shared regulation model.
No images, video, player likenesses or audio from those recordings are bundled.

The six base venues use original parameterized Blender geometry. Reference photography is not
distributed as runtime imagery. Poly Haven's brushed-concrete material is CC0;
source links, license and hashes are retained in the source records.

- [Hard-court sources](../assets/venues/hard-open-arena/sources.json)
- [Clay-court sources](../assets/venues/clay-sunset-arena/sources.json)
- [Grass-court sources](../assets/venues/grass-center-court/sources.json)
- [Audience source record](../assets/audience/README.md): generated seated artwork
  converted to delivery atlases.

Indoor venues use authored scenes and generated material maps. Active venue
manifests and delivery assets retain their source metadata. The two indoor
reflection maps in `public/assets/venues/room-*.bin` were generated from
Three.js r185 RoomEnvironment and PMREMGenerator using
`scripts/bake-replay-light.mjs` ([Three.js license](../public/licenses/three.txt)).
They contain only neutral procedural lighting.

The court galleries, footwork sequence and replays in `docs/images/` show
the app's own renderer and practice opponent. The extra railings, glass, flags,
court equipment, surface detail and display artwork are generated in code.
The documentation images and videos are separate from the offline app cache.

## Dependencies and reuse

Serve-speed endpoint reconstruction adapts the deterministic RK4 flight and shooting
solver from [Tennis Match Edit](https://github.com/XiaoTianFan/tennis-point-edit-review),
`skills/tennis-point-edit-review/scripts/launch_speed.py`, at revision
`2b63d12ad7dfb85c30d4c2e3d38e5c9d873a6b78` (MIT, © 2026 Tennis Match Edit contributors).
Its serve-speed model/audit guides informed the separation of ground and airborne
geometry, endpoint evidence and sensitivity reporting. No agent-recognition workflow
or source footage is included. The [MIT notice](../public/licenses/tennis-point-edit-review.txt)
ships with the app. Court calibration, annotation UI and browser worker adaptation
are implemented here.

React, Three.js, Lucide and build tools retain their package licenses. Exact
versions are locked in `package-lock.json`; consult each package's LICENSE for
redistribution terms. Keep notices and provenance with redistributed assets.
Broader licensing and distribution questions remain listed in
[open work](open-questions.md).
