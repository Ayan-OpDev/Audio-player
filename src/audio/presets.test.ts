import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_MODS,
  EQ_FREQUENCIES,
  FACTORY_EQ_PRESETS,
  NORMAL_MOD,
  clampEqGain,
  computeCompositeEqResponse,
  computeModEffectiveRate,
  createDistortionCurve,
  extractTrackMetadataFromFilename,
  filterMods,
  formatBytes,
  formatTime,
  getRetuneCents,
  getRetuneRatio,
} from './presets';

test('contains all 25 requested aesthetic audio mods with unique IDs and indexes', () => {
  assert.equal(AUDIO_MODS.length, 25);
  const ids = new Set(AUDIO_MODS.map((m) => m.id));
  const indexes = new Set(AUDIO_MODS.map((m) => m.index));
  assert.equal(ids.size, 25);
  assert.equal(indexes.size, 25);

  const expectedNames = [
    'Slowed + Reverb',
    'Sped Up',
    'Nightcore',
    'Daycore (Anti-Nightcore)',
    'Slowed + Pitched Down',
    'VHS / Cassette',
    'Vaporwave',
    'Lo-Fi',
    'Bitcrushed / 8-Bit',
    'Gramophone / Vintage Radio',
    'Burnt / Deep-Fried',
    'Bass Boosted',
    'Phonk / Drift',
    'Doomer / Post-Punk',
    'Muffled (Playing in Another Room)',
    'Underwater',
    '8D Audio',
    'Live Concert / Stadium',
    'Chopped and Screwed (Slushed)',
    '432 Hz / 528 Hz Retuned',
    'Mallsoft',
    'Hypnagogic / Dreamcore',
    'Ear-Rape / Overdriven',
    'Reverse / Backwards',
    'Rain / Ambience Layered',
  ];

  expectedNames.forEach((name, idx) => {
    assert.equal(AUDIO_MODS[idx].name, name);
    assert.equal(AUDIO_MODS[idx].index, idx + 1);
  });
});

test('all audio mods have safe, bounded DSP parameters', () => {
  for (const mod of [NORMAL_MOD, ...AUDIO_MODS]) {
    assert.ok(mod.params.playbackRate >= 0.5 && mod.params.playbackRate <= 1.8);
    assert.ok(mod.params.reverbMix >= 0 && mod.params.reverbMix <= 1);
    assert.ok(mod.params.rainMix >= 0 && mod.params.rainMix <= 1);
    assert.ok(mod.params.lowpassHz >= 200 && mod.params.lowpassHz <= 20000);
    assert.ok(mod.params.highpassHz >= 20 && mod.params.highpassHz <= 2000);
  }
});

test('factory EQ presets have 10 valid bands within [-12, 12] dB', () => {
  assert.equal(EQ_FREQUENCIES.length, 10);
  for (const preset of FACTORY_EQ_PRESETS) {
    assert.equal(preset.gains.length, 10);
    for (const gain of preset.gains) {
      assert.ok(gain >= -12 && gain <= 12);
    }
  }
});

test('432Hz and 528Hz retune pitch ratios and cent offsets are accurate', () => {
  assert.ok(Math.abs(getRetuneRatio('432') - 432 / 440) < 1e-6);
  assert.ok(Math.abs(getRetuneRatio('528') - 528 / 440) < 1e-6);
  assert.ok(getRetuneCents('432') < -31 && getRetuneCents('432') > -32);
  assert.ok(getRetuneCents('528') > 315 && getRetuneCents('528') < 316);
});

test('computeModEffectiveRate respects intensity scaling and manual override', () => {
  const slowed = AUDIO_MODS[0]; // 0.84
  assert.equal(computeModEffectiveRate(slowed, 0, null, '432'), 1.0);
  assert.ok(Math.abs(computeModEffectiveRate(slowed, 1, null, '432') - 0.84) < 1e-6);
  assert.equal(computeModEffectiveRate(slowed, 1, 1.35, '432'), 1.35);
  assert.equal(computeModEffectiveRate(slowed, 1, 9.0, '432'), 2.0);
});

test('filterMods filters accurately by category and search query', () => {
  assert.equal(filterMods(AUDIO_MODS, 'All', '').length, 25);
  assert.equal(filterMods(AUDIO_MODS, 'All', '8D Audio').length, 1);
  assert.equal(filterMods(AUDIO_MODS, 'All', 'rain').length, 1);
  const spaceMods = filterMods(AUDIO_MODS, 'Space & Mood', '');
  assert.ok(spaceMods.length >= 6);
  assert.ok(spaceMods.every((m) => m.category === 'Space & Mood'));
});

test('computeCompositeEqResponse returns bounded curve points', () => {
  const flat = computeCompositeEqResponse(Array(10).fill(0), 32);
  assert.equal(flat.length, 32);
  assert.ok(flat.every((p) => p.db === 0));

  const boosted = computeCompositeEqResponse([12, 12, 0, 0, 0, 0, 0, 0, 0, 0], 32);
  assert.ok(boosted[0].db > 6);
  assert.ok(boosted.every((p) => p.db >= -15 && p.db <= 15));
});

test('formatTime, formatBytes, clampEqGain, and filename metadata parser work properly', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(125.9), '2:05');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatBytes(512), '1 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.0 MB');
  assert.equal(clampEqGain(18), 12);
  assert.equal(clampEqGain(-14), -12);
  assert.equal(clampEqGain(3.26), 3.5);

  const meta = extractTrackMetadataFromFilename('Midnight_City - Synth_Wave.flac');
  assert.equal(meta.artist, 'Midnight City');
  assert.equal(meta.title, 'Synth Wave');
  assert.equal(meta.formatLabel, 'FLAC');
});

test('distortion curve generators produce finite normalized curves', () => {
  for (const mode of ['warm', 'bitcrush', 'fried', 'overdrive'] as const) {
    const curve = createDistortionCurve(mode, 0.75);
    assert.equal(curve.length, 2048);
    assert.ok(curve.every((v) => Number.isFinite(v) && v >= -1.01 && v <= 1.01));
  }
});
