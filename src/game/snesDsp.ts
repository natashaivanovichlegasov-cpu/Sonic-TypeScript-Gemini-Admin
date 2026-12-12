/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Super Nintendo S-SMP / S-DSP (SPC700) Inspired MIDI Synthesizer Engine
 *
 * Emulates the signature hardware characteristics of SNES game soundtracks:
 * 1. BRR-style Gaussian-smoothed Fourier wavetables (PeriodicWave bank) across 24 instrument presets
 * 2. Authentic 2-operator FM chimes/bells/tines & formant-filtered choir/brass/strings
 * 3. Delayed LFO vibrato (triggered organically + MIDI CC 1 Modulation)
 * 4. Stereo cross-feedback FIR-style S-DSP Echo Delay matrix + subtle analog DAC warmth
 * 5. Multi-partial SPC700-style Channel 9 percussion synthesis (kick, gated snare, clap, metallic hats/cymbals, bongos, cowbell)
 */

export type SnesEchoMode = 'off' | 'classic' | 'cavern' | 'orchestral';

export type SnesInstrumentPreset =
  | 'grand_piano'
  | 'honky_tonk_piano'
  | 'electric_piano'
  | 'harpsichord_clav'
  | 'music_box'
  | 'chromatic_bell'
  | 'marimba_xylophone'
  | 'tubular_bells'
  | 'drawbar_organ'
  | 'accordion_bandoneon'
  | 'nylon_guitar'
  | 'acoustic_guitar'
  | 'clean_guitar'
  | 'muted_guitar'
  | 'overdrive_guitar'
  | 'acoustic_upright_bass'
  | 'finger_bass'
  | 'fretless_bass'
  | 'slap_bass'
  | 'synth_bass'
  | 'violin_solo'
  | 'cello_contrabass'
  | 'strings_ensemble'
  | 'pizzicato'
  | 'orchestral_harp'
  | 'timpani'
  | 'choir_pad'
  | 'orchestra_hit'
  | 'trumpet_horn'
  | 'tuba_low_brass'
  | 'brass_section'
  | 'synth_brass'
  | 'sax_reed'
  | 'oboe_clarinet'
  | 'flute_ocarina'
  | 'pan_flute_whistle'
  | 'pulse_lead_25'
  | 'pulse_lead_12'
  | 'saw_lead'
  | 'fantasia_pad'
  | 'warm_pad'
  | 'crystal_celesta'
  | 'sitar_koto'
  | 'ethnic_pluck'
  | 'bagpipe_folk'
  | 'steel_perc'
  | 'taiko_melodic_drum'
  | 'fx_synth';

export type SnesWavetableId =
  | 'pulse50'
  | 'pulse25'
  | 'pulse12'
  | 'warmSaw'
  | 'snesPiano'
  | 'snesHarpsi'
  | 'snesOrgan'
  | 'snesGuitar'
  | 'snesBass'
  | 'snesStrings'
  | 'snesBrass'
  | 'snesReed'
  | 'snesFlute'
  | 'snesChoir'
  | 'snesEthnic'
  | 'metallicHat'
  | 'snesMarimba'
  | 'snesAccordion'
  | 'snesSoloViolin'
  | 'snesCello'
  | 'snesTrumpet'
  | 'snesClarinet'
  | 'snesWarmPad'
  | 'snesSitar';

export interface SnesInstrumentSpec {
  preset: SnesInstrumentPreset;
  waveId: SnesWavetableId;
  subWaveId?: SnesWavetableId;
  baseAmp: number;
  attackSec: number;
  decaySec: number;
  sustainLevel: number;
  releaseSec: number;
  filterMult: number;
  filterMinHz: number;
  filterMaxHz: number;
  filterQ: number;
  filterDecayMult: number;
  detuneCents: number;
  subMix: number;
  subOctaveMult: number;
  echoSend: number;
  vibratoDepthCents: number;
  vibratoDelaySec: number;
  vibratoRateHz: number;
  fmRatio?: number;
  fmIndexHz?: number;
  fmDecaySec?: number;
  fmShimmerRatio?: number;
  fmShimmerIndexHz?: number;
  breathNoiseAmp?: number;
  attackClickAmp?: number;
  attackClickHz?: number;
  harmonicFifthMix?: number;
  pitchScoopCents?: number;
  overdrive?: boolean;
  pitchDropRatio?: number;
  pitchDropSec?: number;
  chorusSend?: number;
  stereoWidth?: number;
  subWeight?: number;
  formantHz?: number;
}

export type SnesInstrumentCategory =
  | 'teclas'
  | 'cordas'
  | 'metais_sopros'
  | 'guitarras_baixos'
  | 'sintetizador'
  | 'etnico_perc';

export interface SnesInstrumentCatalogEntry {
  preset: SnesInstrumentPreset;
  label: string;
  category: SnesInstrumentCategory;
  gmProgram: number;
  role: 0 | 1 | 2;
  color: string;
}

