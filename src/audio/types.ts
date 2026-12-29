export type ModCategory =
  | 'All'
  | 'Speed & Pitch'
  | 'Lo-Fi & Retro'
  | 'Space & Mood'
  | 'Heavy & Chaos';

export type VisualizerMode = 'circular' | 'bass-shake' | 'particles';

export type RepeatMode = 'off' | 'all' | 'one';

export type RetuneMode = '432' | '528';

export type ImpulseType = 'none' | 'room' | 'hall' | 'stadium' | 'mall' | 'underwater' | 'dream';

export interface ModDspParams {
  /** Playback rate multiplier (1.0 = normal) */
  playbackRate: number;
  /** Whether pitch shifts naturally with speed (false = classic slowed/nightcore pitch shift) */
  preservesPitch: boolean;
  /** Pre-gain in dB before waveshaper/filters */
  driveGainDb: number;
  /** Low-shelf filter gain (dB) around 90Hz */
  bassDb: number;
  /** Mid peaking filter gain (dB) around 1kHz */
  midDb: number;
  /** High-shelf filter gain (dB) around 6kHz */
  trebleDb: number;
  /** Low-pass cutoff frequency (Hz) */
  lowpassHz: number;
  /** High-pass cutoff frequency (Hz) */
  highpassHz: number;
  /** Band-pass focus resonance (0 = disabled, >0 = Q value for bandpass vibe) */
  lowpassQ: number;
  /** Reverb wet mix (0 to 1) */
  reverbMix: number;
  /** Which synthetic impulse response to convolve with */
  impulse: ImpulseType;
  /** Waveshaper distortion mode */
  distortionMode: 'none' | 'warm' | 'bitcrush' | 'fried' | 'overdrive';
  /** Distortion amount (0 to 1) */
  distortionAmount: number;
  /** Stereo auto-pan orbit speed in Hz (0 = disabled) */
  panRateHz: number;
  /** Stereo pan depth (0 to 1) */
  panDepth: number;
  /** Subtle analog pitch warble / wow-flutter depth (0 to 1) */
  flutterDepth: number;
  /** Rain / ambience pink-noise layer mix (0 to 1) */
  rainMix: number;
  /** Vinyl crackle layer mix (0 to 1) */
  crackleMix: number;
  /** Chopped & screwed stutter gate rate (0 = disabled) */
  chopRateHz: number;
  /** Reverse audio buffer mode */
  reverse: boolean;
  /** Optional alternate retune mode for 432Hz/528Hz preset */
  supportsRetune?: boolean;
  /** Suggested subtle EQ offset for cohesive sound (10 bands) */
  eqOffset?: number[];
}

export interface AudioModPreset {
  id: string;
  index: number;
  name: string;
  shortDesc: string;
  category: Exclude<ModCategory, 'All'>;
  accent: string;
  params: ModDspParams;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: number[]; // 10 bands in dB [-12, 12]
  isCustom?: boolean;
}

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  sizeBytes: number;
  mimeType: string;
  source: 'builtin' | 'local' | 'folder';
  addedAt: number;
  /** Optional built-in synth recipe id */
  builtinKey?: 'midnight' | 'velvet' | 'horizon';
  /** Format label e.g. FLAC, MP3, WAV, SYNTH */
  formatLabel: string;
  /** Optional subfolder path inside selected music folder */
  subfolder?: string;
}

export interface LinkedFolderInfo {
  name: string;
  trackCount: number;
  totalBytes: number;
  /** persistent = FileSystemDirectoryHandle in IndexedDB, session = webkitdirectory FileList */
  mode: 'persistent' | 'session';
  /** True when persisted handle needs one click to re-grant read permission after reload */
  needsPermission: boolean;
}

export interface VisualizerSettings {
  mode: VisualizerMode;
  sensitivity: number; // 0.5 to 2.0
  bassShake: boolean;
  shakeStrength: number; // 0 to 1
  ecoMode: boolean;
}

export interface EngineTelemetry {
  sampleRate: number;
  fftSize: number;
  bufferMode: 'Streamed' | 'Reversed PCM';
  objectUrlsActive: number;
  reversedBufferMB: number;
  jsHeapMB: number | null;
}

export type ActiveTab = 'stage' | 'mods' | 'eq' | 'library';
