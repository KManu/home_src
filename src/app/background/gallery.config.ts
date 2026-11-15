/**
 * Curated backdrop gallery.
 *
 * One image is drawn per visit (see `pickBackdrop()`); the site never rotates
 * them mid-session. The set is weighted towards dark frames with strong
 * internal contrast so the glass panes, the navy identity and the AA text
 * tokens all keep working over whichever frame is drawn. Brighter frames are
 * dimmed at bake time (see DESIGN.md, "Photo backdrop") instead of relying on
 * a heavier scrim.
 *
 * Every entry ships two crops of the same frame:
 *
 * - `wide` 16:9, up to 2560px, used on landscape viewports
 * - `tall` 9:16, up to 1080px, used on portrait viewports
 *
 * Both were cropped around the focal point below before being written to
 * src/assets/space/gallery, so the photograph is always shown at its own
 * aspect ratio (object-fit: cover, never stretched) with a deliberate crop
 * instead of a random one. `position` nudges the cover crop again at runtime
 * for unusual viewport ratios.
 *
 * Images: NASA/ESA/CSA James Webb Space Telescope, with Chandra data where
 * credited. Public NASA media; check the NASA image use policy before
 * re-publishing elsewhere.
 */
export interface BackdropImage {
  /** Flickr photo id, also the asset filename prefix. */
  readonly id: string;
  readonly title: string;
  readonly credit: string;
  /** CSS object-position for the runtime cover crop. */
  readonly position: string;
  readonly wide: string;
  readonly tall: string;
}

export const BACKDROPS: readonly BackdropImage[] = [
  {
    id: '55455270035',
    title: 'Lion Nebula',
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 48%',
    wide: 'assets/space/gallery/55455270035-wide.webp',
    tall: 'assets/space/gallery/55455270035-tall.webp',
  },
  {
    id: '55369225127',
    title: 'Stars Sparking to Life in FS Tau',
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 50%',
    wide: 'assets/space/gallery/55369225127-wide.webp',
    tall: 'assets/space/gallery/55369225127-tall.webp',
  },
  {
    id: '55367820927',
    title: 'Cassiopeia A',
    credit: 'NASA/CXC/SAO; NASA, ESA, CSA, STScI',
    position: '50% 50%',
    wide: 'assets/space/gallery/55367820927-wide.webp',
    tall: 'assets/space/gallery/55367820927-tall.webp',
  },
  {
    id: '55339277414',
    title: "Relic of the Milky Way's Formation",
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 45%',
    wide: 'assets/space/gallery/55339277414-wide.webp',
    tall: 'assets/space/gallery/55339277414-tall.webp',
  },
  {
    id: '55530498785',
    title: 'Dynamic Panorama of Star Formation',
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 45%',
    wide: 'assets/space/gallery/55530498785-wide.webp',
    tall: 'assets/space/gallery/55530498785-tall.webp',
  },
  {
    id: '55621207716',
    title: "Cat's Head Nebula (Webb NIRCam)",
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 42%',
    wide: 'assets/space/gallery/55621207716-wide.webp',
    tall: 'assets/space/gallery/55621207716-tall.webp',
  },
  {
    id: '55572978759',
    title: 'Stellar Jets in NGC 7129',
    credit: 'NASA, ESA, CSA, STScI',
    position: '45% 52%',
    wide: 'assets/space/gallery/55572978759-wide.webp',
    tall: 'assets/space/gallery/55572978759-tall.webp',
  },
  {
    id: '55457472091',
    title: 'A Treasure Chest of Stars',
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 50%',
    wide: 'assets/space/gallery/55457472091-wide.webp',
    tall: 'assets/space/gallery/55457472091-tall.webp',
  },
  {
    id: '55621637875',
    title: "Cat's Head Nebula (Webb MIRI)",
    credit: 'NASA, ESA, CSA, STScI',
    position: '50% 45%',
    wide: 'assets/space/gallery/55621637875-wide.webp',
    tall: 'assets/space/gallery/55621637875-tall.webp',
  },
  {
    id: '55621721334',
    title: 'Cosmic Ghost in the Carina Nebula',
    credit: 'NASA/CXC/SAO; NASA, ESA, CSA, STScI',
    position: '45% 50%',
    wide: 'assets/space/gallery/55621721334-wide.webp',
    tall: 'assets/space/gallery/55621721334-tall.webp',
  },
];

/** Pick the backdrop for this visit. Swap for a stored choice if needed. */
export function pickBackdrop(): BackdropImage {
  return BACKDROPS[Math.floor(Math.random() * BACKDROPS.length)];
}
