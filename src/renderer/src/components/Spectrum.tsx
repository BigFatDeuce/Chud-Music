import { useEffect, useRef, useState } from 'react';
import { engine } from '@/audio/engine';
import { usePlayer } from '@/store/player';
import { useSettings } from '@/store/settings';
import { spectrumFeed, type SpectrumFeed } from '@shared/yt-place';

// Winamp-style mini spectrum analyser fed by the real audio graph. It only animates while
// music plays, the window is visible and effects are on — otherwise it draws once and sleeps.
// It draws about 60 times a second (whatever the screen's rate), 30 with reduced effects.

const BARS = 22;

export function Spectrum() {
  const ref = useRef<HTMLCanvasElement>(null);
  const status = usePlayer((s) => s.status);
  const effects = useSettings((s) => s.effects);
  const skin = useSettings((s) => s.skin);
  // its size on this screen; '' when a narrow window hides it (responsive.css): nothing runs then
  const [size, setSize] = useState('');
  useEffect(() => {
    const canvas = ref.current!;
    const observer = new ResizeObserver(() => setSize(canvas.clientWidth ? `${canvas.clientWidth}x${canvas.clientHeight}@${window.devicePixelRatio}` : ''));
    observer.observe(canvas, { box: 'device-pixel-content-box' });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size) return;
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = (canvas.width = canvas.clientWidth * dpr);
    const h = (canvas.height = canvas.clientHeight * dpr);
    const css = getComputedStyle(document.documentElement);
    const fg = css.getPropertyValue('--lcd-fg').trim() || '#c6ff2e';
    const dim = css.getPropertyValue('--lcd-dim').trim() || 'rgba(198,255,46,.2)';
    const peaks = new Float32Array(BARS);
    const bins = new Uint8Array(1024);
    const gap = 2 * dpr;
    const bw = (w - gap * (BARS - 1)) / BARS;
    const segH = 3 * dpr;

    const segs = Math.floor(h / segH);
    // All the segments, unlit and (below) lit, drawn once. Each frame copies the bars that changed
    // from there: two pictures a bar, instead of a rectangle a segment.
    const [W, H] = [canvas.width, canvas.height];
    const below = H + 2;
    const looks = new OffscreenCanvas(Math.max(1, W), below + H);
    const l = looks.getContext('2d')!;
    for (let s = 0; s < segs; s++) {
      const y = h - (s + 1) * segH + dpr;
      for (let i = 0; i < BARS; i++) {
        l.fillStyle = dim;
        l.globalAlpha = 0.5;
        l.fillRect(i * (bw + gap), y, bw, segH - dpr);
        l.fillStyle = fg;
        l.globalAlpha = 0.55 + (0.45 * s) / segs;
        l.fillRect(i * (bw + gap), below + y, bw, segH - dpr);
      }
    }
    const segments = looks.transferToImageBitmap();
    g.fillStyle = fg;
    const shown = new Int16Array(BARS * 2).fill(-2);
    const draw = (levels: Float32Array) => {
      for (let i = 0; i < BARS; i++) {
        const lit = Math.round(levels[i]! * segs);
        const peak = peaks[i]! > 0.02 ? Math.round(peaks[i]! * segs) : -1;
        if (shown[i * 2] === lit && shown[i * 2 + 1] === peak) continue;
        shown[i * 2] = lit;
        shown[i * 2 + 1] = peak;
        const x = Math.floor(i * (bw + gap) + 1e-6);
        const width = Math.ceil(i * (bw + gap) + bw - 1e-6) - x;
        const top = Math.max(0, Math.ceil(h - lit * segH));
        g.clearRect(x, 0, width, H);
        if (top > 0) g.drawImage(segments, x, 0, width, top, x, 0, width, top);
        if (top < H) g.drawImage(segments, x, below + top, width, H - top, x, top, width, H - top);
        if (peak >= 0) g.fillRect(i * (bw + gap), h - peak * segH, bw, dpr * 1.5);
      }
    };

    // YouTube: the levels measured inside the official player's page (see main/yt-player.ts),
    // or bars moving on their own when none arrive (shared/yt-place.ts, spectrumFeed)
    const youtube = engine.kind === 'youtube';
    const feed = () => spectrumFeed({ playing: status === 'playing', effectsOff: effects === 'off', youtube, hasAnalyser: !!engine.analyser, freshLevels: engine.youtube.levels !== null });
    canvas.dataset.feed = feed();
    if (feed() === 'off') {
      peaks.fill(0);
      draw(new Float32Array(BARS));
      return;
    }

    let stop = () => {};
    /**
     * Next frame. With reduced effects a timer: the screen's rate would keep the window at work.
     * Only a screen frame comes with its own time, steadier than the clock read when it is drawn.
     */
    const again = (f: (now?: number) => void) => {
      if (effects === 'reduced') {
        const id = setTimeout(f, 1000 / 30);
        stop = () => clearTimeout(id);
      } else {
        const id = requestAnimationFrame(f);
        stop = () => cancelAnimationFrame(id);
      }
    };
    const levels = new Float32Array(BARS);
    let lastDraw = 0;
    /** Skip this frame? (hidden window, or too soon: a screen faster than 60 Hz) */
    const skip = (now: number) => {
      if (document.hidden || now - lastDraw < 13) return true;
      lastDraw = now;
      return false;
    };
    if (youtube) {
      // simulated bars: each band follows its own slow waves plus a beat shared by all, stronger
      // in the low bands — nothing is measured, it only shows that music is playing
      const phase = Float32Array.from({ length: BARS }, () => Math.random() * Math.PI * 2);
      const speed = Float32Array.from({ length: BARS }, () => 1.2 + Math.random() * 2.4);
      let beat = 0;
      let nextBeat = 0;
      const simulated = (i: number, t: number) => {
        const tilt = 1 - (i / BARS) * 0.55;
        const wave = 0.5 + 0.5 * Math.sin(t * speed[i]! + phase[i]!) * Math.sin(t * 0.7 * speed[i]! + phase[i]! * 1.7);
        return Math.min(1, (0.18 + 0.5 * wave + beat * (1 - i / BARS) * 0.6) * tilt) * 255;
      };
      let feeding: SpectrumFeed = 'off';
      const loop = (now = performance.now()) => {
        again(loop);
        if (skip(now)) return;
        const l = engine.youtube.levels;
        const f = feed();
        if (f !== feeding) canvas.dataset.feed = feeding = f;
        const t = now / 1000;
        if (!l) {
          // a beat every 0.4–0.75 s, fading quickly
          if (now >= nextBeat) {
            beat = 0.6 + Math.random() * 0.4;
            nextBeat = now + 400 + Math.random() * 350;
          }
          beat *= 0.9;
        }
        for (let i = 0; i < BARS; i++) {
          const v = Math.pow((l ? (l[i] ?? 0) : simulated(i, t)) / 255, 1.6);
          // the levels arrive ~30 times a second: ease towards them so the bars stay fluid
          levels[i] = v > levels[i]! ? v : levels[i]! + (v - levels[i]!) * 0.35;
          peaks[i] = levels[i]! > peaks[i]! ? levels[i]! : Math.max(0, peaks[i]! - 0.012);
        }
        draw(levels);
      };
      loop();
      return () => stop();
    }
    const analyser = engine.analyser!;
    const nyquist = analyser.context.sampleRate / 2;
    const loop = (now = performance.now()) => {
      again(loop);
      if (skip(now)) return;
      analyser.getByteFrequencyData(bins);
      for (let i = 0; i < BARS; i++) {
        // log-spaced bands from 40 Hz to 16 kHz
        const f0 = 40 * Math.pow(16000 / 40, i / BARS);
        const f1 = 40 * Math.pow(16000 / 40, (i + 1) / BARS);
        const a = Math.floor((f0 / nyquist) * analyser.frequencyBinCount);
        const b = Math.max(a + 1, Math.floor((f1 / nyquist) * analyser.frequencyBinCount));
        let m = 0;
        for (let k = a; k < b; k++) m = Math.max(m, bins[k]!);
        const v = Math.pow(m / 255, 1.6);
        levels[i] = v;
        peaks[i] = v > peaks[i]! ? v : Math.max(0, peaks[i]! - 0.012);
      }
      draw(levels);
    };
    loop();
    return () => stop();
  }, [status, effects, skin, size]);

  return (
    <div className="spectrum lcd-screen" aria-hidden>
      <canvas ref={ref} />
    </div>
  );
}
