// One-shot effect flipbooks on the stage: a splash where a foe rises or sinks, a slash or an impact on a blow,
// a guard shell before whoever raises guard, embers on a burn, a surge when the tide turns, and the death
// burst. Each plays on a camera-facing plane pinned at its target's water point (or a flyer's middle), sized by
// that figure, and drawn, lit and fogged like the actor sprites. Without the files nothing plays.
import { Group, Mesh, PlaneGeometry, TextureLoader } from 'three';
import { createSpriteMaterial, frameRect, faceCamera } from './spriteActors.js';
import { loadSpriteTexture } from './spriteLibrary.js';

const MAX_LIVE = 14;

/** Build the effects layer; it owns a group to add to the scene. */
export function createEffects({ renderer, view }) {
  const group = new Group();
  const loader = new TextureLoader();
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const sheets = new Map();
  const live = [];
  let disposed = false;

  import('../../assets/fx/manifest.js')
    .then(({ FX }) => Promise.all(Object.entries(FX ?? {}).map(async ([name, spec]) => {
      const texture = await loadSpriteTexture(loader, new URL(`../../assets/fx/${name}.webp`, import.meta.url).href, true, anisotropy);
      if (texture && !disposed) sheets.set(name, { spec, texture });
      else texture?.dispose();
    })))
    .catch(() => {});

  const drop = (fx) => {
    group.remove(fx.mesh);
    fx.mesh.geometry.dispose();
    fx.mesh.material.dispose();
  };

  return {
    group,
    /**
     * Play effect `name` at `point`: a water point, or with `onBody` the middle of a figure that hangs in the
     * air. `height` is how tall that figure stands above the water; `delay` holds the start back (ms).
     */
    play(name, point, height, { onBody = false, delay = 0, now = performance.now() } = {}) {
      const sheet = sheets.get(name);
      if (!sheet || !point || disposed) return;
      const { spec, texture } = sheet;
      const wide = (spec.width * Math.max(0.5, height)) / 2;
      const tall = (wide * spec.cell[1]) / spec.cell[0];
      const [u, v] = onBody ? spec.centre : spec.origin;
      const geometry = new PlaneGeometry(wide, tall);
      geometry.translate((0.5 - u) * wide, (v - 0.5) * tall, 0);
      const material = createSpriteMaterial(texture);
      const uniforms = material.uniforms;
      uniforms.uWet.value = 0;
      uniforms.uAnim.value = 1;
      uniforms.uSheetA.value = texture;
      uniforms.uSheetB.value = texture;
      uniforms.uInset.value.set(1 / spec.cell[0], 1 / spec.cell[1]);
      const mesh = new Mesh(geometry, material);
      mesh.position.copy(point);
      // drawn after the figures it lands on, before the front spray and mist
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.visible = false;
      group.add(mesh);
      live.push({ mesh, spec, start: now + delay });
      while (live.length > MAX_LIVE) drop(live.shift());
    },
    update(now) {
      for (let i = live.length - 1; i >= 0; i -= 1) {
        const fx = live[i];
        const p = ((now - fx.start) / 1000) * fx.spec.fps;
        if (p < 0) continue;
        if (p >= fx.spec.frames) {
          drop(fx);
          live.splice(i, 1);
          continue;
        }
        const a = Math.floor(p);
        const b = Math.min(a + 1, fx.spec.frames - 1);
        const { uniforms } = fx.mesh.material;
        frameRect(fx.spec, a, uniforms.uFrameA.value);
        frameRect(fx.spec, b, uniforms.uFrameB.value);
        uniforms.uMix.value = a === b ? 0 : p - a;
        fx.mesh.visible = true;
        faceCamera(fx.mesh, view.camera, 0);
      }
    },
    dispose() {
      disposed = true;
      live.forEach(drop);
      live.length = 0;
      for (const { texture } of sheets.values()) texture.dispose();
      sheets.clear();
    },
  };
}
