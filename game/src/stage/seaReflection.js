// The sea's mirror: each frame the scene is drawn once more from a camera reflected in the water plane, with
// an oblique near plane so nothing under the water shows, into a smaller half-float target. The sea samples it
// through its wave normals, so the sky, the moon, the lantern and every actor shimmer in the water below them.
import { WebGLRenderTarget, HalfFloatType, PerspectiveCamera, Matrix4, Vector3, Vector4, Plane, LinearFilter } from 'three';

const NORMAL = new Vector3(0, 1, 0);

/** Build the reflection pass for a renderer. */
export function createSeaReflection(renderer) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
  const mirror = new PerspectiveCamera();
  const matrix = new Matrix4();
  const plane = new Plane();
  const clip = new Vector4();
  const q = new Vector4();
  const planePoint = new Vector3();
  const cameraWorld = new Vector3();
  const lookAt = new Vector3();
  const rotation = new Matrix4();
  const view = new Vector3();
  const aim = new Vector3();
  const size = { x: 0, y: 0 };
  let scale = 0.5;
  let enabled = true;

  return {
    texture: target.texture,
    matrix,
    get enabled() { return enabled; },
    setPreset(preset) {
      enabled = Boolean(preset.reflection);
      scale = preset.level === 'ultra' ? 0.45 : 0.5;
    },
    /** Draw the reflected scene; `hidden` objects (the sea itself) are left out while it draws. */
    render(scene, camera, waterY, hidden) {
      if (!enabled) return;
      const buffer = renderer.getDrawingBufferSize(new Vector3());
      const w = Math.max(64, Math.round(buffer.x * scale));
      const h = Math.max(64, Math.round(buffer.y * scale));
      if (w !== size.x || h !== size.y) { target.setSize(w, h); size.x = w; size.y = h; }

      camera.getWorldPosition(cameraWorld);
      planePoint.set(cameraWorld.x, waterY, cameraWorld.z);
      view.subVectors(planePoint, cameraWorld);
      if (view.dot(NORMAL) > 0) return;
      view.reflect(NORMAL).negate().add(planePoint);
      rotation.extractRotation(camera.matrixWorld);
      lookAt.set(0, 0, -1).applyMatrix4(rotation).add(cameraWorld);
      aim.subVectors(planePoint, lookAt).reflect(NORMAL).negate().add(planePoint);
      mirror.position.copy(view);
      mirror.up.set(0, 1, 0).applyMatrix4(rotation).reflect(NORMAL);
      mirror.lookAt(aim);
      mirror.far = camera.far;
      mirror.near = camera.near;
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);

      // texture coordinates for the sea: world -> mirror clip -> [0, 1]
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(mirror.projectionMatrix);
      matrix.multiply(mirror.matrixWorldInverse);

      // oblique near plane on the water, so what is under it never reaches the mirror
      plane.setFromNormalAndCoplanarPoint(NORMAL, planePoint);
      plane.applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = mirror.projectionMatrix.elements;
      q.x = (Math.sign(clip.x) + p[8]) / p[0];
      q.y = (Math.sign(clip.y) + p[9]) / p[5];
      q.z = -1;
      q.w = (1 + p[10]) / p[14];
      clip.multiplyScalar(2 / clip.dot(q));
      p[2] = clip.x;
      p[6] = clip.y;
      p[10] = clip.z + 1 - 0.003;
      p[14] = clip.w;

      const visible = hidden.map((o) => o.visible);
      for (const o of hidden) o.visible = false;
      const shadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirror);
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = shadowAuto;
      hidden.forEach((o, i) => { o.visible = visible[i]; });
    },
    dispose() { target.dispose(); },
  };
}