export const SNES_INSTRUMENT_CATALOG: readonly SnesInstrumentCatalogEntry[] = [
  { preset: 'grand_piano', label: 'Piano de Cauda', category: 'teclas', gmProgram: 0, role: 2, color: '#f59e0b' },
  { preset: 'honky_tonk_piano', label: 'Piano Honky-Tonk', category: 'teclas', gmProgram: 3, role: 2, color: '#fbbf24' },
  { preset: 'electric_piano', label: 'Piano Elétrico FM', category: 'teclas', gmProgram: 4, role: 2, color: '#fde047' },
  { preset: 'harpsichord_clav', label: 'Cravo / Clavinova', category: 'teclas', gmProgram: 6, role: 2, color: '#d97706' },
  { preset: 'music_box', label: 'Caixa de Música / Celesta', category: 'teclas', gmProgram: 10, role: 0, color: '#fef08a' },
  { preset: 'chromatic_bell', label: 'Vibrafone / Sinos', category: 'teclas', gmProgram: 11, role: 0, color: '#facc15' },
  { preset: 'marimba_xylophone', label: 'Marimba / Xilofone', category: 'etnico_perc', gmProgram: 12, role: 0, color: '#fb923c' },
  { preset: 'tubular_bells', label: 'Sinos Tubulares', category: 'etnico_perc', gmProgram: 14, role: 0, color: '#fcd34d' },
  { preset: 'drawbar_organ', label: 'Órgão Hammond / Litúrgico', category: 'teclas', gmProgram: 19, role: 2, color: '#eab308' },
  { preset: 'accordion_bandoneon', label: 'Acordeão / Gaita', category: 'teclas', gmProgram: 21, role: 0, color: '#fdba74' },
  { preset: 'nylon_guitar', label: 'Violão Clássico (Nylon)', category: 'guitarras_baixos', gmProgram: 24, role: 2, color: '#a3e635' },
  { preset: 'acoustic_guitar', label: 'Violão de Aço', category: 'guitarras_baixos', gmProgram: 25, role: 2, color: '#84cc16' },
  { preset: 'clean_guitar', label: 'Guitarra Limpa / Jazz', category: 'guitarras_baixos', gmProgram: 27, role: 2, color: '#4ade80' },
  { preset: 'muted_guitar', label: 'Guitarra Funk Abafada', category: 'guitarras_baixos', gmProgram: 28, role: 2, color: '#22c55e' },
  { preset: 'overdrive_guitar', label: 'Guitarra Overdrive / Rock', category: 'guitarras_baixos', gmProgram: 30, role: 0, color: '#16a34a' },
  { preset: 'acoustic_upright_bass', label: 'Contrabaixo Acústico', category: 'guitarras_baixos', gmProgram: 32, role: 1, color: '#38bdf8' },
  { preset: 'finger_bass', label: 'Baixo Dedilhado', category: 'guitarras_baixos', gmProgram: 33, role: 1, color: '#60a5fa' },
  { preset: 'fretless_bass', label: 'Baixo Fretless', category: 'guitarras_baixos', gmProgram: 35, role: 1, color: '#818cf8' },
  { preset: 'slap_bass', label: 'Baixo Slap Funk', category: 'guitarras_baixos', gmProgram: 36, role: 1, color: '#3b82f6' },
  { preset: 'synth_bass', label: 'Baixo Synth 16-Bit', category: 'guitarras_baixos', gmProgram: 38, role: 1, color: '#6366f1' },
  { preset: 'violin_solo', label: 'Violino / Viola Solo', category: 'cordas', gmProgram: 40, role: 0, color: '#22d3ee' },
  { preset: 'cello_contrabass', label: 'Violoncelo Profundo', category: 'cordas', gmProgram: 42, role: 2, color: '#06b6d4' },
  { preset: 'pizzicato', label: 'Cordas Pizzicato', category: 'cordas', gmProgram: 45, role: 2, color: '#67e8f9' },
  { preset: 'orchestral_harp', label: 'Harpa Orquestral', category: 'cordas', gmProgram: 46, role: 2, color: '#a5f3fc' },
  { preset: 'timpani', label: 'Tímpanos Sinfônicos', category: 'etnico_perc', gmProgram: 47, role: 1, color: '#f43f5e' },
  { preset: 'strings_ensemble', label: 'Ensemble de Cordas', category: 'cordas', gmProgram: 48, role: 2, color: '#0ea5e9' },
  { preset: 'choir_pad', label: 'Coro Vocal / Aah', category: 'cordas', gmProgram: 52, role: 2, color: '#c084fc' },
  { preset: 'orchestra_hit', label: 'Orchestra Hit Clássico', category: 'cordas', gmProgram: 55, role: 0, color: '#a855f7' },
  { preset: 'trumpet_horn', label: 'Trompete / Trompa Solo', category: 'metais_sopros', gmProgram: 56, role: 0, color: '#ef4444' },
  { preset: 'tuba_low_brass', label: 'Tuba / Metais Graves', category: 'metais_sopros', gmProgram: 58, role: 1, color: '#dc2626' },
  { preset: 'brass_section', label: 'Seção de Metais (Brass)', category: 'metais_sopros', gmProgram: 61, role: 0, color: '#f87171' },
  { preset: 'synth_brass', label: 'Synth Brass Retrô', category: 'metais_sopros', gmProgram: 62, role: 0, color: '#fb7185' },
  { preset: 'sax_reed', label: 'Saxofone Expressivo', category: 'metais_sopros', gmProgram: 66, role: 0, color: '#f97316' },
  { preset: 'oboe_clarinet', label: 'Oboé / Clarinete', category: 'metais_sopros', gmProgram: 68, role: 0, color: '#ea580c' },
  { preset: 'flute_ocarina', label: 'Flauta / Ocarina', category: 'metais_sopros', gmProgram: 73, role: 0, color: '#fdba74' },
  { preset: 'pan_flute_whistle', label: 'Flauta Pã / Assobio', category: 'metais_sopros', gmProgram: 75, role: 0, color: '#fed7aa' },
  { preset: 'pulse_lead_25', label: 'Lead Pulse 25%', category: 'sintetizador', gmProgram: 80, role: 0, color: '#38bdf8' },
  { preset: 'saw_lead', label: 'Lead Sawtooth', category: 'sintetizador', gmProgram: 81, role: 0, color: '#0284c7' },
  { preset: 'pulse_lead_12', label: 'Lead Calliope / Pulse 12%', category: 'sintetizador', gmProgram: 82, role: 0, color: '#7dd3fc' },
  { preset: 'fantasia_pad', label: 'Pad Fantasia FM', category: 'sintetizador', gmProgram: 88, role: 2, color: '#e879f9' },
  { preset: 'warm_pad', label: 'Warm Analog Pad', category: 'sintetizador', gmProgram: 89, role: 2, color: '#d946ef' },
  { preset: 'crystal_celesta', label: 'Cristal / Chuva Atmosfera', category: 'sintetizador', gmProgram: 96, role: 2, color: '#c4b5fd' },
  { preset: 'fx_synth', label: 'Sintetizador FX / Sci-Fi', category: 'sintetizador', gmProgram: 98, role: 2, color: '#a78bfa' },
  { preset: 'sitar_koto', label: 'Sitar / Koto Oriental', category: 'etnico_perc', gmProgram: 104, role: 0, color: '#34d399' },
  { preset: 'ethnic_pluck', label: 'Banjo / Shamisen', category: 'etnico_perc', gmProgram: 105, role: 0, color: '#10b981' },
  { preset: 'bagpipe_folk', label: 'Gaita de Fole / Rabeca', category: 'etnico_perc', gmProgram: 109, role: 0, color: '#059669' },
  { preset: 'steel_perc', label: 'Steel Drum Tropical', category: 'etnico_perc', gmProgram: 114, role: 0, color: '#2dd4bf' },
  { preset: 'taiko_melodic_drum', label: 'Taiko / Tom Melódico', category: 'etnico_perc', gmProgram: 116, role: 1, color: '#f43f5e' },
] as const;

export function getSnesInstrumentCatalogEntry(
  program: number | undefined,
  role: 0 | 1 | 2 | 3 = 0
): SnesInstrumentCatalogEntry {
  const preset = classifySnesInstrument(program, role);
  return (
    SNES_INSTRUMENT_CATALOG.find(entry => entry.preset === preset) ??
    SNES_INSTRUMENT_CATALOG[0]
  );
}

export function classifySnesInstrument(
  program: number | undefined,
  role: 0 | 1 | 2 | 3
): SnesInstrumentPreset {
  if (typeof program === 'number' && Number.isFinite(program) && program >= 0) {
    const p = Math.max(0, Math.min(127, Math.round(program)));
    if (p <= 2) return 'grand_piano';
    if (p === 3) return 'honky_tonk_piano';
    if (p <= 5) return 'electric_piano';
    if (p <= 7) return 'harpsichord_clav';
    if (p <= 10) return 'music_box';
    if (p === 11) return 'chromatic_bell';
    if (p <= 13) return 'marimba_xylophone';
    if (p === 14) return 'tubular_bells';
    if (p === 15) return 'chromatic_bell';
    if (p <= 20) return 'drawbar_organ';
    if (p <= 23) return 'accordion_bandoneon';
    if (p === 24) return 'nylon_guitar';
    if (p === 25) return 'acoustic_guitar';
    if (p <= 27) return 'clean_guitar';
    if (p === 28) return 'muted_guitar';
    if (p <= 31) return 'overdrive_guitar';
    if (p === 32) return 'acoustic_upright_bass';
    if (p <= 34) return 'finger_bass';
    if (p === 35) return 'fretless_bass';
    if (p <= 37) return 'slap_bass';
    if (p <= 39) return 'synth_bass';
    if (p <= 41) return 'violin_solo';
    if (p <= 43) return 'cello_contrabass';
    if (p === 44) return 'strings_ensemble';
    if (p === 45) return 'pizzicato';
    if (p === 46) return 'orchestral_harp';
    if (p === 47) return 'timpani';
    if (p <= 51) return 'strings_ensemble';
    if (p <= 54) return 'choir_pad';
    if (p === 55) return 'orchestra_hit';
    if (p === 56 || p === 57 || p === 60) return 'trumpet_horn';
    if (p === 58 || p === 59) return 'tuba_low_brass';
    if (p === 61) return 'brass_section';
    if (p <= 63) return 'synth_brass';
    if (p <= 67) return 'sax_reed';
    if (p <= 71) return 'oboe_clarinet';
    if (p <= 74) return 'flute_ocarina';
    if (p <= 79) return 'pan_flute_whistle';
    if (p === 80) return 'pulse_lead_25';
    if (p === 81) return 'saw_lead';
    if (p === 82 || p === 83) return 'pulse_lead_12';
    if (p <= 87) return 'saw_lead';
    if (p === 88) return 'fantasia_pad';
    if (p <= 92) return 'warm_pad';
    if (p <= 95) return 'fantasia_pad';
    if (p === 96 || p === 97 || p === 99 || p === 100) return 'crystal_celesta';
    if (p <= 103) return 'fx_synth';
    if (p === 104 || p === 107) return 'sitar_koto';
    if (p <= 106) return 'ethnic_pluck';
    if (p <= 111) return 'bagpipe_folk';
    if (p <= 114) return 'steel_perc';
    if (p <= 119) return 'taiko_melodic_drum';
    return 'fx_synth';
  }
  if (role === 1) return 'synth_bass';
  if (role === 2) return 'strings_ensemble';
  return 'pulse_lead_25';
}

