// Rock, sand and timber that the tide reaches: darker and glossy below the high-water line, with a thin
// green weed band just under it, so low tide reads at a glance as a wet band on everything it uncovered.
import { MeshStandardMaterial, Color } from 'three';
import { HIGH_WATER } from './stageLayout.js';

/** A standard material with the wet band; flatShading suits the low-poly rocks. */
export function createWetMaterial({ color = '#2a2a28', roughness = 0.92, flatShading = true, weed = 0.6 } = {}) {
  const material = new MeshStandardMaterial({ color: new Color(color), roughness, metalness: 0, flatShading });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHighWater = { value: HIGH_WATER };
    shader.uniforms.uWeed = { value: weed };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWetY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWetY = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWetY;\nuniform float uHighWater;\nuniform float uWeed;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wet = smoothstep(uHighWater + 0.1, uHighWater - 0.04, vWetY);
        float weedBand = smoothstep(uHighWater + 0.02, uHighWater - 0.08, vWetY) * smoothstep(uHighWater - 0.42, uHighWater - 0.16, vWetY);
        diffuseColor.rgb *= mix(1.0, 0.5, wet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.09, 0.04), weedBand * uWeed);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.22, smoothstep(uHighWater + 0.1, uHighWater - 0.04, vWetY));`);
  };
  material.customProgramCacheKey = () => `wet-band-${flatShading}`;
  return material;
}
