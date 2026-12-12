// The rendered actor sprites: reads game/assets/sprites/manifest.js, loads each listed picture (and its attack,
// hit and normal poses) as a texture with premultiplied alpha, and counts a version up whenever one arrives,
// so actors already on the stage swap from their low-poly body to the rendered one as files land. Kinds listed
// in anim/manifest.js also load their idle, attack, hit and death frame sheets, which play once they arrive.
import { TextureLoader, SRGBColorSpace, NoColorSpace, LinearMipmapLinearFilter, LinearFilter } from 'three';

const DEFAULTS = { waterline: 0.82, head: [0.5, 0.06], lantern: [0.8, 0.3], hover: 0 };

/**
 * Load a sprite picture or sheet as a texture: colour ones in sRGB with premultiplied alpha, normal passes as
 * plain data. Resolves null when the file cannot be read.
 */
export function loadSpriteTexture(loader, url, colour, anisotropy) {
  return new Promise((resolve) => {
    loader.load(url, (texture) => {
      texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
      texture.premultiplyAlpha = colour;
      texture.anisotropy = anisotropy;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.needsUpdate = true;
      resolve(texture);
    }, undefined, () => resolve(null));
  });
}

/** Build the library; `renderer` is used for the best anisotropy. */
export function createSpriteLibrary(renderer) {
  const loader = new TextureLoader();
  const entries = new Map();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let version = 0;
  let disposed = false;

  const load = (url, colour) => loadSpriteTexture(loader, url, colour, anisotropy);

  const assetUrl = (path) => new URL(`../../assets/sprites/${path}`, import.meta.url).href;

  /**
   * Load one kind from its manifest entry: the still picture first, its normal pass, then the frame sheets of
   * its animation (idle first) when it has one; a kind with sheets skips its still attack and hit poses.
   */
  const add = async (kind, spec, animInfo = null) => {
    const info = { ...DEFAULTS, ...spec };
    const file = spec.file ?? `${kind}.webp`;
    const texture = spec.url ? await load(spec.url, true) : await load(assetUrl(file), true);
    if (!texture || disposed) return;
    const anim = animInfo ? { info: animInfo, sheets: {}, normals: {} } : null;
    const entry = { kind, info, texture, aspect: texture.image.width / texture.image.height, poses: {}, anim };
    entries.set(kind, entry);
    version += 1;
    if (spec.normalUrl) {
      const normal = await load(spec.normalUrl, false);
      if (normal && !disposed) entry.poses.normal = normal;
    }
    for (const pose of spec.poses ?? []) {
      if (anim && pose !== 'normal') continue;
      const suffix = pose === 'normal' ? 'n' : pose;
      const poseTexture = await load(assetUrl(`${kind}_${suffix}.webp`), pose !== 'normal');
      if (poseTexture && !disposed) {
        entry.poses[pose] = poseTexture;
        version += 1;
      }
    }
    if (!anim) return;
    for (const action of ['idle', 'attack', 'hit', 'death']) {
      if (!animInfo[action]) continue;
      const sheet = await load(assetUrl(`anim/${kind}_${action}.webp`), true);
      if (!sheet || disposed) continue;
      anim.sheets[action] = sheet;
      const normal = await load(assetUrl(`anim/${kind}_${action}_n.webp`), false);
      if (normal && !disposed) anim.normals[action] = normal;
    }
  };

  // the manifests are optional: without them every actor keeps its low-poly body, or its still picture
  const animManifest = import('../../assets/sprites/anim/manifest.js').then((m) => m.ANIM ?? {}).catch(() => ({}));
  Promise.all([import('../../assets/sprites/manifest.js'), animManifest])
    .then(([{ SPRITES }, ANIM]) => Promise.all(Object.entries(SPRITES ?? {}).map(([kind, spec]) => add(kind, spec, ANIM[kind] ?? null))))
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
        for (const sheet of Object.values(entry.anim?.sheets ?? {})) sheet.dispose();
        for (const sheet of Object.values(entry.anim?.normals ?? {})) sheet.dispose();
      }
      entries.clear();
    },
  };
}
