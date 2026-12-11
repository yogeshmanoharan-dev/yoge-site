import { motionAllowed } from './motion';
import { mountThreadedPaper } from './threaded-paper';
import type { mountPaper } from './scene';

export function startHero(host: HTMLElement) {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: EventTarget & { saveData?: boolean };
  };
  const listeners = new AbortController();
  const { signal } = listeners;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const compact = matchMedia('(max-width: 760px)');
  let scene: Awaited<ReturnType<typeof mountPaper>> | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let visible = false,
    visibleFraction = 0,
    painted = false,
    unavailable = false,
    suspended = false;
  const eligible = () =>
    !signal.aborted &&
    !unavailable &&
    !suspended &&
    host.dataset.save !== 'on' &&
    motionAllowed() &&
    !nav.connection?.saveData &&
    (nav.deviceMemory ?? 8) > 2 &&
    (nav.hardwareConcurrency || 8) > 2;
  const active = () => eligible() && painted && visible && !document.hidden;
  function release() {
    delete host.dataset.live;
    scene?.dispose();
    scene = undefined;
    canvas?.remove();
    canvas = undefined;
  }
  async function sync() {
    if (!eligible()) {
      release();
      return;
    }
    if (!active()) {
      scene?.play(false);
      return;
    }
    if (scene) {
      scene.play(true);
      return;
    }
    // On phones the artwork sits below the intro. Keep the poster while the reader
    // can only see a slice of it, then start 3D once the folds are in view.
    if (canvas || (compact.matches && visibleFraction < 0.8)) return;
    const target = document.createElement('canvas');
    target.setAttribute('aria-hidden', 'true');
    canvas = target;
    const ready = () => {
      if (canvas === target && eligible()) host.dataset.live = '';
    };
    const failed = () => {
      if (canvas === target) {
        unavailable = true;
        release();
      }
    };
    const viewport = {
      width: host.clientWidth,
      height: host.clientHeight,
      dpr: window.devicePixelRatio,
    };
    try {
      if (
        compact.matches &&
        typeof Worker !== 'undefined' &&
        typeof target.transferControlToOffscreen === 'function'
      ) {
        host.appendChild(target);
        scene = mountThreadedPaper(target, viewport, ready, failed);
        return;
      }
      const context = target.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
      if (!context) {
        unavailable = true;
        release();
        return;
      }
      const { mountPaper } = await import('./scene');
      if (canvas !== target || !active()) {
        context.getExtension('WEBGL_lose_context')?.loseContext();
        if (canvas === target) release();
        return;
      }
      host.appendChild(target);
      target.addEventListener('webglcontextlost', failed, { once: true, signal });
      const result = await mountPaper(
        target,
        context,
        compact.matches || (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency || 8) <= 4,
        viewport,
        ready,
      );
      if (canvas !== target) {
        result.dispose();
        return;
      }
      scene = result;
      scene.play(active());
    } catch {
      failed();
    }
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      visibleFraction = entry?.intersectionRatio ?? 0;
      visible = visibleFraction > 0;
      void sync();
    },
    { threshold: [0, 0.8] },
  );
  observer.observe(host);
  const sizeObserver = new ResizeObserver(() => scene?.resize(host.clientWidth, host.clientHeight));
  sizeObserver.observe(host);
  document.addEventListener('visibilitychange', sync, { signal });
  window.addEventListener('yoge-motion-change', sync, { signal });
  nav.connection?.addEventListener('change', sync, { signal });
  const hero = host.closest('section');
  hero?.addEventListener(
    'pointermove',
    (e) => {
      if (!scene || !fine.matches || !active() || e.pointerType === 'touch') return;
      const bounds = hero.getBoundingClientRect();
      scene.tilt(
        (2 * (e.clientX - bounds.left)) / bounds.width - 1,
        (2 * (e.clientY - bounds.top)) / bounds.height - 1,
      );
    },
    { passive: true, signal },
  );
  hero?.addEventListener('pointerleave', () => scene?.tilt(0, 0), { signal });
  window.addEventListener(
    'pagehide',
    () => {
      suspended = true;
      release();
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    () => {
      suspended = false;
      void sync();
    },
    { signal },
  );
  async function afterPaint() {
    const portrait = host.parentElement?.querySelector<HTMLImageElement>('.portrait-photo');
    await Promise.allSettled([document.fonts.ready, portrait?.decode()]);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const start = () => {
          painted = true;
          void sync();
        };
        if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 1500 });
        else setTimeout(start, 32);
      }),
    );
  }
  if (document.readyState === 'complete') void afterPaint();
  else window.addEventListener('load', afterPaint, { once: true, signal });
  return () => {
    listeners.abort();
    observer.disconnect();
    sizeObserver.disconnect();
    release();
  };
}
