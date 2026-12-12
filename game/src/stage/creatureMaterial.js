// The one material every creature wears: near-black, rough and flat shaded, with a fresnel rim in the moon's
// colour that is strongest on the side facing the moon, and a flash term the animator drives on hits. Eyes
// are a separate emissive material in each foe's own colour, bright enough to bloom.
import { MeshStandardMaterial, MeshBasicMaterial, Color, Vector3 } from 'three';

const shared = {
  rimColor: { value: new Color('#b9d2ff') },
  moonView: { value: new Vector3(0, 0, -1) },
  rimStrength: { value: 1.25 },
  lampColor: { value: new Color('#ffb35c') },
  lampView: { value: new Vector3(-1, 0, 0) },
  lampStrength: { value: 1 },
};

/**
 * Update the shared rims once per frame: the cool one from the moon's direction, the warm one from the
 * lantern's (both turned into view space), so every creature shows both lights whatever its albedo.
 */
export function updateCreatureRim(moonColor, moonDirection, camera, strength, lampColor, lampDirection, lampStrength) {
  shared.rimColor.value.copy(moonColor);
  shared.moonView.value.copy(moonDirection).transformDirection(camera.matrixWorldInverse);
  shared.rimStrength.value = strength;
  shared.lampColor.value.copy(lampColor);
  shared.lampView.value.copy(lampDirection).transformDirection(camera.matrixWorldInverse);
  shared.lampStrength.value = lampStrength;
}

/** A creature skin. Each foe gets its own instance (for its flash), all from this one definition. */
export function createCreatureMaterial({ tint = '#0b0e10', roughness = 0.86 } = {}) {
  const material = new MeshStandardMaterial({ color: new Color(tint), roughness, metalness: 0.05, flatShading: true });
  const flash = { value: 0 };
  const flashColor = { value: new Color('#ffe2b8') };
  material.userData.flash = flash;
  material.userData.flashColor = flashColor;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = shared.rimColor;
    shader.uniforms.uMoonView = shared.moonView;
    shader.uniforms.uRimStrength = shared.rimStrength;
    shader.uniforms.uLampColor = shared.lampColor;
    shader.uniforms.uLampView = shared.lampView;
    shader.uniforms.uLampStrength = shared.lampStrength;
    shader.uniforms.uFlash = flash;
    shader.uniforms.uFlashColor = flashColor;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform vec3 uMoonView;\nuniform float uRimStrength;\nuniform vec3 uLampColor;\nuniform vec3 uLampView;\nuniform float uLampStrength;\nuniform float uFlash;\nuniform vec3 uFlashColor;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 nView = normalize(normal);
          vec3 eyeDir = normalize(vViewPosition);
          float facing = abs(dot(nView, eyeDir));
          float rim = pow(1.0 - facing, 3.2);
          // cool: a thin rim on the edges turned to the moon behind
          float towardMoon = smoothstep(-0.2, 0.7, dot(nView, uMoonView));
          totalEmissiveRadiance += uRimColor * rim * towardMoon * uRimStrength;
          // warm: the lantern's glow on the faces turned to the boat, brightest at the edges
          float towardLamp = smoothstep(0.05, 0.9, dot(nView, uLampView));
          totalEmissiveRadiance += uLampColor * (0.022 + rim * 0.5) * towardLamp * uLampStrength;
          totalEmissiveRadiance += uFlashColor * uFlash * (0.35 + rim);
        }`);
  };
  material.customProgramCacheKey = () => 'creature-skin';
  return material;
}

/** Glowing eyes in a foe's own colour. */
export function createEyeMaterial(color, strength = 4) {
  return new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), toneMapped: true });
}
