import { useEffect, useRef } from 'react';
import { AetherAudioEngine } from '../audio/audioEngine';
import { VisualizerSettings } from '../audio/types';

interface VisualizerCanvasProps {
  engine: AetherAudioEngine | null;
  settings: VisualizerSettings;
  accentColor: string;
  isPlaying: boolean;
  trackTitle: string;
  modName: string;
}

const MAX_PARTICLES = 160;

// Convert hex (#22D3EE) to RGB components once per accent change
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [34, 211, 238];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function VisualizerCanvas({
  engine,
  settings,
  accentColor,
  isPlaying,
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Store changing props in refs so the RAF loop never tears down or re-creates canvas
  const settingsRef = useRef(settings);
  const accentRef = useRef<[number, number, number]>(hexToRgb(accentColor));
  const playingRef = useRef(isPlaying);
  const engineRef = useRef(engine);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    accentRef.current = hexToRgb(accentColor);
  }, [accentColor]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Flat typed-array particle pool — zero GC allocations per frame
    const pX = new Float32Array(MAX_PARTICLES);
    const pY = new Float32Array(MAX_PARTICLES);
    const pVx = new Float32Array(MAX_PARTICLES);
    const pVy = new Float32Array(MAX_PARTICLES);
    const pSize = new Float32Array(MAX_PARTICLES);
    const pAlpha = new Float32Array(MAX_PARTICLES);
    const pSeed = new Float32Array(MAX_PARTICLES);

    // Flat shockwave pool (up to 6 concentric bass rings)
    const MAX_RINGS = 6;
    const ringRadius = new Float32Array(MAX_RINGS);
    const ringAlpha = new Float32Array(MAX_RINGS);
    let ringCursor = 0;

    // Smoothed bar values to avoid jitter
    const smoothBars = new Float32Array(96);
    const emptyFreq = new Uint8Array(64);
    const emptyTime = new Uint8Array(64).fill(128);

    let width = 1;
    let height = 1;
    let dpr = 1;
    let initialized = false;
    let phase = 0;
    let lastFrameTime = 0;
    let smoothBass = 0;
    let prevBass = 0;
    let shakeMag = 0;
    let shakeX = 0;
    let shakeY = 0;
    let rafId = 0;
    let disposed = false;

    const seedParticles = () => {
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const angle = (i / MAX_PARTICLES) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 40 + Math.random() * Math.min(width, height) * 0.42;
        pX[i] = width * 0.5 + Math.cos(angle) * dist;
        pY[i] = height * 0.5 + Math.sin(angle) * dist;
        pVx[i] = Math.cos(angle) * (8 + Math.random() * 20);
        pVy[i] = Math.sin(angle) * (8 + Math.random() * 20);
        pSize[i] = 1.2 + Math.random() * 2.2;
        pAlpha[i] = 0.25 + Math.random() * 0.55;
        pSeed[i] = Math.random();
      }
      initialized = true;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(120, rect.width);
      height = Math.max(120, rect.height);
      const maxDpr = settingsRef.current.ecoMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      dpr = maxDpr;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!initialized) {
        seedParticles();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const drawGridBackground = (cx: number, cy: number, maxR: number, eco: boolean) => {
      if (eco) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;

      // Subtle concentric radar rings
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * (0.42 + i * 0.24), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Precision crosshairs
      ctx.beginPath();
      ctx.moveTo(cx - maxR * 1.15, cy);
      ctx.lineTo(cx - maxR * 0.34, cy);
      ctx.moveTo(cx + maxR * 0.34, cy);
      ctx.lineTo(cx + maxR * 1.15, cy);
      ctx.moveTo(cx, cy - maxR * 1.15);
      ctx.lineTo(cx, cy - maxR * 0.34);
      ctx.moveTo(cx, cy + maxR * 0.34);
      ctx.lineTo(cx, cy + maxR * 1.15);
      ctx.stroke();
      ctx.restore();
    };

    const drawCircularSpectrum = (
      cx: number,
      cy: number,
      baseR: number,
      freqData: Uint8Array,
      timeData: Uint8Array,
      bass: number,
      mid: number,
      sens: number,
      eco: boolean,
      r: number,
      g: number,
      b: number
    ) => {
      const barCount = eco ? 48 : 84;
      const maxBarLen = baseR * 0.72;
      const radius = baseR * (0.94 + bass * 0.14 * sens);

      // Soft radial core glow (single cheap gradient)
      const grad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.55);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.08 + bass * 0.18})`);
      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${0.03 + mid * 0.06})`);
      grad.addColorStop(1, 'rgba(7, 9, 14, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // Inner structural ring
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.36)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
      ctx.stroke();

      // Outer faint tick ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + maxBarLen * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      // Spectrum bars (4-fold harmonic radial mapping so bass/mids/highs bloom 360°)
      const maxBin = Math.max(24, Math.floor(freqData.length * 0.52));
      ctx.lineCap = 'round';
      for (let i = 0; i < barCount; i++) {
        const half = barCount / 2;
        const mirrorPos = i < half ? i / half : (barCount - 1 - i) / half;
        // Fold logarithmically across low→mid→high for lush balanced symmetry
        const folded = Math.pow(mirrorPos, 1.35);
        const binIdx = Math.min(freqData.length - 1, Math.floor(folded * maxBin * 0.72));
        const neighbor = freqData[Math.min(freqData.length - 1, binIdx + 1)];
        const raw = (freqData[binIdx] * 0.7 + neighbor * 0.3) / 255;
        // Blend subtle low-end harmonic pulse into outer bars so quiet highs stay alive
        const harmonic = playingRef.current ? bass * 0.22 * (1 - mirrorPos * 0.4) : 0;
        const idleBreath = playingRef.current
          ? 0.05
          : 0.045 + 0.035 * Math.sin(phase * 1.4 + i * 0.22);
        const gainBoost = 0.85 + mirrorPos * 0.65;
        const target = Math.min(1, Math.max(idleBreath, (raw * gainBoost + harmonic) * sens));
        smoothBars[i] += (target - smoothBars[i]) * (playingRef.current ? 0.34 : 0.14);

        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const len = Math.max(3, smoothBars[i] * maxBarLen);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const x1 = cx + cos * radius;
        const y1 = cy + sin * radius;
        const x2 = cx + cos * (radius + len);
        const y2 = cy + sin * (radius + len);

        const energy = smoothBars[i];
        const useAmber = energy > 0.72;
        ctx.strokeStyle = useAmber
          ? `rgba(245, 158, 11, ${0.65 + energy * 0.35})`
          : `rgba(${r}, ${g}, ${b}, ${0.35 + energy * 0.65})`;
        ctx.lineWidth = eco ? 3.2 : 2.6;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Subtle inner reflection tick
        if (!eco && i % 2 === 0 && energy > 0.15) {
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.15 + energy * 0.25})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx + cos * (radius - 6), cy + sin * (radius - 6));
          ctx.lineTo(cx + cos * (radius - 6 - len * 0.22), cy + sin * (radius - 6 - len * 0.22));
          ctx.stroke();
        }
      }

      // Inner oscillating waveform ring
      ctx.beginPath();
      const wavePoints = eco ? 48 : 72;
      for (let i = 0; i <= wavePoints; i++) {
        const idx = Math.floor(((i % wavePoints) / wavePoints) * timeData.length);
        const sample = playingRef.current ? (timeData[idx] - 128) / 128 : Math.sin(phase * 2 + i * 0.35) * 0.08;
        const wr = radius * 0.66 + sample * baseR * 0.22 * sens;
        const angle = (i / wavePoints) * Math.PI * 2;
        const wx = cx + Math.cos(angle) * wr;
        const wy = cy + Math.sin(angle) * wr;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(241, 245, 249, ${playingRef.current ? 0.45 + bass * 0.4 : 0.24})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Rotating precision degree ticks around center core
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase * 0.18);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.28)`;
      ctx.lineWidth = 1;
      const ticks = 24;
      for (let t = 0; t < ticks; t++) {
        const a = (t / ticks) * Math.PI * 2;
        const rIn = radius * 0.48;
        const rOut = rIn + (t % 6 === 0 ? 10 : 4);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawBassShakeMode = (
      cx: number,
      cy: number,
      baseR: number,
      freqData: Uint8Array,
      timeData: Uint8Array,
      bass: number,
      sens: number,
      dt: number,
      r: number,
      g: number,
      b: number
    ) => {
      // Spawn concentric shockwave ring on bass kick transient
      if (playingRef.current && bass - prevBass > 0.08 && bass > 0.28) {
        ringRadius[ringCursor] = baseR * 0.55;
        ringAlpha[ringCursor] = Math.min(0.85, bass * 1.1);
        ringCursor = (ringCursor + 1) % MAX_RINGS;
      }

      // Draw & update shockwaves
      for (let i = 0; i < MAX_RINGS; i++) {
        if (ringAlpha[i] <= 0.01) continue;
        ringRadius[i] += dt * baseR * (1.8 + bass * 1.6);
        ringAlpha[i] *= Math.pow(0.18, dt);

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${ringAlpha[i]})`;
        ctx.lineWidth = 1.5 + ringAlpha[i] * 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius[i], 0, Math.PI * 2);
        ctx.stroke();
      }

      // Nested rotating bass-reactive polygons (hex + octagon)
      const scale = 1 + bass * 0.34 * sens;
      const drawPoly = (sides: number, rad: number, rot: number, stroke: string, lw: number) => {
        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
          const a = rot + (i / sides) * Math.PI * 2;
          const x = cx + Math.cos(a) * rad;
          const y = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      };

      drawPoly(6, baseR * 0.85 * scale, phase * 0.28, `rgba(${r}, ${g}, ${b}, ${0.55 + bass * 0.4})`, 2.2);
      drawPoly(6, baseR * 1.18 * (0.95 + bass * 0.22 * sens), -phase * 0.16, 'rgba(245, 158, 11, 0.32)', 1.2);
      drawPoly(8, baseR * 0.54 * (0.95 + bass * 0.42 * sens), phase * 0.42, `rgba(241, 245, 249, ${0.4 + bass * 0.5})`, 1.8);

      // Horizontal bass energy waveform ribbon
      ctx.beginPath();
      const span = Math.min(width * 0.82, baseR * 3.1);
      const xStart = cx - span * 0.5;
      const samples = 80;
      for (let i = 0; i < samples; i++) {
        const idx = Math.floor((i / samples) * timeData.length);
        const val = playingRef.current
          ? (timeData[idx] - 128) / 128
          : Math.sin(phase * 1.8 + i * 0.25) * 0.08;
        const env = Math.sin((i / (samples - 1)) * Math.PI); // taper ends cleanly
        const x = xStart + (i / (samples - 1)) * span;
        const y = cy + val * baseR * 0.65 * sens * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Vertical mirrored flank bars
      const flankBars = 24;
      const barSpan = baseR * 1.9;
      for (let i = 0; i < flankBars; i++) {
        const bin = Math.floor((i / flankBars) * freqData.length * 0.5);
        const e = Math.min(1, (freqData[bin] / 255) * sens);
        const h = Math.max(2, e * baseR * 0.78);
        const y = cy - barSpan * 0.5 + (i / (flankBars - 1)) * barSpan;
        ctx.fillStyle = e > 0.7 ? 'rgba(245, 158, 11, 0.75)' : `rgba(${r}, ${g}, ${b}, ${0.28 + e * 0.55})`;
        ctx.fillRect(cx - baseR * 1.55 - h * 0.4, y - 1.5, h * 0.4 + 3, 3);
        ctx.fillRect(cx + baseR * 1.55 - 3, y - 1.5, h * 0.4 + 3, 3);
      }
    };

    const drawParticleSystem = (
      cx: number,
      cy: number,
      baseR: number,
      bass: number,
      mid: number,
      treble: number,
      sens: number,
      dt: number,
      eco: boolean,
      r: number,
      g: number,
      b: number
    ) => {
      const count = eco ? 68 : MAX_PARTICLES;
      const speedBoost = 1 + (bass * 3.8 + mid * 1.2) * sens;

      // Central harmonic halo
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseR * (1.2 + bass * 0.6));
      halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.14 + bass * 0.25})`);
      halo.addColorStop(0.5, `rgba(245, 158, 11, ${0.03 + treble * 0.08})`);
      halo.addColorStop(1, 'rgba(7, 9, 14, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.2 + bass * 0.6), 0, Math.PI * 2);
      ctx.fill();

      // Update particles
      for (let i = 0; i < count; i++) {
        pX[i] += pVx[i] * dt * (playingRef.current ? speedBoost : 0.45);
        pY[i] += pVy[i] * dt * (playingRef.current ? speedBoost : 0.45);

        // Gentle orbital swirl force
        const dx = pX[i] - cx;
        const dy = pY[i] - cy;
        const dist = Math.hypot(dx, dy) + 0.001;
        pVx[i] += (-dy / dist) * 18 * dt;
        pVy[i] += (dx / dist) * 18 * dt;

        // Bass kick radial push
        if (playingRef.current && bass > 0.32) {
          pVx[i] += (dx / dist) * bass * 120 * sens * dt;
          pVy[i] += (dy / dist) * bass * 120 * sens * dt;
        }

        // Mild drag
        const drag = Math.pow(0.45, dt);
        pVx[i] *= drag;
        pVy[i] *= drag;

        // Recycle out-of-bounds particles smoothly near center
        if (pX[i] < -20 || pX[i] > width + 20 || pY[i] < -20 || pY[i] > height + 20) {
          const a = Math.random() * Math.PI * 2;
          const rad = 16 + Math.random() * baseR * 0.38;
          pX[i] = cx + Math.cos(a) * rad;
          pY[i] = cy + Math.sin(a) * rad;
          pVx[i] = Math.cos(a) * (15 + Math.random() * 25);
          pVy[i] = Math.sin(a) * (15 + Math.random() * 25);
        }
      }

      // Subtle constellation links (skip in eco mode to save CPU)
      if (!eco) {
        const linkDist = 68 + bass * 26;
        const linkDistSq = linkDist * linkDist;
        ctx.lineWidth = 0.8;
        for (let i = 0; i < count; i += 2) {
          for (let j = i + 2; j < count; j += 2) {
            const dx = pX[i] - pX[j];
            const dy = pY[i] - pY[j];
            const dSq = dx * dx + dy * dy;
            if (dSq < linkDistSq) {
              const alpha = (1 - dSq / linkDistSq) * (0.14 + bass * 0.22);
              ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
              ctx.beginPath();
              ctx.moveTo(pX[i], pY[i]);
              ctx.lineTo(pX[j], pY[j]);
              ctx.stroke();
            }
          }
        }
      }

      // Render particles
      for (let i = 0; i < count; i++) {
        const sz = pSize[i] * (1 + bass * 1.1 * sens);
        const warm = pSeed[i] > 0.82 && treble > 0.2;
        ctx.fillStyle = warm
          ? `rgba(245, 158, 11, ${Math.min(1, pAlpha[i] + treble * 0.4)})`
          : `rgba(${r}, ${g}, ${b}, ${Math.min(1, pAlpha[i] + bass * 0.35)})`;
        ctx.beginPath();
        ctx.arc(pX[i], pY[i], sz, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const renderFrame = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(renderFrame);

      if (document.hidden) return;

      const s = settingsRef.current;
      // Smooth efficiency-tuned cadence: ~40fps active, ~30fps Eco, ~20fps calm idle
      const minInterval = s.ecoMode ? 33 : playingRef.current ? 24 : 50;
      if (now - lastFrameTime < minInterval) return;

      const rawDt = lastFrameTime ? (now - lastFrameTime) / 1000 : 0.024;
      const dt = Math.min(rawDt, 0.05);
      lastFrameTime = now;
      phase += dt * (playingRef.current ? 1.15 : 0.45);

      const frame = engineRef.current?.getEnergyMetrics();
      const freqData = frame?.freqData ?? emptyFreq;
      const timeData = frame?.timeData ?? emptyTime;
      const rawBass = frame?.bass ?? 0;
      const mid = frame?.mid ?? 0;
      const treble = frame?.treble ?? 0;

      smoothBass += (rawBass - smoothBass) * 0.28;
      const [r, g, b] = accentRef.current;

      // Update bass shake impulse (always active in 'bass-shake' mode or when toggled on)
      if (playingRef.current && s.bassShake && smoothBass > 0.26) {
        const kick = Math.max(0, smoothBass - prevBass);
        const impulse = (kick * 28 + (smoothBass - 0.26) * 14) * s.shakeStrength * (s.mode === 'bass-shake' ? 1.35 : 0.65);
        shakeMag = Math.max(shakeMag, Math.min(18, impulse));
      }
      shakeMag *= Math.pow(0.015, dt);
      shakeX = (Math.random() * 2 - 1) * shakeMag;
      shakeY = (Math.random() * 2 - 1) * shakeMag;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(shakeX, shakeY);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseR = Math.min(width, height) * 0.26;

      drawGridBackground(cx, cy, baseR * 1.45, s.ecoMode);

      if (s.mode === 'circular') {
        drawCircularSpectrum(
          cx,
          cy,
          baseR,
          freqData,
          timeData,
          smoothBass,
          mid,
          s.sensitivity,
          s.ecoMode,
          r,
          g,
          b
        );
      } else if (s.mode === 'bass-shake') {
        drawBassShakeMode(cx, cy, baseR, freqData, timeData, smoothBass, s.sensitivity, dt, r, g, b);
      } else {
        drawParticleSystem(cx, cy, baseR, smoothBass, mid, treble, s.sensitivity, dt, s.ecoMode, r, g, b);
      }

      ctx.restore();
      prevBass = smoothBass;
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Dynamically sync DPR when eco mode toggles
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const rect = container.getBoundingClientRect();
    const dpr = settings.ecoMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(120, Math.floor(rect.width * dpr));
    canvas.height = Math.max(120, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [settings.ecoMode]);

  return (
    <div
      ref={containerRef}
      data-testid="visualizer-container"
      className="relative w-full h-full min-h-[280px] select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        data-testid="visualizer-canvas"
        aria-label={`Live ${settings.mode} audio visualizer`}
        className="w-full h-full block"
      />
    </div>
  );
}
