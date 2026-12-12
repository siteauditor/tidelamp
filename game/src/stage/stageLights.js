// The light on the sea: a weak cool moon from behind the foes, so every creature gets a rim; a warm point
// light with shadows at the lantern on the bow, with a warm spill that carries its colour out to the foes;
// and a very low hemisphere fill. setLantern dims both warm lights with the energy left.
import { DirectionalLight, PointLight, HemisphereLight, Object3D, Vector3 } from 'three';

/** Build the lights. `moonDirection` points from the camera to the moon; `centre` is the middle of the action. */
export function createLights({ palette, moonDirection, centre, keeperSpot }) {
  const target = new Object3D();
  target.position.copy(centre);

  // the light comes from the moon's bearing, a little higher than the disc so its shadows stay short
  const bearing = new Vector3(moonDirection.x, 0, moonDirection.z).normalize();
  const lightDir = bearing.clone().multiplyScalar(Math.cos(0.5)).setY(Math.sin(0.5));
  const moon = new DirectionalLight(palette.moon, 1.0);
  moon.position.copy(centre).addScaledVector(lightDir, 70);
  moon.target = target;
  moon.shadow.camera.left = -26;
  moon.shadow.camera.right = 26;
  moon.shadow.camera.top = 22;
  moon.shadow.camera.bottom = -22;
  moon.shadow.camera.near = 20;
  moon.shadow.camera.far = 140;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;

  const lantern = new PointLight(palette.lantern, 3.2, 26, 2);
  lantern.shadow.bias = -0.002;
  lantern.shadow.camera.near = 0.05;
  lantern.shadow.camera.far = 26;

  // the lantern's colour reaching the foes across the water
  const spill = new DirectionalLight(palette.lantern, 0.4);
  const spillTarget = new Object3D();
  spillTarget.position.copy(centre).add(new Vector3(0, 1.2, 0));
  spill.position.copy(keeperSpot).add(new Vector3(0, 1.6, 0));
  spill.target = spillTarget;

  const hemi = new HemisphereLight(palette.hemiSky, palette.hemiGround, 0.32);

  // a faint cool fill from the camera's side, so the faces turned away from the moon keep some form
  const fill = new DirectionalLight(palette.hemiSky, 0.14);
  fill.position.copy(centre).add(new Vector3(-moonDirection.x * 40, 12, -moonDirection.z * 40));
  fill.target = target;

  const lights = {
    moon, lantern, spill, hemi, fill, target, spillTarget,
    lanternLevel: 1,
    lanternBoost: 1,
    nodes: [moon, target, spill, spillTarget, hemi, fill],
    setPalette(p) {
      moon.color.copy(p.moon);
      moon.intensity = 1.05 * p.moonStrength;
      lantern.color.copy(p.lantern);
      spill.color.copy(p.lantern);
      hemi.color.copy(p.hemiSky);
      hemi.groundColor.copy(p.hemiGround);
      fill.color.copy(p.hemiSky).lerp(p.moon, 0.4);
    },
    setPreset(preset) {
      moon.castShadow = preset.shadows;
      lantern.castShadow = preset.lanternShadow;
      if (preset.shadows) {
        moon.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
        moon.shadow.radius = preset.shadowRadius;
        moon.shadow.map?.dispose();
        moon.shadow.map = null;
      }
      if (preset.lanternShadow) {
        const size = preset.level === 'ultra' ? 2048 : 1024;
        lantern.shadow.mapSize.set(size, size);
        lantern.shadow.radius = preset.shadowRadius;
        lantern.shadow.map?.dispose();
        lantern.shadow.map = null;
      }
    },
    /** fraction is the energy left, 0..1; boost is a short flare when a card is played. */
    update(fraction, flicker) {
      const level = 0.18 + 0.82 * fraction;
      lights.lanternLevel = level;
      lantern.intensity = 3.2 * level * flicker * lights.lanternBoost;
      spill.intensity = 1.5 * level * flicker * lights.lanternBoost;
    },
  };
  return lights;
}
