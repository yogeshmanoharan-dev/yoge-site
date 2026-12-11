import { createRoot, useFrame } from '@react-three/fiber';
import { AmbientLight, DirectionalLight, Group, OrthographicCamera, NoToneMapping } from 'three';
import { foldedPaper } from './paper';

export async function mountPaper(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  context: WebGL2RenderingContext,
  medium: boolean,
  viewport: { width: number; height: number; dpr: number },
  ready: () => void,
) {
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  Object.assign(camera, { manual: true });
  camera.position.z = 7;
  const sculpture = foldedPaper(medium);
  const group = new Group();
  const key = new DirectionalLight(0xfff4df, 2.15);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight(0xff7638, 1.15);
  rim.position.set(2, -1, -2);
  group.add(sculpture.mesh, key, rim, new AmbientLight(0xffffff, 1.1));
  const root = createRoot(canvas);
  let running = false,
    time = 0,
    first = true,
    tiltX = 0,
    tiltY = 0;
  let wake: (() => void) | undefined;
  let resize: ((width: number, height: number) => void) | undefined;
  const dpr = Math.max(1, Math.min(viewport.dpr, medium ? 1.25 : 1.75));
  try {
    await root.configure({
      gl: { context, alpha: true, antialias: true },
      camera,
      frameloop: 'demand',
      flat: true,
      dpr,
      size: { width: viewport.width, height: viewport.height, top: 0, left: 0 },
      onCreated(state) {
        wake = state.invalidate;
        resize = state.setSize;
        state.gl.setClearColor(0, 0);
        state.gl.toneMapping = NoToneMapping;
      },
    });
  } catch (error) {
    root.unmount();
    sculpture.dispose();
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
  function Assembly() {
    useFrame((state, delta) => {
      const step = Math.min(delta, 0.05);
      if (running) time += step;
      const mesh = sculpture.mesh;
      mesh.position.y = 0.23 + 0.044 * Math.sin(time * 0.8);
      mesh.rotation.x +=
        (0.3 + 0.045 * Math.sin(time * 0.57) + tiltY - mesh.rotation.x) *
        (first ? 1 : 1 - Math.exp(-step * 5));
      mesh.rotation.y +=
        (-0.32 + 0.095 * Math.sin(time * 0.44) + tiltX - mesh.rotation.y) *
        (first ? 1 : 1 - Math.exp(-step * 5));
      mesh.rotation.z = -0.26 + 0.025 * Math.sin(time * 0.61);
      if (first) {
        first = false;
        ready();
      }
      if (running) state.invalidate();
    });
    return <primitive object={group} dispose={null} />;
  }
  root.render(<Assembly />);
  return {
    resize(width: number, height: number) {
      resize?.(width, height);
    },
    play(value: boolean) {
      running = value;
      if (value) wake?.();
    },
    tilt(x: number, y: number) {
      tiltX = x * 0.17;
      tiltY = y * 0.12;
    },
    dispose() {
      running = false;
      root.unmount();
      sculpture.dispose();
    },
  };
}
