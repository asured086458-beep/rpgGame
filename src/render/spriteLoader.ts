import { AtlasEntry, spriteFromAtlas, spriteFromImage, SpriteMap } from './sprites';

export interface SpriteConfig {
  slots?: Record<string, { file?: string; custom?: boolean }>;
  /** Images of single slots, e.g. replaced skins; they win over the shared images. */
  assets?: Record<string, string>;
  /** Shared images in loading order; the first one holds everything the title screen shows. */
  atlases?: Array<{ url: string; sprites: Record<string, AtlasEntry> }>;
}

/** The game opens after this time even if the first image never arrives. */
const MAX_WAIT_MS = 3000;

export interface SpriteLoader {
  /** Becomes true as soon as the title screen can be shown. */
  isReady: () => boolean;
  /** Whether a slot is drawn from an image rather than from vector shapes. */
  hasImage: (slot: string) => boolean;
}

function hasOwnImage(config: SpriteConfig, slot: string): boolean {
  const meta = config.slots && config.slots[slot];
  const url = config.assets && config.assets[slot];
  if (!url || (meta && meta.custom === false)) return false;
  return (
    /\.(png|webp|jpg|jpeg)(\?.*)?$/i.test(url) ||
    /\.(png|webp|jpg|jpeg)$/i.test((meta && meta.file) || '') ||
    /^data:image\/(png|webp|jpeg)/i.test(url)
  );
}

/**
 * Fills the sprite map while the game already runs; slots without an image yet are drawn as
 * vector shapes. Images load one after another, so decoding never piles up in a single frame.
 */
export function loadSprites(
  config: SpriteConfig,
  slots: string[],
  sprites: SpriteMap,
  onFinished: () => void,
): SpriteLoader {
  const atlases = config.atlases || [];
  const own = slots.filter((slot) => hasOwnImage(config, slot));
  const packed = new Set<string>();
  atlases.forEach((a) => Object.keys(a.sprites).forEach((slot) => packed.add(slot)));
  for (const slot of slots) sprites[slot] = null;

  const jobs: Array<{ url: string; apply: (img: HTMLImageElement) => void }> = atlases.map((atlas) => ({
    url: atlas.url,
    apply: (img) => {
      for (const slot of Object.keys(atlas.sprites)) {
        if (own.indexOf(slot) < 0) sprites[slot] = spriteFromAtlas(img, atlas.sprites[slot]);
      }
    },
  }));
  for (const slot of own) {
    jobs.push({
      url: config.assets![slot],
      apply: (img) => {
        sprites[slot] = spriteFromImage(slot, img);
      },
    });
  }

  const startedAt = Date.now();
  let firstDone = jobs.length === 0;
  let next = 0;
  function loadNext(): void {
    if (next >= jobs.length) {
      onFinished();
      return;
    }
    const job = jobs[next++];
    let settled = false;
    const settle = (img: HTMLImageElement | null) => {
      if (img) job.apply(img);
      firstDone = true;
      // An image that arrives after the time-out is still used, but starts no second chain
      if (settled) return;
      settled = true;
      loadNext();
    };
    const img = new Image();
    img.onload = () => settle(img);
    img.onerror = () => settle(null);
    img.src = job.url;
    setTimeout(() => settle(null), MAX_WAIT_MS);
  }
  // Never reports back before the caller has received the loader
  if (jobs.length > 0) loadNext();
  else setTimeout(onFinished, 0);

  return {
    isReady: () => firstDone || Date.now() - startedAt >= MAX_WAIT_MS,
    hasImage: (slot) => packed.has(slot) || own.indexOf(slot) >= 0,
  };
}