export function getSnesInstrumentSpec(preset: SnesInstrumentPreset): SnesInstrumentSpec {
  switch (preset) {
    case 'grand_piano':
      return {
        preset,
        waveId: 'snesPiano',
        subWaveId: 'snesFlute',
        baseAmp: 0.22,
        attackSec: 0.004,
        decaySec: 0.52,
        sustainLevel: 0.36,
        releaseSec: 0.11,
        filterMult: 5.8,
        filterMinHz: 440,
        filterMaxHz: 8400,
        filterQ: 0.75,
        filterDecayMult: 0.36,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 2,
        echoSend: 0.44,
        chorusSend: 0.28,
        stereoWidth: 0.22,
        subWeight: 0.18,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'electric_piano':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.21,
        attackSec: 0.004,
        decaySec: 0.45,
        sustainLevel: 0.42,
        releaseSec: 0.12,
        filterMult: 5.8,
        filterMinHz: 520,
        filterMaxHz: 8000,
        filterQ: 0.65,
        filterDecayMult: 0.46,
        detuneCents: 5,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.68,
        stereoWidth: 0.42,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.2,
        fmRatio: 7,
        fmIndexHz: 460,
        fmDecaySec: 0.095,
        fmShimmerRatio: 14,
        fmShimmerIndexHz: 180,
      };
    case 'harpsichord_clav':
      return {
        preset,
        waveId: 'snesHarpsi',
        baseAmp: 0.18,
        attackSec: 0.003,
        decaySec: 0.3,
        sustainLevel: 0.25,
        releaseSec: 0.06,
        filterMult: 6.8,
        filterMinHz: 620,
        filterMaxHz: 9200,
        filterQ: 1.5,
        filterDecayMult: 0.4,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.4,
        chorusSend: 0.22,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'chromatic_bell':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.56,
        sustainLevel: 0.24,
        releaseSec: 0.14,
        filterMult: 7.5,
        filterMinHz: 720,
        filterMaxHz: 9800,
        filterQ: 0.85,
        filterDecayMult: 0.52,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 2,
        echoSend: 0.7,
        chorusSend: 0.55,
        stereoWidth: 0.38,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.6,
        fmRatio: 3.5,
        fmIndexHz: 720,
        fmDecaySec: 0.15,
        fmShimmerRatio: 7.02,
        fmShimmerIndexHz: 290,
      };
    case 'drawbar_organ':
      return {
        preset,
        waveId: 'snesOrgan',
        subWaveId: 'pulse50',
        baseAmp: 0.17,
        attackSec: 0.007,
        decaySec: 0.12,
        sustainLevel: 0.86,
        releaseSec: 0.06,
        filterMult: 5.0,
        filterMinHz: 540,
        filterMaxHz: 7000,
        filterQ: 0.95,
        filterDecayMult: 0.85,
        detuneCents: 7,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.62,
        stereoWidth: 0.44,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 6.2,
      };
    case 'acoustic_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesPiano',
        baseAmp: 0.19,
        attackSec: 0.003,
        decaySec: 0.36,
        sustainLevel: 0.26,
        releaseSec: 0.07,
        filterMult: 5.8,
        filterMinHz: 400,
        filterMaxHz: 7400,
        filterQ: 1.1,
        filterDecayMult: 0.34,
        detuneCents: 4,
        subMix: 0.25,
        subOctaveMult: 1,
        echoSend: 0.5,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 5.2,
      };
    case 'clean_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'pulse25',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.38,
        sustainLevel: 0.45,
        releaseSec: 0.08,
        filterMult: 5.0,
        filterMinHz: 460,
        filterMaxHz: 6800,
        filterQ: 1.3,
        filterDecayMult: 0.44,
        detuneCents: 5,
        subMix: 0.22,
        subOctaveMult: 1,
        echoSend: 0.55,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.4,
      };
    case 'overdrive_guitar':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.24,
        sustainLevel: 0.8,
        releaseSec: 0.08,
        filterMult: 5.1,
        filterMinHz: 640,
        filterMaxHz: 6600,
        filterQ: 1.9,
        filterDecayMult: 0.66,
        detuneCents: 9,
        subMix: 0.5,
        subOctaveMult: 1,
        echoSend: 0.44,
        chorusSend: 0.42,
        stereoWidth: 0.36,
        formantHz: 1450,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.8,
        overdrive: true,
      };
    case 'finger_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesFlute',
        baseAmp: 0.3,
        attackSec: 0.004,
        decaySec: 0.24,
        sustainLevel: 0.7,
        releaseSec: 0.055,
        filterMult: 4.4,
        filterMinHz: 215,
        filterMaxHz: 3600,
        filterQ: 1.45,
        filterDecayMult: 0.36,
        detuneCents: 0,
        subMix: 0.58,
        subOctaveMult: 1,
        echoSend: 0.06,
        subWeight: 0.32,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'slap_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'pulse25',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.19,
        sustainLevel: 0.58,
        releaseSec: 0.05,
        filterMult: 6.0,
        filterMinHz: 270,
        filterMaxHz: 4900,
        filterQ: 2.3,
        filterDecayMult: 0.28,
        detuneCents: 2,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.1,
        subWeight: 0.28,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'synth_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'warmSaw',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.21,
        sustainLevel: 0.74,
        releaseSec: 0.055,
        filterMult: 5.2,
        filterMinHz: 225,
        filterMaxHz: 4400,
        filterQ: 2.6,
        filterDecayMult: 0.32,
        detuneCents: 5,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.08,
        subWeight: 0.36,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'strings_ensemble':
      return {
        preset,
        waveId: 'snesStrings',
        subWaveId: 'warmSaw',
        baseAmp: 0.14,
        attackSec: 0.04,
        decaySec: 0.18,
        sustainLevel: 0.86,
        releaseSec: 0.16,
        filterMult: 4.4,
        filterMinHz: 500,
        filterMaxHz: 4800,
        filterQ: 0.7,
        filterDecayMult: 0.85,
        detuneCents: 11,
        subMix: 0.58,
        subOctaveMult: 1,
        echoSend: 0.68,
        chorusSend: 0.82,
        stereoWidth: 0.65,
        formantHz: 1150,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.085,
        vibratoRateHz: 5.4,
      };
    case 'pizzicato':
      return {
        preset,
        waveId: 'snesStrings',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.16,
        sustainLevel: 0.12,
        releaseSec: 0.05,
        filterMult: 4.8,
        filterMinHz: 380,
        filterMaxHz: 5200,
        filterQ: 1.0,
        filterDecayMult: 0.35,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.45,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'orchestral_harp':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesFlute',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.45,
        sustainLevel: 0.25,
        releaseSec: 0.12,
        filterMult: 6.0,
        filterMinHz: 480,
        filterMaxHz: 7600,
        filterQ: 0.7,
        filterDecayMult: 0.4,
        detuneCents: 2,
        subMix: 0.3,
        subOctaveMult: 2,
        echoSend: 0.72,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'timpani':
      return {
        preset,
        waveId: 'snesBass',
        baseAmp: 0.28,
        attackSec: 0.004,
        decaySec: 0.34,
        sustainLevel: 0.22,
        releaseSec: 0.08,
        filterMult: 3.0,
        filterMinHz: 140,
        filterMaxHz: 1200,
        filterQ: 1.2,
        filterDecayMult: 0.3,
        detuneCents: 0,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.48,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        pitchDropRatio: 1.32,
        pitchDropSec: 0.075,
        breathNoiseAmp: 0.05,
      };
    case 'choir_pad':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesStrings',
        baseAmp: 0.15,
        attackSec: 0.045,
        decaySec: 0.22,
        sustainLevel: 0.86,
        releaseSec: 0.18,
        filterMult: 4.0,
        filterMinHz: 520,
        filterMaxHz: 3900,
        filterQ: 2.2,
        filterDecayMult: 0.9,
        detuneCents: 10,
        subMix: 0.46,
        subOctaveMult: 1,
        echoSend: 0.8,
        chorusSend: 0.86,
        stereoWidth: 0.72,
        formantHz: 920,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.2,
      };
    case 'orchestra_hit':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'snesStrings',
        baseAmp: 0.23,
        attackSec: 0.004,
        decaySec: 0.3,
        sustainLevel: 0.34,
        releaseSec: 0.09,
        filterMult: 6.4,
        filterMinHz: 600,
        filterMaxHz: 8800,
        filterQ: 1.25,
        filterDecayMult: 0.38,
        detuneCents: 13,
        subMix: 0.68,
        subOctaveMult: 2,
        echoSend: 0.74,
        chorusSend: 0.56,
        stereoWidth: 0.5,
        subWeight: 0.34,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        breathNoiseAmp: 0.1,
      };
    case 'brass_section':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'warmSaw',
        baseAmp: 0.19,
        attackSec: 0.016,
        decaySec: 0.17,
        sustainLevel: 0.82,
        releaseSec: 0.08,
        filterMult: 5.0,
        filterMinHz: 440,
        filterMaxHz: 6800,
        filterQ: 1.35,
        filterDecayMult: 0.64,
        detuneCents: 8,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.54,
        chorusSend: 0.5,
        stereoWidth: 0.48,
        formantHz: 1280,
        subWeight: 0.2,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.11,
        vibratoRateHz: 5.4,
      };
    case 'sax_reed':
      return {
        preset,
        waveId: 'snesReed',
        subWaveId: 'snesFlute',
        baseAmp: 0.19,
        attackSec: 0.014,
        decaySec: 0.15,
        sustainLevel: 0.84,
        releaseSec: 0.07,
        filterMult: 4.7,
        filterMinHz: 490,
        filterMaxHz: 6100,
        filterQ: 1.55,
        filterDecayMult: 0.65,
        detuneCents: 4,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.5,
        chorusSend: 0.36,
        formantHz: 1120,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.7,
        breathNoiseAmp: 0.04,
      };
    case 'flute_ocarina':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'pulse50',
        baseAmp: 0.21,
        attackSec: 0.017,
        decaySec: 0.12,
        sustainLevel: 0.87,
        releaseSec: 0.09,
        filterMult: 4.4,
        filterMinHz: 600,
        filterMaxHz: 6600,
        filterQ: 0.65,
        filterDecayMult: 0.8,
        detuneCents: 3,
        subMix: 0.2,
        subOctaveMult: 1,
        echoSend: 0.66,
        chorusSend: 0.34,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.085,
        vibratoRateHz: 5.5,
        breathNoiseAmp: 0.06,
      };
    case 'pulse_lead_12':
      return {
        preset,
        waveId: 'pulse12',
        subWaveId: 'pulse50',
        baseAmp: 0.18,
        attackSec: 0.005,
        decaySec: 0.14,
        sustainLevel: 0.83,
        releaseSec: 0.065,
        filterMult: 5.4,
        filterMinHz: 540,
        filterMaxHz: 7500,
        filterQ: 1.25,
        filterDecayMult: 0.68,
        detuneCents: 7,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.44,
        stereoWidth: 0.34,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
    case 'saw_lead':
      return {
        preset,
        waveId: 'warmSaw',
        subWaveId: 'pulse25',
        baseAmp: 0.18,
        attackSec: 0.006,
        decaySec: 0.16,
        sustainLevel: 0.83,
        releaseSec: 0.065,
        filterMult: 5.2,
        filterMinHz: 560,
        filterMaxHz: 7400,
        filterQ: 1.55,
        filterDecayMult: 0.6,
        detuneCents: 9,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.5,
        chorusSend: 0.48,
        stereoWidth: 0.38,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.095,
        vibratoRateHz: 5.6,
      };
    case 'fantasia_pad':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesStrings',
        baseAmp: 0.16,
        attackSec: 0.022,
        decaySec: 0.3,
        sustainLevel: 0.8,
        releaseSec: 0.16,
        filterMult: 5.8,
        filterMinHz: 560,
        filterMaxHz: 7200,
        filterQ: 1.05,
        filterDecayMult: 0.55,
        detuneCents: 10,
        subMix: 0.5,
        subOctaveMult: 2,
        echoSend: 0.82,
        chorusSend: 0.88,
        stereoWidth: 0.72,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
        fmRatio: 4,
        fmIndexHz: 350,
        fmDecaySec: 0.13,
        fmShimmerRatio: 8,
        fmShimmerIndexHz: 150,
      };
    case 'ethnic_pluck':
      return {
        preset,
        waveId: 'snesEthnic',
        subWaveId: 'snesGuitar',
        baseAmp: 0.18,
        attackSec: 0.003,
        decaySec: 0.28,
        sustainLevel: 0.24,
        releaseSec: 0.06,
        filterMult: 6.4,
        filterMinHz: 550,
        filterMaxHz: 8000,
        filterQ: 2.0,
        filterDecayMult: 0.38,
        detuneCents: 4,
        subMix: 0.28,
        subOctaveMult: 1,
        echoSend: 0.56,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.5,
      };
    case 'steel_perc':
      return {
        preset,
        waveId: 'snesFlute',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.3,
        sustainLevel: 0.24,
        releaseSec: 0.08,
        filterMult: 6.2,
        filterMinHz: 520,
        filterMaxHz: 7800,
        filterQ: 1.2,
        filterDecayMult: 0.42,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.58,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        fmRatio: 2.41,
        fmIndexHz: 490,
        fmDecaySec: 0.11,
      };
    case 'fx_synth':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'pulse12',
        baseAmp: 0.16,
        attackSec: 0.01,
        decaySec: 0.34,
        sustainLevel: 0.6,
        releaseSec: 0.12,
        filterMult: 5.8,
        filterMinHz: 500,
        filterMaxHz: 7600,
        filterQ: 1.9,
        filterDecayMult: 0.5,
        detuneCents: 11,
        subMix: 0.44,
        subOctaveMult: 2,
        echoSend: 0.78,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.06,
        vibratoRateHz: 5.9,
        fmRatio: 3.14,
        fmIndexHz: 380,
        fmDecaySec: 0.16,
      };
    case 'honky_tonk_piano':
      return {
        preset,
        waveId: 'snesPiano',
        subWaveId: 'snesHarpsi',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.44,
        sustainLevel: 0.34,
        releaseSec: 0.09,
        filterMult: 6.4,
        filterMinHz: 520,
        filterMaxHz: 9000,
        filterQ: 0.9,
        filterDecayMult: 0.42,
        detuneCents: 16,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.54,
        stereoWidth: 0.38,
        attackClickAmp: 0.055,
        attackClickHz: 3200,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'music_box':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.42,
        sustainLevel: 0.16,
        releaseSec: 0.14,
        filterMult: 7.2,
        filterMinHz: 850,
        filterMaxHz: 10200,
        filterQ: 0.7,
        filterDecayMult: 0.56,
        detuneCents: 3,
        subMix: 0.24,
        subOctaveMult: 2,
        echoSend: 0.74,
        chorusSend: 0.58,
        stereoWidth: 0.42,
        fmRatio: 5.0,
        fmIndexHz: 420,
        fmDecaySec: 0.08,
        fmShimmerRatio: 11.0,
        fmShimmerIndexHz: 170,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'marimba_xylophone':
      return {
        preset,
        waveId: 'snesMarimba',
        subWaveId: 'snesFlute',
        baseAmp: 0.22,
        attackSec: 0.002,
        decaySec: 0.26,
        sustainLevel: 0.12,
        releaseSec: 0.06,
        filterMult: 5.2,
        filterMinHz: 380,
        filterMaxHz: 6800,
        filterQ: 1.15,
        filterDecayMult: 0.34,
        detuneCents: 2,
        subMix: 0.26,
        subOctaveMult: 2,
        echoSend: 0.52,
        chorusSend: 0.32,
        attackClickAmp: 0.095,
        attackClickHz: 2900,
        fmRatio: 3.98,
        fmIndexHz: 240,
        fmDecaySec: 0.04,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'tubular_bells':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesChoir',
        baseAmp: 0.21,
        attackSec: 0.003,
        decaySec: 0.78,
        sustainLevel: 0.28,
        releaseSec: 0.22,
        filterMult: 7.4,
        filterMinHz: 540,
        filterMaxHz: 9400,
        filterQ: 0.9,
        filterDecayMult: 0.48,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.84,
        chorusSend: 0.64,
        stereoWidth: 0.52,
        fmRatio: 2.756,
        fmIndexHz: 960,
        fmDecaySec: 0.28,
        fmShimmerRatio: 5.404,
        fmShimmerIndexHz: 360,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 4.8,
      };
    case 'accordion_bandoneon':
      return {
        preset,
        waveId: 'snesAccordion',
        subWaveId: 'snesReed',
        baseAmp: 0.18,
        attackSec: 0.015,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.075,
        filterMult: 5.2,
        filterMinHz: 520,
        filterMaxHz: 6800,
        filterQ: 1.4,
        filterDecayMult: 0.78,
        detuneCents: 13,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.66,
        stereoWidth: 0.46,
        harmonicFifthMix: 0.16,
        breathNoiseAmp: 0.035,
        formantHz: 1340,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.8,
      };
    case 'nylon_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesFlute',
        baseAmp: 0.2,
        attackSec: 0.004,
        decaySec: 0.4,
        sustainLevel: 0.22,
        releaseSec: 0.08,
        filterMult: 4.4,
        filterMinHz: 340,
        filterMaxHz: 5400,
        filterQ: 0.85,
        filterDecayMult: 0.32,
        detuneCents: 3,
        subMix: 0.3,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.28,
        attackClickAmp: 0.04,
        attackClickHz: 1750,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.0,
      };
    case 'muted_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'pulse12',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.12,
        sustainLevel: 0.14,
        releaseSec: 0.04,
        filterMult: 4.6,
        filterMinHz: 360,
        filterMaxHz: 4600,
        filterQ: 2.2,
        filterDecayMult: 0.25,
        detuneCents: 3,
        subMix: 0.25,
        subOctaveMult: 1,
        echoSend: 0.38,
        attackClickAmp: 0.08,
        attackClickHz: 2500,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'acoustic_upright_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesCello',
        baseAmp: 0.3,
        attackSec: 0.006,
        decaySec: 0.34,
        sustainLevel: 0.48,
        releaseSec: 0.075,
        filterMult: 3.8,
        filterMinHz: 185,
        filterMaxHz: 2800,
        filterQ: 1.15,
        filterDecayMult: 0.32,
        detuneCents: 2,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.12,
        subWeight: 0.36,
        attackClickAmp: 0.055,
        attackClickHz: 1150,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.18,
        vibratoRateHz: 4.6,
      };
    case 'fretless_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesFlute',
        baseAmp: 0.29,
        attackSec: 0.008,
        decaySec: 0.3,
        sustainLevel: 0.72,
        releaseSec: 0.07,
        filterMult: 4.6,
        filterMinHz: 240,
        filterMaxHz: 3800,
        filterQ: 2.1,
        filterDecayMult: 0.42,
        detuneCents: 4,
        subMix: 0.52,
        subOctaveMult: 1,
        echoSend: 0.18,
        chorusSend: 0.34,
        subWeight: 0.3,
        formantHz: 680,
        pitchScoopCents: -34,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.1,
      };
    case 'violin_solo':
      return {
        preset,
        waveId: 'snesSoloViolin',
        subWaveId: 'snesStrings',
        baseAmp: 0.17,
        attackSec: 0.034,
        decaySec: 0.16,
        sustainLevel: 0.88,
        releaseSec: 0.14,
        filterMult: 5.2,
        filterMinHz: 580,
        filterMaxHz: 6900,
        filterQ: 1.05,
        filterDecayMult: 0.82,
        detuneCents: 6,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.66,
        chorusSend: 0.52,
        stereoWidth: 0.42,
        formantHz: 2750,
        breathNoiseAmp: 0.025,
        pitchScoopCents: -22,
        vibratoDepthCents: 14,
        vibratoDelaySec: 0.075,
        vibratoRateHz: 5.8,
      };
    case 'cello_contrabass':
      return {
        preset,
        waveId: 'snesCello',
        subWaveId: 'snesStrings',
        baseAmp: 0.19,
        attackSec: 0.038,
        decaySec: 0.2,
        sustainLevel: 0.86,
        releaseSec: 0.16,
        filterMult: 4.1,
        filterMinHz: 320,
        filterMaxHz: 3900,
        filterQ: 1.1,
        filterDecayMult: 0.78,
        detuneCents: 7,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.56,
        stereoWidth: 0.46,
        subWeight: 0.28,
        formantHz: 780,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
      };
    case 'trumpet_horn':
      return {
        preset,
        waveId: 'snesTrumpet',
        subWaveId: 'snesBrass',
        baseAmp: 0.2,
        attackSec: 0.013,
        decaySec: 0.15,
        sustainLevel: 0.84,
        releaseSec: 0.075,
        filterMult: 5.6,
        filterMinHz: 480,
        filterMaxHz: 7600,
        filterQ: 1.55,
        filterDecayMult: 0.7,
        detuneCents: 5,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.58,
        chorusSend: 0.38,
        stereoWidth: 0.36,
        formantHz: 1520,
        breathNoiseAmp: 0.03,
        pitchScoopCents: -24,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.7,
      };
    case 'tuba_low_brass':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'snesBass',
        baseAmp: 0.27,
        attackSec: 0.02,
        decaySec: 0.2,
        sustainLevel: 0.8,
        releaseSec: 0.09,
        filterMult: 3.6,
        filterMinHz: 180,
        filterMaxHz: 2600,
        filterQ: 1.35,
        filterDecayMult: 0.54,
        detuneCents: 4,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.36,
        subWeight: 0.4,
        formantHz: 520,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 4.8,
      };
    case 'synth_brass':
      return {
        preset,
        waveId: 'warmSaw',
        subWaveId: 'snesBrass',
        baseAmp: 0.19,
        attackSec: 0.015,
        decaySec: 0.22,
        sustainLevel: 0.8,
        releaseSec: 0.085,
        filterMult: 5.8,
        filterMinHz: 480,
        filterMaxHz: 7200,
        filterQ: 2.1,
        filterDecayMult: 0.58,
        detuneCents: 11,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.68,
        stereoWidth: 0.55,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.4,
      };
    case 'oboe_clarinet':
      return {
        preset,
        waveId: 'snesClarinet',
        subWaveId: 'snesReed',
        baseAmp: 0.2,
        attackSec: 0.016,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.075,
        filterMult: 4.5,
        filterMinHz: 460,
        filterMaxHz: 5600,
        filterQ: 1.7,
        filterDecayMult: 0.72,
        detuneCents: 3,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.34,
        formantHz: 1180,
        breathNoiseAmp: 0.035,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.095,
        vibratoRateHz: 5.5,
      };
    case 'pan_flute_whistle':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'pulse50',
        baseAmp: 0.2,
        attackSec: 0.022,
        decaySec: 0.14,
        sustainLevel: 0.85,
        releaseSec: 0.11,
        filterMult: 4.1,
        filterMinHz: 620,
        filterMaxHz: 6000,
        filterQ: 0.75,
        filterDecayMult: 0.78,
        detuneCents: 4,
        subMix: 0.18,
        subOctaveMult: 1,
        echoSend: 0.74,
        chorusSend: 0.42,
        breathNoiseAmp: 0.1,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.8,
      };
    case 'warm_pad':
      return {
        preset,
        waveId: 'snesWarmPad',
        subWaveId: 'snesStrings',
        baseAmp: 0.15,
        attackSec: 0.055,
        decaySec: 0.26,
        sustainLevel: 0.88,
        releaseSec: 0.2,
        filterMult: 3.8,
        filterMinHz: 420,
        filterMaxHz: 4400,
        filterQ: 0.8,
        filterDecayMult: 0.82,
        detuneCents: 12,
        subMix: 0.52,
        subOctaveMult: 1,
        echoSend: 0.78,
        chorusSend: 0.9,
        stereoWidth: 0.76,
        harmonicFifthMix: 0.18,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 4.7,
      };
    case 'crystal_celesta':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesFlute',
        baseAmp: 0.17,
        attackSec: 0.008,
        decaySec: 0.42,
        sustainLevel: 0.56,
        releaseSec: 0.18,
        filterMult: 6.8,
        filterMinHz: 680,
        filterMaxHz: 8800,
        filterQ: 1.15,
        filterDecayMult: 0.58,
        detuneCents: 8,
        subMix: 0.42,
        subOctaveMult: 2,
        echoSend: 0.86,
        chorusSend: 0.84,
        stereoWidth: 0.68,
        harmonicFifthMix: 0.2,
        fmRatio: 6.0,
        fmIndexHz: 410,
        fmDecaySec: 0.16,
        fmShimmerRatio: 12.01,
        fmShimmerIndexHz: 210,
        vibratoDepthCents: 7,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.3,
      };
    case 'sitar_koto':
      return {
        preset,
        waveId: 'snesSitar',
        subWaveId: 'snesEthnic',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.34,
        sustainLevel: 0.22,
        releaseSec: 0.075,
        filterMult: 6.8,
        filterMinHz: 580,
        filterMaxHz: 8600,
        filterQ: 2.35,
        filterDecayMult: 0.36,
        detuneCents: 6,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.38,
        attackClickAmp: 0.06,
        attackClickHz: 3400,
        pitchScoopCents: -38,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.6,
      };
    case 'bagpipe_folk':
      return {
        preset,
        waveId: 'snesAccordion',
        subWaveId: 'snesClarinet',
        baseAmp: 0.18,
        attackSec: 0.012,
        decaySec: 0.14,
        sustainLevel: 0.88,
        releaseSec: 0.065,
        filterMult: 5.2,
        filterMinHz: 560,
        filterMaxHz: 6800,
        filterQ: 1.9,
        filterDecayMult: 0.84,
        detuneCents: 9,
        subMix: 0.4,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.48,
        harmonicFifthMix: 0.24,
        breathNoiseAmp: 0.03,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 6.0,
      };
    case 'taiko_melodic_drum':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesMarimba',
        baseAmp: 0.28,
        attackSec: 0.003,
        decaySec: 0.28,
        sustainLevel: 0.18,
        releaseSec: 0.07,
        filterMult: 3.4,
        filterMinHz: 150,
        filterMaxHz: 1650,
        filterQ: 1.35,
        filterDecayMult: 0.3,
        detuneCents: 0,
        subMix: 0.22,
        subOctaveMult: 1,
        echoSend: 0.44,
        subWeight: 0.32,
        pitchDropRatio: 1.48,
        pitchDropSec: 0.07,
        attackClickAmp: 0.085,
        attackClickHz: 920,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'pulse_lead_25':
    default:
      return {
        preset: 'pulse_lead_25',
        waveId: 'pulse25',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.14,
        sustainLevel: 0.84,
        releaseSec: 0.055,
        filterMult: 5.4,
        filterMinHz: 520,
        filterMaxHz: 7400,
        filterQ: 1.2,
        filterDecayMult: 0.7,
        detuneCents: 6,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.45,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
  }
}

