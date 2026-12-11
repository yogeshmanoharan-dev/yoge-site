import type { PaperMessage } from './paper.worker';

export function mountThreadedPaper(
  target: HTMLCanvasElement,
  viewport: { width: number; height: number; dpr: number },
  ready: () => void,
  unavailable: () => void,
) {
  const canvas = target.transferControlToOffscreen();
  const worker = new Worker(new URL('./paper.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<string>) => {
    if (data === 'ready') ready();
    if (data === 'unavailable') unavailable();
  };
  worker.onerror = unavailable;
  const send = (message: PaperMessage, transfer: Transferable[] = []) =>
    worker.postMessage(message, transfer);
  try {
    send({ type: 'mount', canvas, ...viewport }, [canvas]);
  } catch (error) {
    worker.terminate();
    throw error;
  }
  return {
    resize: (width: number, height: number) => send({ type: 'resize', width, height }),
    play: (value: boolean) => send({ type: 'play', value }),
    tilt: (x: number, y: number) => send({ type: 'tilt', x, y }),
    dispose: () => worker.terminate(),
  };
}
