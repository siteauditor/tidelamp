// The rendered actor sprites: reads game/assets/sprites/manifest.js, loads each listed picture (and its attack,
// hit and normal poses) as a texture with premultiplied alpha, and counts a version up whenever one arrives,
// so actors already on the stage swap from their low-poly body to the rendered one as files land.
import { TextureLoader, SRGBColorSpace, NoColorSpace, LinearMipmapLinearFilter, LinearFilter } from 'three';

const DEFAULTS = { waterline: 0.82, head: [0.5, 0.06], lantern: [0.8, 0.3], hover: 0 };

/** Build the library; `renderer` is used for the best anisotropy. */
export function createSpriteLibrary(renderer) {
  const loader = new TextureLoader();
  const entries = new Map();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let version = 0;
  let disposed = false;

  const prepare = (texture, colour) => {
    texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    texture.premultiplyAlpha = colour;
    texture.anisotropy = anisotropy;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };

  const load = (url, colour) => new Promise((resolve) => {
    loader.load(url, (texture) => resolve(prepare(texture, colour)), undefined, () => resolve(null));
  });

  /** Load one kind from its manifest entry; picture first, poses after. */
  const add = async (kind, spec, base = 'assets/sprites/') => {
    const info = { ...DEFAULTS, ...spec };
    const file = spec.file ?? `${kind}.webp`;
    const texture = spec.url ? await load(spec.url, true) : await load(new URL(`../../${base}${file}`, import.meta.url).href, true);
    if (!texture || disposed) return;
    const entry = { kind, info, texture, aspect: texture.image.width / texture.image.height, poses: {} };
    entries.set(kind, entry);
    version += 1;
    if (spec.normalUrl) {
      const normal = await load(spec.normalUrl, false);
      if (normal && !disposed) entry.poses.normal = normal;
    }
    for (const pose of spec.poses ?? []) {
      const suffix = pose === 'normal' ? 'n' : pose;
      const poseTexture = await load(new URL(`../../${base}${kind}_${suffix}.webp`, import.meta.url).href, pose !== 'normal');
      if (poseTexture && !disposed) {
        entry.poses[pose] = poseTexture;
        version += 1;
      }
    }
  };

  // the manifest is optional: without it every actor keeps its low-poly body
  import('../../assets/sprites/manifest.js')
    .then(({ SPRITES }) => Promise.all(Object.entries(SPRITES ?? {}).map(([kind, spec]) => add(kind, spec))))
    .catch(() => {});

  return {
    get version() { return version; },
    has(kind) { return entries.has(kind); },
    get(kind) { return entries.get(kind) ?? null; },
    /** Use a picture from a data URL for a kind (for trying art in the browser before it is saved). */
    inject(kind, url, spec = {}) { return add(kind, { ...spec, url }); },
    dispose() {
      disposed = true;
      for (const entry of entries.values()) {
        entry.texture.dispose();
        for (const pose of Object.values(entry.poses)) pose.dispose();
      }
      entries.clear();
    },
  };
}