export class SnesWavetableBank {
  private waves: Map<SnesWavetableId, PeriodicWave> = new Map();
  private ctx: AudioContext;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  public getWave(id: SnesWavetableId): PeriodicWave | null {
    const existing = this.waves.get(id);
    if (existing) return existing;
    if (typeof this.ctx.createPeriodicWave !== 'function') return null;

    const harmonicCount = 48;
    const real = new Float32Array(harmonicCount + 1);
    const imag = new Float32Array(harmonicCount + 1);

    // Gaussian S-DSP high-partial smoothing prevents digital harshness while preserving crisp 16-bit air
    const gauss = (k: number, strength = 0.0017) => Math.exp(-strength * k * k);

    switch (id) {
      case 'pulse50':
        for (let k = 1; k <= harmonicCount; k += 2) {
          imag[k] = (1 / k) * gauss(k, 0.0016);
        }
        break;
      case 'pulse25':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (Math.sin(k * Math.PI * 0.25) / k) * gauss(k, 0.0016);
        }
        break;
      case 'pulse12':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (Math.sin(k * Math.PI * 0.125) / k) * gauss(k, 0.0014);
        }
        break;
      case 'warmSaw':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (1 / k) * gauss(k, 0.0021);
        }
        break;
      case 'snesPiano':
        for (let k = 1; k <= 36; k++) {
          const decay = 1 / Math.pow(k, 1.32);
          imag[k] = decay * (k === 2 ? 0.88 : k === 3 ? 0.62 : 1) * gauss(k, 0.0028);
        }
        break;
      case 'snesHarpsi':
        for (let k = 1; k <= 40; k++) {
          imag[k] = (1 / Math.pow(k, 0.88)) * (k % 2 === 0 ? 0.74 : 1) * gauss(k, 0.0011);
        }
        break;
      case 'snesOrgan': {
        const drawbars: Record<number, number> = {
          1: 1.0,
          2: 0.8,
          3: 0.56,
          4: 0.68,
          6: 0.36,
          8: 0.44,
          10: 0.22,
          12: 0.18,
          16: 0.12,
        };
        for (const [kStr, amp] of Object.entries(drawbars)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesGuitar':
        for (let k = 1; k <= 36; k++) {
          imag[k] = (1 / Math.pow(k, 1.15)) * Math.sin(k * Math.PI * 0.3) * gauss(k, 0.0022);
        }
        break;
      case 'snesBass':
        imag[1] = 1.0;
        imag[2] = 0.82;
        imag[3] = 0.54;
        imag[4] = 0.36;
        imag[5] = 0.22;
        imag[6] = 0.14;
        imag[7] = 0.09;
        imag[8] = 0.05;
        break;
      case 'snesStrings':
        for (let k = 1; k <= 36; k++) {
          const form = k <= 5 ? 1.05 : 1 / Math.pow(k - 3, 1.18);
          imag[k] = (1 / k) * form * gauss(k, 0.0031);
        }
        break;
      case 'snesBrass':
        for (let k = 1; k <= 32; k++) {
          const boost = k >= 2 && k <= 7 ? 1.4 : 1.0;
          imag[k] = (boost / Math.pow(k, 0.82)) * gauss(k, 0.0025);
        }
        break;
      case 'snesReed':
        for (let k = 1; k <= 34; k++) {
          const oddWeight = k % 2 === 1 ? 1.0 : 0.36;
          imag[k] = (oddWeight / Math.pow(k, 1.02)) * gauss(k, 0.0023);
        }
        break;
      case 'snesFlute':
        imag[1] = 1.0;
        imag[2] = 0.26;
        imag[3] = 0.12;
        imag[4] = 0.05;
        imag[5] = 0.025;
        break;
      case 'snesChoir': {
        const formants: Record<number, number> = {
          1: 1.0,
          2: 0.68,
          3: 0.45,
          4: 0.58,
          5: 0.38,
          6: 0.2,
          8: 0.24,
          9: 0.16,
          12: 0.08,
        };
        for (const [kStr, amp] of Object.entries(formants)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesEthnic':
        for (let k = 1; k <= 38; k++) {
          const resonance = k === 3 || k === 5 || k === 7 || k === 9 ? 1.42 : 0.8;
          imag[k] = (resonance / Math.pow(k, 0.92)) * gauss(k, 0.0015);
        }
        break;
      case 'metallicHat': {
        const partials = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
        for (const k of partials) {
          imag[k] = 0.62;
          real[k] = 0.36;
        }
        break;
      }
      case 'snesMarimba':
        imag[1] = 1.0;
        imag[4] = 0.42;
        imag[9] = 0.18;
        imag[10] = 0.12;
        break;
      case 'snesAccordion':
        for (let k = 1; k <= 34; k++) {
          const musette = k % 2 === 1 ? 1.15 : 0.78;
          imag[k] = (musette / Math.pow(k, 0.94)) * gauss(k, 0.002);
        }
        break;
      case 'snesSoloViolin':
        for (let k = 1; k <= 40; k++) {
          const bowPeak = k >= 4 && k <= 10 ? 1.35 : 0.95;
          imag[k] = (bowPeak / Math.pow(k, 0.96)) * gauss(k, 0.0019);
        }
        break;
      case 'snesCello':
        for (let k = 1; k <= 30; k++) {
          const body = k <= 4 ? 1.25 : 0.75;
          imag[k] = (body / Math.pow(k, 1.12)) * gauss(k, 0.0036);
        }
        break;
      case 'snesTrumpet':
        for (let k = 1; k <= 36; k++) {
          const flare = k >= 3 && k <= 9 ? 1.55 : 0.95;
          imag[k] = (flare / Math.pow(k, 0.78)) * gauss(k, 0.0022);
        }
        break;
      case 'snesClarinet':
        for (let k = 1; k <= 32; k++) {
          const hollow = k % 2 === 1 ? 1.0 : 0.16;
          imag[k] = (hollow / Math.pow(k, 1.08)) * gauss(k, 0.0024);
        }
        break;
      case 'snesWarmPad':
        for (let k = 1; k <= 24; k++) {
          imag[k] = (1 / Math.pow(k, 1.28)) * gauss(k, 0.0045);
        }
        break;
      case 'snesSitar':
        for (let k = 1; k <= 44; k++) {
          const jowari = k >= 5 && k <= 15 ? 1.52 : 0.92;
          imag[k] = (jowari / Math.pow(k, 0.84)) * gauss(k, 0.0012);
        }
        break;
    }

    try {
      const wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      this.waves.set(id, wave);
      return wave;
    } catch {
      return null;
    }
  }
}

export function createSnesSoftClipCurve(samples = 256, drive = 1.55): Float32Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

export interface SnesDspBusNodes {
  dryInput: GainNode;
  echoSendInput: GainNode;
  chorusSendInput: GainNode;
  setEchoMode: (mode: SnesEchoMode) => void;
  setUltraChorusEnabled: (enabled: boolean) => void;
}

export function buildSnesDspBus(
  ctx: AudioContext,
  musicGain: GainNode,
  initialEchoMode: SnesEchoMode = 'classic'
): SnesDspBusNodes | null {
  try {
    const now = ctx.currentTime;
    const dryInput = ctx.createGain();
    dryInput.gain.setValueAtTime(1.0, now);

    const echoSendInput = ctx.createGain();
    echoSendInput.gain.setValueAtTime(1.0, now);

    const chorusSendInput = ctx.createGain();
    chorusSendInput.gain.setValueAtTime(1.0, now);

    // 1. Dry Mastering Chain: S-DSP Sub Warmth -> Concert Presence EQ -> BRR LP -> Analog Soft-Clip -> Mastering Limiter
    let dryTail: AudioNode = dryInput;

    if (typeof ctx.createBiquadFilter === 'function') {
      const warmShelf = ctx.createBiquadFilter();
      warmShelf.type = 'lowshelf';
      warmShelf.frequency.setValueAtTime(115, now);
      warmShelf.gain.setValueAtTime(3.2, now);
      dryTail.connect(warmShelf);
      dryTail = warmShelf;

      const presencePeak = ctx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.setValueAtTime(3100, now);
      presencePeak.Q.setValueAtTime(0.9, now);
      presencePeak.gain.setValueAtTime(1.8, now);
      dryTail.connect(presencePeak);
      dryTail = presencePeak;

      const gaussianLp = ctx.createBiquadFilter();
      gaussianLp.type = 'lowpass';
      gaussianLp.frequency.setValueAtTime(11800, now);
      gaussianLp.Q.setValueAtTime(0.55, now);
      dryTail.connect(gaussianLp);
      dryTail = gaussianLp;
    }

    if (typeof ctx.createWaveShaper === 'function') {
      const saturator = ctx.createWaveShaper();
      saturator.curve = createSnesSoftClipCurve(256, 1.42);
      saturator.oversample = 'none';
      dryTail.connect(saturator);
      dryTail = saturator;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, now);
      comp.knee.setValueAtTime(12, now);
      comp.ratio.setValueAtTime(4.2, now);
      comp.attack.setValueAtTime(0.004, now);
      comp.release.setValueAtTime(0.12, now);
      dryTail.connect(comp);
      dryTail = comp;
    }

    dryTail.connect(musicGain);

    // 2. Dual-LFO Wide Stereo Chorus Matrix (adds lush 16-bit ensemble spread on strings/pads/EP/CC93)
    let chorusReturnGain: GainNode | null = null;
    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelMerger === 'function'
    ) {
      try {
        const chorusDelayL = ctx.createDelay(0.08);
        const chorusDelayR = ctx.createDelay(0.08);
        chorusDelayL.delayTime.setValueAtTime(0.013, now);
        chorusDelayR.delayTime.setValueAtTime(0.020, now);

        const chorusMerger = ctx.createChannelMerger(2);
        chorusReturnGain = ctx.createGain();
        chorusReturnGain.gain.setValueAtTime(0.36, now);

        chorusSendInput.connect(chorusDelayL);
        chorusSendInput.connect(chorusDelayR);
        chorusDelayL.connect(chorusMerger, 0, 0);
        chorusDelayR.connect(chorusMerger, 0, 1);
        chorusMerger.connect(chorusReturnGain);
        chorusReturnGain.connect(musicGain);

        if (typeof ctx.createOscillator === 'function') {
          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          const lfoGainL = ctx.createGain();
          const lfoGainR = ctx.createGain();
          lfoL.type = 'sine';
          lfoR.type = 'sine';
          lfoL.frequency.setValueAtTime(0.54, now);
          lfoR.frequency.setValueAtTime(0.71, now);
          lfoGainL.gain.setValueAtTime(0.0018, now);
          lfoGainR.gain.setValueAtTime(0.0021, now);
          lfoL.connect(lfoGainL);
          lfoR.connect(lfoGainR);
          lfoGainL.connect(chorusDelayL.delayTime);
          lfoGainR.connect(chorusDelayR.delayTime);
          lfoL.start(now);
          lfoR.start(now);
        }
      } catch {
        // Fallback smoothly if chorus nodes unavailable in test mocks
      }
    }

    // 3. Signature SNES S-DSP Stereo Cross-Feedback Echo Matrix
    let echoWetReturn: GainNode | null = null;
    let delayL: DelayNode | null = null;
    let delayR: DelayNode | null = null;
    let fbCrossLR: GainNode | null = null;
    let fbCrossRL: GainNode | null = null;
    let echoFilterL: BiquadFilterNode | null = null;
    let echoFilterR: BiquadFilterNode | null = null;

    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelSplitter === 'function' &&
      typeof ctx.createChannelMerger === 'function' &&
      typeof ctx.createBiquadFilter === 'function'
    ) {
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      delayL = ctx.createDelay(1.0);
      delayR = ctx.createDelay(1.0);
      echoFilterL = ctx.createBiquadFilter();
      echoFilterR = ctx.createBiquadFilter();
      echoFilterL.type = 'lowpass';
      echoFilterR.type = 'lowpass';

      fbCrossLR = ctx.createGain();
      fbCrossRL = ctx.createGain();
      echoWetReturn = ctx.createGain();

      echoSendInput.connect(splitter);
      splitter.connect(delayL, 0);
      splitter.connect(delayR, 1);

      delayL.connect(echoFilterL);
      delayR.connect(echoFilterR);

      // Cross-stereo feedback creates authentic SNES wide stereo echo tail
      echoFilterL.connect(fbCrossLR);
      fbCrossLR.connect(delayR);

      echoFilterR.connect(fbCrossRL);
      fbCrossRL.connect(delayL);

      echoFilterL.connect(merger, 0, 0);
      echoFilterR.connect(merger, 0, 1);
      merger.connect(echoWetReturn);
      echoWetReturn.connect(musicGain);
    }

    let ultraChorusActive = true;
    const syncChorusGain = (mode: SnesEchoMode) => {
      if (!chorusReturnGain) return;
      const t = ctx.currentTime;
      if (!ultraChorusActive || mode === 'off') {
        chorusReturnGain.gain.setValueAtTime(0, t);
      } else if (mode === 'orchestral') {
        chorusReturnGain.gain.setValueAtTime(0.46, t);
      } else {
        chorusReturnGain.gain.setValueAtTime(0.36, t);
      }
    };

    let currentMode: SnesEchoMode = initialEchoMode;
    const applyEchoMode = (mode: SnesEchoMode) => {
      currentMode = mode;
      const t = ctx.currentTime;
      syncChorusGain(mode);
      if (!echoWetReturn || !delayL || !delayR || !fbCrossLR || !fbCrossRL || !echoFilterL || !echoFilterR) {
        return;
      }
      if (mode === 'off') {
        echoWetReturn.gain.setValueAtTime(0, t);
        fbCrossLR.gain.setValueAtTime(0, t);
        fbCrossRL.gain.setValueAtTime(0, t);
      } else if (mode === 'cavern') {
        delayL.delayTime.setValueAtTime(0.225, t);
        delayR.delayTime.setValueAtTime(0.285, t);
        echoFilterL.frequency.setValueAtTime(2450, t);
        echoFilterR.frequency.setValueAtTime(2450, t);
        fbCrossLR.gain.setValueAtTime(0.45, t);
        fbCrossRL.gain.setValueAtTime(0.43, t);
        echoWetReturn.gain.setValueAtTime(0.44, t);
      } else if (mode === 'orchestral') {
        // Lush wide concert hall S-DSP stereo echo with golden-ratio tap spacing
        delayL.delayTime.setValueAtTime(0.242, t);
        delayR.delayTime.setValueAtTime(0.318, t);
        echoFilterL.frequency.setValueAtTime(4150, t);
        echoFilterR.frequency.setValueAtTime(4150, t);
        fbCrossLR.gain.setValueAtTime(0.48, t);
        fbCrossRL.gain.setValueAtTime(0.46, t);
        echoWetReturn.gain.setValueAtTime(0.48, t);
      } else {
        // classic SNES SMW/CT FIR-like warm echo
        delayL.delayTime.setValueAtTime(0.168, t);
        delayR.delayTime.setValueAtTime(0.214, t);
        echoFilterL.frequency.setValueAtTime(3250, t);
        echoFilterR.frequency.setValueAtTime(3250, t);
        fbCrossLR.gain.setValueAtTime(0.32, t);
        fbCrossRL.gain.setValueAtTime(0.30, t);
        echoWetReturn.gain.setValueAtTime(0.34, t);
      }
    };

    applyEchoMode(initialEchoMode);

    return {
      dryInput,
      echoSendInput,
      chorusSendInput,
      setEchoMode: applyEchoMode,
      setUltraChorusEnabled: (enabled: boolean) => {
        ultraChorusActive = enabled;
        syncChorusGain(currentMode);
      },
    };
  } catch {
    return null;
  }
}
