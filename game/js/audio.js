// All sound is synthesised with WebAudio at run time — no audio files, no
// network. Everything is guarded: if the browser has no audio, the game
// simply stays silent.
let context = null;
let enabled = false;

/** Call from a real user gesture (key or click) so the browser allows sound. */
export function unlockAudio() {
  try {
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    enabled = true;
  } catch {
    enabled = false;
  }
}

function tone(frequency, seconds, type, gainValue, slideTo) {
  if (!enabled || !context) return;
  try {
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  } catch {
    // Sound is garnish; a failure here must never stop the game.
  }
}

function noiseBurst(seconds, gainValue, filterFrequency) {
  if (!enabled || !context) return;
  try {
    const start = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(start);
  } catch {
    // Sound is garnish; a failure here must never stop the game.
  }
}

/** A short thump when a foot meets the ball. */
export function soundKick(hard) {
  tone(hard ? 110 : 150, 0.09, 'sine', hard ? 0.35 : 0.2, 55);
  noiseBurst(0.05, 0.12, 900);
}

/** A short blip when a pass is received cleanly. */
export function soundReceive() {
  tone(620, 0.07, 'triangle', 0.12, 880);
}

/** The crowd swells when the ball crosses the line. */
export function soundCheer() {
  noiseBurst(1.4, 0.3, 1400);
  // A deeper swell under the cheer, like a stand getting to its feet.
  noiseBurst(1.8, 0.22, 700);
  tone(523, 0.5, 'triangle', 0.1, 784);
  tone(659, 0.5, 'triangle', 0.08, 988);
}

/** Two blasts: full time. */
export function soundWhistle() {
  tone(2350, 0.22, 'square', 0.1);
  setTimeout(() => tone(2350, 0.45, 'square', 0.1), 260);
}

/** One short blast: kickoff. */
export function soundWhistleShort() {
  tone(2350, 0.18, 'square', 0.1);
}

/** One short beep: a kickoff countdown tick. */
export function soundCount() {
  tone(880, 0.09, 'triangle', 0.14);
}

/** A soft click for menus. */
export function soundClick() {
  tone(880, 0.05, 'triangle', 0.08);
}
