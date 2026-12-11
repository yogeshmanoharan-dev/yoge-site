import { mountPaper } from './scene';

export type PaperMessage =
  | { type: 'mount'; canvas: OffscreenCanvas; width: number; height: number; dpr: number }
  | { type: 'resize'; width: number; height: number }
  | { type: 'play'; value: boolean }
  | { type: 'tilt'; x: number; y: number };

let scene: Awaited<ReturnType<typeof mountPaper>> | undefined;
let playing = true;

self.onmessage = async ({ data }: MessageEvent<PaperMessage>) => {
  switch (data.type) {
    case 'mount': {
      try {
        const context = data.canvas.getContext('webgl2', {
          alpha: true,
          antialias: true,
          powerPreference: 'low-power',
        });
        if (!context) throw new Error('WebGL2 unavailable');
        data.canvas.addEventListener('webglcontextlost', () => self.postMessage('unavailable'));
        scene = await mountPaper(data.canvas, context, true, data, () => self.postMessage('ready'));
        scene.play(playing);
      } catch {
        self.postMessage('unavailable');
      }
      break;
    }
    case 'resize':
      scene?.resize(data.width, data.height);
      break;
    case 'tilt':
      scene?.tilt(data.x, data.y);
      break;
    case 'play':
      playing = data.value;
      scene?.play(playing);
      break;
  }
};
