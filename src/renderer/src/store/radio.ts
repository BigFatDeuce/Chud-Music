import { create } from 'zustand';
import type { RadioWindow, Track } from '@shared/types';
import { engine } from '@/audio/engine';
import { useSettings } from './settings';
import { toast } from './toasts';
import { tr } from '@shared/i18n';

// Time shift and recording of the station playing (the audio is kept by the main process:
// main/radio-shift.ts). Positions are seconds of audio since the station was tuned in.
//
// The player reads the station from `base` on; where it is now = base + the element's clock.
// Going back, pausing and going on later, or back to live, all restart the reading from another
// moment of the memory.

interface RadioShiftState {
  /** The station's moment (seconds since tuning in) when the player's clock is at 0. */
  base: number;
  /** The station's memory, refreshed every second while a station plays. */
  win: RadioWindow | null;
  /**
   * Heard behind live because the person went back or paused. Decided when the reading starts,
   * not measured all the time: the gap to the newest audio moves with the station's bursts and
   * the player's buffer, and a measured "live" flickered to "-0:10" and back.
   */
  shifted: boolean;
}

export const useRadioShift = create<RadioShiftState>(() => ({ base: 0, win: null, shifted: false }));

/** Below this delay the station counts as live (the player's own buffer, the server's burst). */
export const LIVE_SLACK = 10;

/**
 * `n`: every reading has an address of its own. Chromium keeps a stream that has ended, and plays
 * it again when the same address comes back: a station tuned in again repeated its last minutes.
 */
let readings = 0;
const radioSrc = (t: Track, from: number) =>
  `chud-media://radio/?u=${encodeURIComponent(t.streamUrl ?? '')}&k=${t.bitrate && t.bitrate > 0 ? t.bitrate : 0}&from=${from.toFixed(3)}&n=${++readings}`;

/** Where the person is in the station's memory now. */
export function radioPos(): number {
  return useRadioShift.getState().base + engine.currentTime;
}

/** Where a new reading of this station starts when asked for live: 3 s behind the newest audio. */
export async function liveFrom(t: Track): Promise<number> {
  const w = await window.chud.radio.window();
  useRadioShift.setState({ win: w });
  // another station (or this one before it was cut off) is being recorded: saved before a new connection takes its place
  if (w?.recording && (w.url !== t.streamUrl || w.ended)) void window.chud.radio.recordStop().then((r) => r && savedToast(r.path));
  return w && w.url === t.streamUrl && !w.ended ? Math.max(w.start, w.end - 3) : 0;
}

/**
 * Plays the station from `from` (null = live). `wanted` is asked once the station's memory has
 * answered: false = given up meanwhile (another track, cancelled), nothing is loaded.
 */
export async function playRadioFrom(t: Track, from: number | null, wanted?: () => boolean): Promise<void> {
  const live = await liveFrom(t);
  if (wanted && !wanted()) return;
  const w = useRadioShift.getState().win;
  // (a station cut off meanwhile is tuned in anew: its memory is gone)
  const kept = from !== null && !!w && w.url === t.streamUrl && !w.ended;
  const at = kept ? Math.max(0, from) : live;
  useRadioShift.setState({ base: at, shifted: kept && w.end - at >= LIVE_SLACK });
  tuned = true;
  const src = radioSrc(t, at);
  const reading = readings;
  await engine.loadLocal(src, 0);
  // in the middle of an Ogg stream, the player's clock starts at the time written there, not at 0
  if (tuned && reading === readings) useRadioShift.setState({ base: at - engine.currentTime });
}

/** Another source plays: the station's connection closes (a recording is saved first). */
let tuned = false;
export function closeRadio(): void {
  if (!tuned) return;
  tuned = false;
  useRadioShift.setState({ win: null, base: 0, shifted: false });
  void window.chud.radio.stop().then((r) => r && savedToast(r.path));
}

function savedToast(path: string): void {
  toast({ title: tr('radio.recSaved'), body: path.split(/[\\/]/).pop(), action: { label: tr('radio.recShow'), run: () => window.chud.shell.showInFolder(path) } });
}

// a recording that stops by itself (disk full, folder gone): said, the button follows
window.chud.radio.onRecordFailed(({ path }) => {
  toast({ kind: 'error', title: tr('radio.recStopped'), body: tr('radio.recStoppedText'), action: { label: tr('radio.recShow'), run: () => window.chud.shell.showInFolder(path) } });
});

export async function toggleRecording(t: Track): Promise<void> {
  const w = useRadioShift.getState().win;
  try {
    if (w?.recording) {
      // up to what the person hears (the audio further on is in memory, not yet heard)
      const r = await window.chud.radio.recordStop(radioPos());
      if (r) savedToast(r.path);
    } else {
      // from what the person hears (they may be listening back in time)
      const r = await window.chud.radio.record(t.title, useSettings.getState().radioRecordDir, radioPos());
      if (!r) toast({ kind: 'error', title: tr('radio.recFailed') });
    }
  } catch {
    toast({ kind: 'error', title: tr('radio.recFailed') });
  }
  useRadioShift.setState({ win: await window.chud.radio.window().catch(() => null) });
}

// refreshed every second while a station is the current track
let timer: ReturnType<typeof setInterval> | null = null;
export function watchRadio(on: boolean): void {
  if (on && !timer) {
    const tick = () => void window.chud.radio.window().then((win) => useRadioShift.setState({ win }));
    tick();
    timer = setInterval(tick, 1000);
  } else if (!on && timer) {
    clearInterval(timer);
    timer = null;
  }
}
