/**
 * Ultra-lightweight offline PCM WAV synthesizer for the 3 built-in tracks.
 * Generates pleasant, bass-rich stereo music entirely client-side with zero
 * network requests and tiny RAM footprint (22.05 kHz 16-bit WAV, cached only
 * while active or quickly regenerated on demand).
 */

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function encodeWavStereo(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

interface SynthRecipe {
  duration: number;
  bpm: number;
  chords: number[][]; // midi notes per bar
  bassNotes: number[]; // midi root per bar
  arpPattern: number[]; // chord index pattern
  bright: number;
  kickDrive: number;
}

const RECIPES: Record<'midnight' | 'velvet' | 'horizon', SynthRecipe> = {
  midnight: {
    duration: 48,
    bpm: 108,
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [50, 53, 57, 60], // Dm7
      [52, 55, 59, 62], // Em7
    ],
    bassNotes: [33, 29, 26, 28],
    arpPattern: [0, 1, 2, 3, 2, 1, 3, 2],
    bright: 0.9,
    kickDrive: 0.95,
  },
  velvet: {
    duration: 44,
    bpm: 92,
    chords: [
      [55, 58, 62, 65], // Gm7
      [51, 55, 58, 62], // Ebmaj7
      [48, 51, 55, 58], // Cm7
      [50, 53, 57, 62], // Dm7sus
    ],
    bassNotes: [31, 27, 24, 26],
    arpPattern: [0, 2, 1, 3, 2, 0, 3, 1],
    bright: 0.65,
    kickDrive: 1.05,
  },
  horizon: {
    duration: 52,
    bpm: 118,
    chords: [
      [52, 56, 59, 63], // Emaj7
      [49, 52, 56, 59], // C#m7
      [45, 49, 52, 56], // Amaj7
      [47, 51, 54, 59], // Bsus
    ],
    bassNotes: [28, 37, 33, 35],
    arpPattern: [0, 1, 2, 3, 2, 3, 1, 2],
    bright: 1.1,
    kickDrive: 0.88,
  },
};

export function synthesizeDemoTrackBlob(key: 'midnight' | 'velvet' | 'horizon'): Blob {
  const sampleRate = 22050;
  const recipe = RECIPES[key];
  const totalSamples = Math.floor(recipe.duration * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const beatSec = 60 / recipe.bpm;
  const barSec = beatSec * 4;
  const stepSec = beatSec / 2;

  // Deterministic pseudo-random noise for hats/snare
  let seed = key === 'midnight' ? 1337 : key === 'velvet' ? 4242 : 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };

  let prevLpL = 0;
  let prevLpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % recipe.chords.length;
    const barTime = t % barSec;
    const beatIdx = Math.floor(t / beatSec) % 4;
    const beatTime = t % beatSec;
    const stepIdx = Math.floor(t / stepSec);
    const stepTime = t % stepSec;

    // Gentle intro/outro fade so loops sound polished
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, (recipe.duration - t) / 2.2);
    const masterEnv = fadeIn * fadeOut;

    // Sidechain pump synced to quarter-note kick
    const sidechain = 0.45 + 0.55 * (1 - Math.exp(-beatTime * 9));

    // Warm detuned stereo pad chord
    const chord = recipe.chords[barIdx];
    const padFade = Math.min(1, barTime / 0.35) * Math.min(1, (barSec - barTime) / 0.25 + 0.35);
    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = midiToHz(chord[c]);
      const detune = (c % 2 === 0 ? 1 : -1) * 0.0028;
      padL += Math.sin(2 * Math.PI * f * (1 - detune) * t);
      padR += Math.sin(2 * Math.PI * f * (1 + detune) * t);
      // Soft second harmonic for richness
      padL += 0.22 * Math.sin(4 * Math.PI * f * t + c);
      padR += 0.22 * Math.sin(4 * Math.PI * f * t - c);
    }
    padL *= 0.075 * padFade * sidechain;
    padR *= 0.075 * padFade * sidechain;

    // Deep sub-bass groove
    const bassFreq = midiToHz(recipe.bassNotes[barIdx]);
    const bassEnv = 0.6 + 0.4 * Math.exp(-stepTime * 5.2);
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.8 +
        Math.sin(4 * Math.PI * bassFreq * t) * 0.22) *
      0.34 *
      bassEnv *
      sidechain;

    // Crystalline stereo arpeggio
    const arpDegree = recipe.arpPattern[stepIdx % recipe.arpPattern.length];
    const arpMidi = chord[arpDegree % chord.length] + 12;
    const arpFreq = midiToHz(arpMidi);
    const arpEnv = Math.exp(-stepTime * 6.8) * (t > 2.5 ? 1 : t / 2.5);
    const arpRaw =
      Math.sin(2 * Math.PI * arpFreq * t) * 0.7 +
      Math.sin(6 * Math.PI * arpFreq * t) * 0.14 * recipe.bright;
    const arpPan = 0.5 + 0.38 * Math.sin(stepIdx * 0.9);
    const arpL = arpRaw * arpEnv * 0.16 * (1 - arpPan);
    const arpR = arpRaw * arpEnv * 0.16 * arpPan;

    // Punchy electronic kick drum
    let kick = 0;
    if (t > 1.8) {
      const kickPitch = 44 + 135 * Math.exp(-beatTime * 34);
      const kickEnv = Math.exp(-beatTime * 11.5);
      kick = Math.tanh(Math.sin(2 * Math.PI * kickPitch * beatTime) * 1.4) * kickEnv * 0.42 * recipe.kickDrive;
    }

    // Crisp off-beat hi-hat shimmer
    const isHatStep = stepIdx % 2 === 1;
    const hatEnv = isHatStep && t > 3.5 ? Math.exp(-stepTime * 28) : 0;
    const hat = rand() * hatEnv * 0.08 * recipe.bright;

    // Soft snare/clap on beats 2 & 4
    let clap = 0;
    if (t > 5.0 && (beatIdx === 1 || beatIdx === 3)) {
      const clapEnv = Math.exp(-beatTime * 18);
      clap = (rand() * 0.75 + Math.sin(2 * Math.PI * 190 * beatTime) * 0.25) * clapEnv * 0.13;
    }

    // Combine & gentle one-pole lowpass to smooth digital edge
    const rawL = (padL + bass + arpL + kick + hat * 1.1 + clap * 0.95) * masterEnv;
    const rawR = (padR + bass + arpR + kick + hat * 0.85 + clap * 1.05) * masterEnv;

    const alpha = 0.42 + 0.22 * recipe.bright;
    prevLpL += alpha * (rawL - prevLpL);
    prevLpR += alpha * (rawR - prevLpR);

    left[i] = Math.tanh(prevLpL * 1.05);
    right[i] = Math.tanh(prevLpR * 1.05);
  }

  return encodeWavStereo(left, right, sampleRate);
}
