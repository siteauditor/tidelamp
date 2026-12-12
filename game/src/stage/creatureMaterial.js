// The one material every creature wears: near-black, rough and flat shaded, with a fresnel rim in the moon's
// colour that is strongest on the side facing the moon, and a flash term the animator drives on hits. Eyes
// are a separate emissive material in each foe's own colour, bright enough to bloom.
import { MeshStandardMaterial, MeshBasicMaterial, Color, Vector3 } from 'three';

const shared = {
  rimColor: { value: new Color('#b9d2ff') },
  moonView: { value: new Vector3(0, 0, -1) },
  rimStrength: { value: 1.25 },
};

/** Update the shared rim from the moon's colour and its direction in view space (once per frame). */
export function updateCreatureRim(moonColor, moonDirection, camera, strength = 1.25) {
  shared.rimColor.value.copy(moonColor);
  shared.moonView.value.copy(moonDirection).transformDirection(camera.matrixWorldInverse);
  shared.rimStrength.value = strength;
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
    shader.uniforms.uFlash = flash;
    shader.uniforms.uFlashColor = flashColor;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform vec3 uMoonView;\nuniform float uRimStrength;\nuniform float uFlash;\nuniform vec3 uFlashColor;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 nView = normalize(normal);
          vec3 eyeDir = normalize(vViewPosition);
          float facing = abs(dot(nView, eyeDir));
          float rim = pow(1.0 - facing, 2.6);
          float towardMoon = clamp(dot(nView, uMoonView) * 0.7 + 0.45, 0.0, 1.0);
          totalEmissiveRadiance += uRimColor * rim * towardMoon * uRimStrength;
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
