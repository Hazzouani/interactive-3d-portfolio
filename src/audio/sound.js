/** Sound (REQ-068): a soft click when a part locks into place and a low slide
 *  when one moves out. On by default since DEC-048; the start screen and the
 *  toggle turn it off. The sounds are made in the browser with the Web Audio API
 *  (no audio files), so they're self-made, tiny, and need no license.
 *  Nothing plays and no audio is created before the visitor's first click, tap
 *  or key press (Enter on the start screen, or the first click after a direct
 *  link): browsers, and iPhones most strictly, only start audio inside such a
 *  gesture, and a sound before Enter would be a surprise (BUG-013). */

/** Master volume (1 = the sounds' own levels). Raised at Hicham's request, from
 *  0.6 to 1.0 ("it was just really quiet"), then to 1.6 ("louder still"). The
 *  loudest moment stays below full scale, so nothing clips (DEC-062). */
export const VOLUME = 1.6;
/** Each sound's own peak level, before the master volume. */
export const PEAKS = Object.freeze({ tick: 0.22, knock: 0.16, slide: 0.05 });
/** The same sound within this many ms plays once (five parts locking together = one click). */
export const REPEAT_GAP_MS = 90;

/** Which sound a part's movement makes (DEC-054): switching from one part to
 *  another only whooshes, so the old part clicking back into place is silent
 *  while another part is open. Closing a part, reassembling and the intro still click. */
export const poseSound = (name, state) => (name === 'lock' && state.mode === 'selected' ? null : name);

/** True when a sound may play now, given when it last played. */
export const shouldPlay = (now, last, gap = REPEAT_GAP_MS) => last == null || now - last >= gap;

export function createSound({ enabled: initial = true, doc = globalThis.document } = {}) {
  let ctx = null;
  let out = null;
  let noise = null;
  let enabled = initial;
  let unlocked = false;
  const last = {};
  const listeners = new Set();

  const context = () => {
    if (!ctx) {
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = VOLUME;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };

  const envelope = (c, peak, attack, release, t) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    return g;
  };

  const SOUNDS = {
    /** A short, dry click with a low knock under it: a part locking into its socket. */
    lock(c) {
      const t = c.currentTime;
      const tick = c.createBufferSource();
      tick.buffer = noise;
      const band = c.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 2400; band.Q.value = 4;
      tick.connect(band).connect(envelope(c, PEAKS.tick, 0.002, 0.03, t)).connect(out);
      tick.start(t); tick.stop(t + 0.05);
      const knock = c.createOscillator();
      knock.type = 'sine';
      knock.frequency.setValueAtTime(190, t);
      knock.frequency.exponentialRampToValueAtTime(90, t + 0.07);
      knock.connect(envelope(c, PEAKS.knock, 0.004, 0.08, t)).connect(out);
      knock.start(t); knock.stop(t + 0.1);
    },
    /** Filtered noise that opens and closes: a part sliding out. */
    slide(c) {
      const t = c.currentTime, d = 0.38;
      const src = c.createBufferSource();
      src.buffer = noise;
      const low = c.createBiquadFilter();
      low.type = 'lowpass'; low.Q.value = 0.7;
      low.frequency.setValueAtTime(300, t);
      low.frequency.exponentialRampToValueAtTime(1500, t + d * 0.6);
      low.frequency.exponentialRampToValueAtTime(500, t + d);
      src.connect(low).connect(envelope(c, PEAKS.slide, 0.08, d - 0.08, t)).connect(out);
      src.start(t); src.stop(t + d);
    },
  };

  /** Called inside the first click, tap or key press: creates the audio there, and
   *  plays one silent sample, which is what unlocks audio on iPhones. */
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    for (const type of GESTURES) doc?.removeEventListener(type, unlock, true);
    if (!enabled) return;
    const c = context();
    if (!c) return;
    const silent = c.createBufferSource();
    silent.buffer = c.createBuffer(1, 1, c.sampleRate);
    silent.connect(c.destination);
    silent.start();
  };
  const GESTURES = ['pointerdown', 'keydown', 'touchend'];
  for (const type of GESTURES) doc?.addEventListener?.(type, unlock, true);

  return {
    get enabled() { return enabled; },
    /** True once a click, tap or key press has allowed audio. */
    get unlocked() { return unlocked; },
    /** Turns sound on or off. Turning it on must happen in a click or key press. */
    setEnabled(on) {
      enabled = Boolean(on);
      if (enabled) { unlocked = false; unlock(); }
      for (const fn of listeners) fn(enabled);
    },
    play(name) {
      if (!enabled || !unlocked || !SOUNDS[name]) return;
      const now = performance.now();
      if (!shouldPlay(now, last[name])) return;
      last[name] = now;
      const c = context();
      if (c) SOUNDS[name](c);
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
