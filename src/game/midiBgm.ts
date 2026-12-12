/**
 * Standard MIDI File (.mid / .midi) parser & multi-timbral Web Audio BGM compiler.
 * Parses SMF Format 0 / 1 / 2 binary buffers with full GM Program Change, Channel Volume/Expression,
 * Stereo Pan, Sustain Pedal (CC 64), Pitch Bend, and Channel 9 Percussion Drums.
 */

export interface MidiBgmNote {
  /** Note start offset in seconds from loop start */
  t: number;
  /** Note duration in seconds */
  d: number;
  /** MIDI note number (12..108) */
  m: number;
  /** Normalized velocity (0.15..1.0) */
  v: number;
  /** Voice role: 0 = lead, 1 = bass, 2 = harmony, 3 = percussion (GM ch 9) */
  r: 0 | 1 | 2 | 3;
  /** Optional General MIDI program number (0..127) */
  p?: number;
  /** Optional stereo pan (-1.0 left .. +1.0 right) */
  pan?: number;
  /** Optional pitch bend in semitones (-12..+12) */
  bend?: number;
  /** Optional MIDI CC 1 modulation / vibrato depth (0..1) */
  mod?: number;
  /** Optional MIDI CC 91 reverb / SNES S-DSP echo send (0..1) */
  echo?: number;
  /** Optional MIDI CC 93 stereo chorus send (0..1) */
  chorus?: number;
  /** Optional MIDI CC 74 filter brightness offset (-1.0..+1.0) */
  bright?: number;
}

export interface CustomMidiBgm {
  name: string;
  durationSec: number;
  bpm: number;
  notes: MidiBgmNote[];
  experimental: true;
}

export const MIDI_MAX_FILE_BYTES = 512 * 1024; // 512 KB cap
export const MIDI_MAX_NOTES = 1800;
export const MIDI_RICH_MAX_NOTES = 10000;
export const MIDI_MAX_DURATION_SEC = 240;

interface TempoSegment {
  tick: number;
  usPerQuarter: number;
  secAtTick: number;
}

interface RawMidiNoteEvent {
  tick: number;
  durTicks: number;
  note: number;
  velocity: number;
  channel: number;
  program: number;
  pan: number;
  bend: number;
  mod: number;
  echo: number;
  chorus: number;
  bright: number;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) >>> 0) +
    ((bytes[offset + 1] ?? 0) << 16) +
    ((bytes[offset + 2] ?? 0) << 8) +
    (bytes[offset + 3] ?? 0)
  );
}

function readVlq(bytes: Uint8Array, startOffset: number, limit: number): { value: number; nextOffset: number } {
  let value = 0;
  let offset = startOffset;
  let count = 0;
  while (offset < limit && count < 4) {
    const b = bytes[offset++];
    value = (value << 7) | (b & 0x7f);
    count++;
    if ((b & 0x80) === 0) break;
  }
  return { value, nextOffset: offset };
}

export function midiNoteToFreq(midiNote: number): number {
  const clamped = Math.max(12, Math.min(108, midiNote));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

function selectRawNotesWithinBudget(
  rawNotes: RawMidiNoteEvent[],
  maxNotes: number
): RawMidiNoteEvent[] {
  if (rawNotes.length <= maxNotes) {
    return rawNotes;
  }
  // Preserve full song span when a dense MIDI exceeds maxNotes instead of chopping off the ending.
  const selected: RawMidiNoteEvent[] = [];
  const step = rawNotes.length / maxNotes;
  for (let i = 0; i < maxNotes; i++) {
    const idx = Math.min(rawNotes.length - 1, Math.floor(i * step));
    selected.push(rawNotes[idx]);
  }
  return selected;
}

export function parseMidiFileWithOptions(
  input: ArrayBuffer | Uint8Array,
  filename: string = 'musica.mid',
  options?: { maxNotes?: number }
): CustomMidiBgm {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const maxNotes = Math.max(64, Math.min(MIDI_RICH_MAX_NOTES, options?.maxNotes ?? MIDI_MAX_NOTES));

  if (bytes.byteLength < 14) {
    throw new Error('Arquivo MIDI muito pequeno ou inválido.');
  }
  if (bytes.byteLength > MIDI_MAX_FILE_BYTES) {
    throw new Error('Arquivo MIDI excede o limite de 512 KB.');
  }

  // Validate MThd header
  if (
    bytes[0] !== 0x4d || // M
    bytes[1] !== 0x54 || // T
    bytes[2] !== 0x68 || // h
    bytes[3] !== 0x64    // d
  ) {
    throw new Error('Cabeçalho MIDI inválido (esperado MThd).');
  }

  const headerLen = readUint32BE(bytes, 4);
  if (headerLen < 6 || 8 + headerLen > bytes.byteLength) {
    throw new Error('Tamanho de cabeçalho MThd inválido.');
  }

  const format = readUint16BE(bytes, 8);
  if (format > 2) {
    throw new Error(`Formato MIDI não suportado (${format}).`);
  }
  const numTracks = readUint16BE(bytes, 10);
  const division = readUint16BE(bytes, 12);

  const isSmpte = (division & 0x8000) !== 0;
  let ticksPerQuarter = 480;
  let smpteTicksPerSec = 0;
  if (isSmpte) {
    const rawFps = (division >> 8) & 0xff;
    const signedFps = rawFps > 127 ? rawFps - 256 : rawFps;
    const fps = Math.abs(signedFps) === 29 ? 29.97 : Math.max(24, Math.abs(signedFps) || 25);
    const subframes = Math.max(1, division & 0xff);
    smpteTicksPerSec = fps * subframes;
  } else {
    ticksPerQuarter = Math.max(1, division || 480);
  }

  let cursor = 8 + headerLen;
  const tempoEvents: { tick: number; usPerQuarter: number }[] = [{ tick: 0, usPerQuarter: 500000 }];
  const allRawNotes: RawMidiNoteEvent[] = [];
  let maxTrackEndTick = 0;
  let tracksParsed = 0;
  let discoveredTitle = '';

  while (cursor + 8 <= bytes.byteLength && tracksParsed < Math.max(1, numTracks)) {
    const isMTrk =
      bytes[cursor] === 0x4d &&
      bytes[cursor + 1] === 0x54 &&
      bytes[cursor + 2] === 0x72 &&
      bytes[cursor + 3] === 0x6b;
    const chunkLen = readUint32BE(bytes, cursor + 4);
    const chunkStart = cursor + 8;
    const chunkEnd = Math.min(bytes.byteLength, chunkStart + chunkLen);

    if (!isMTrk) {
      cursor = chunkEnd;
      continue;
    }

    tracksParsed++;
    let pos = chunkStart;
    let absTick = 0;
    let runningStatus = 0;

    // Per-channel expressive state
    const chProgram = new Int16Array(16).fill(0);
    const chVolume = new Uint8Array(16).fill(100);
    const chExpression = new Uint8Array(16).fill(127);
    const chPan = new Uint8Array(16).fill(64);
    const chSustain = new Uint8Array(16).fill(0);
    const chBend = new Float32Array(16).fill(0);
    const chMod = new Uint8Array(16).fill(0);
    const chEcho = new Uint8Array(16).fill(48);
    const chChorus = new Uint8Array(16).fill(0);
    const chBright = new Uint8Array(16).fill(64);
    const chBendRange = new Float32Array(16).fill(2);
    const chRpnMsb = new Uint8Array(16).fill(127);
    const chRpnLsb = new Uint8Array(16).fill(127);

    interface ActiveRawNote {
      startTick: number;
      velocity: number;
      channel: number;
      note: number;
      program: number;
      pan: number;
      bend: number;
      mod: number;
      echo: number;
      chorus: number;
      bright: number;
      sustained: boolean;
    }

    const activeNotes = new Map<string, ActiveRawNote>();

    const finishNote = (prev: ActiveRawNote, endTick: number) => {
      const durTicks = Math.max(1, endTick - prev.startTick);
      allRawNotes.push({
        tick: prev.startTick,
        durTicks,
        note: prev.note,
        velocity: prev.velocity,
        channel: prev.channel,
        program: prev.program,
        pan: prev.pan,
        bend: prev.bend,
        mod: prev.mod,
        echo: prev.echo,
        chorus: prev.chorus,
        bright: prev.bright,
      });
    };

    const flushSustainForChannel = (ch: number, tickNow: number) => {
      for (const [k, n] of Array.from(activeNotes.entries())) {
        if (n.channel === ch && n.sustained) {
          activeNotes.delete(k);
          finishNote(n, tickNow);
        }
      }
    };

    while (pos < chunkEnd) {
      const delta = readVlq(bytes, pos, chunkEnd);
      absTick += delta.value;
      pos = delta.nextOffset;
      if (pos >= chunkEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        if (runningStatus < 0x80 || runningStatus >= 0xf0) {
          break;
        }
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) {
          runningStatus = status;
        } else {
          runningStatus = 0;
        }
      }

      if (status === 0xff) {
        if (pos >= chunkEnd) break;
        const metaType = bytes[pos++];
        const metaLenInfo = readVlq(bytes, pos, chunkEnd);
        const metaLen = metaLenInfo.value;
        pos = metaLenInfo.nextOffset;
        const metaEnd = Math.min(chunkEnd, pos + metaLen);

        if (metaType === 0x51 && metaEnd - pos >= 3) {
          const usPerQuarter =
            ((bytes[pos] ?? 0) << 16) | ((bytes[pos + 1] ?? 0) << 8) | (bytes[pos + 2] ?? 0);
          if (usPerQuarter > 0) {
            tempoEvents.push({ tick: absTick, usPerQuarter });
          }
        } else if (metaType === 0x03 && !discoveredTitle && metaEnd > pos) {
          const textBytes = bytes.slice(pos, Math.min(metaEnd, pos + 48));
          const decoded = Array.from(textBytes)
            .filter(b => b >= 32 && b < 127)
            .map(b => String.fromCharCode(b))
            .join('')
            .trim();
          if (decoded) {
            discoveredTitle = decoded;
          }
        } else if (metaType === 0x2f) {
          pos = metaEnd;
          break;
        }
        pos = metaEnd;
      } else if (status === 0xf0 || status === 0xf7) {
        const syxInfo = readVlq(bytes, pos, chunkEnd);
        pos = Math.min(chunkEnd, syxInfo.nextOffset + syxInfo.value);
      } else if (status >= 0xf1 && status <= 0xfe) {
        if (status === 0xf2) pos = Math.min(chunkEnd, pos + 2);
        else if (status === 0xf3) pos = Math.min(chunkEnd, pos + 1);
      } else {
        const eventType = status & 0xf0;
        const channel = status & 0x0f;
        const paramCount = eventType === 0xc0 || eventType === 0xd0 ? 1 : 2;
        if (pos + paramCount > chunkEnd) break;

        const d1 = bytes[pos++];
        const d2 = paramCount === 2 ? bytes[pos++] : 0;

        if (eventType === 0xc0) {
          // Program Change
          chProgram[channel] = d1 & 0x7f;
        } else if (eventType === 0xd0) {
          // Channel Aftertouch -> organic vibrato & expression lift (also lifts active notes)
          const pressure = d1 & 0x7f;
          if (pressure > chMod[channel]) {
            chMod[channel] = pressure;
          }
          const pressureNorm = Number((pressure / 127).toFixed(2));
          activeNotes.forEach(active => {
            if (active.channel === channel && pressureNorm > active.mod) {
              active.mod = pressureNorm;
            }
          });
        } else if (eventType === 0xb0) {
          // Control Change
          const cc = d1 & 0x7f;
          const val = d2 & 0x7f;
          if (cc === 1) {
            chMod[channel] = val;
          } else if (cc === 6) {
            // RPN 00/00 Data Entry MSB: Pitch Bend Sensitivity (semitones)
            if (chRpnMsb[channel] === 0 && chRpnLsb[channel] === 0) {
              chBendRange[channel] = Math.max(1, Math.min(24, val || 2));
            }
          } else if (cc === 7) {
            chVolume[channel] = val;
          } else if (cc === 10) {
            chPan[channel] = val;
          } else if (cc === 11) {
            chExpression[channel] = val;
          } else if (cc === 74) {
            chBright[channel] = val;
          } else if (cc === 91) {
            chEcho[channel] = val;
          } else if (cc === 93) {
            chChorus[channel] = val;
          } else if (cc === 100) {
            chRpnLsb[channel] = val;
          } else if (cc === 101) {
            chRpnMsb[channel] = val;
          } else if (cc === 64) {
            const wasHeld = chSustain[channel] >= 64;
            chSustain[channel] = val;
            if (wasHeld && val < 64) {
              flushSustainForChannel(channel, absTick);
            }
          } else if (cc === 120 || cc === 123) {
            // All Sound Off / All Notes Off
            for (const [k, n] of Array.from(activeNotes.entries())) {
              if (n.channel === channel) {
                activeNotes.delete(k);
                finishNote(n, absTick);
              }
            }
          } else if (cc === 121) {
            // Reset All Controllers
            chExpression[channel] = 127;
            chSustain[channel] = 0;
            chBend[channel] = 0;
            chMod[channel] = 0;
            chChorus[channel] = 0;
            chBright[channel] = 64;
            chBendRange[channel] = 2;
            flushSustainForChannel(channel, absTick);
          }
        } else if (eventType === 0xe0) {
          // Pitch Bend (14-bit LSB/MSB, center = 8192) scaled by RPN 00/00 bend sensitivity
          const rawBend = ((d2 & 0x7f) << 7) | (d1 & 0x7f);
          const range = chBendRange[channel] || 2;
          const semitoneBend = Number((((rawBend - 8192) / 8192) * range).toFixed(2));
          chBend[channel] = semitoneBend;
          activeNotes.forEach(active => {
            if (active.channel === channel && Math.abs(semitoneBend) > Math.abs(active.bend)) {
              active.bend = semitoneBend;
            }
          });
        } else if (eventType === 0x90 && d2 > 0) {
          const key = `${channel}:${d1}`;
          const prev = activeNotes.get(key);
          if (prev) {
            finishNote(prev, absTick);
          }
          const volScale = (chVolume[channel] / 127) * (chExpression[channel] / 127);
          const scaledVel = Math.max(18, Math.min(127, Math.round(d2 * Math.max(0.25, volScale))));
          const normPan = Number(Math.max(-1, Math.min(1, (chPan[channel] - 64) / 63)).toFixed(2));
          const normMod = Number((chMod[channel] / 127).toFixed(2));
          const normEcho = Number((chEcho[channel] / 127).toFixed(2));
          const normChorus = Number((chChorus[channel] / 127).toFixed(2));
          const normBright = Number(Math.max(-1, Math.min(1, (chBright[channel] - 64) / 63)).toFixed(2));
          activeNotes.set(key, {
            startTick: absTick,
            velocity: scaledVel,
            channel,
            note: d1,
            program: chProgram[channel],
            pan: normPan,
            bend: chBend[channel],
            mod: normMod,
            echo: normEcho,
            chorus: normChorus,
            bright: normBright,
            sustained: false,
          });
        } else if (eventType === 0x80 || (eventType === 0x90 && d2 === 0)) {
          const key = `${channel}:${d1}`;
          const prev = activeNotes.get(key);
          if (prev) {
            if (channel !== 9 && chSustain[channel] >= 64) {
              prev.sustained = true;
            } else {
              activeNotes.delete(key);
              finishNote(prev, absTick);
            }
          }
        }
      }
    }

    if (absTick > maxTrackEndTick) {
      maxTrackEndTick = absTick;
    }

    // Close any dangling NoteOn / sustained events at track end
    activeNotes.forEach(prev => {
      const endTick = Math.max(prev.startTick + Math.round(ticksPerQuarter * 0.25), absTick);
      finishNote(prev, endTick);
    });

    cursor = chunkEnd;
  }

  if (allRawNotes.length === 0) {
    throw new Error('O arquivo MIDI não contém notas musicais reproduzíveis.');
  }

  // Build sorted tempo map
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const mergedTempos: { tick: number; usPerQuarter: number }[] = [];
  for (const ev of tempoEvents) {
    const last = mergedTempos[mergedTempos.length - 1];
    if (last && last.tick === ev.tick) {
      last.usPerQuarter = ev.usPerQuarter;
    } else {
      mergedTempos.push({ ...ev });
    }
  }

  const tempoSegments: TempoSegment[] = [];
  let accumSec = 0;
  for (let i = 0; i < mergedTempos.length; i++) {
    const seg = mergedTempos[i];
    if (i > 0) {
      const prev = mergedTempos[i - 1];
      const dtTicks = seg.tick - prev.tick;
      accumSec += isSmpte
        ? dtTicks / smpteTicksPerSec
        : (dtTicks / ticksPerQuarter) * (prev.usPerQuarter / 1_000_000);
    }
    tempoSegments.push({
      tick: seg.tick,
      usPerQuarter: seg.usPerQuarter,
      secAtTick: accumSec,
    });
  }

  const ticksToSec = (targetTick: number): number => {
    let seg = tempoSegments[0];
    for (let i = 1; i < tempoSegments.length; i++) {
      if (tempoSegments[i].tick <= targetTick) {
        seg = tempoSegments[i];
      } else {
        break;
      }
    }
    const dt = Math.max(0, targetTick - seg.tick);
    return (
      seg.secAtTick +
      (isSmpte ? dt / smpteTicksPerSec : (dt / ticksPerQuarter) * (seg.usPerQuarter / 1_000_000))
    );
  };

  allRawNotes.sort((a, b) => a.tick - b.tick || b.note - a.note);
  const firstNoteSec = ticksToSec(allRawNotes[0].tick);

  const timeFiltered = allRawNotes.filter(
    raw => Math.max(0, ticksToSec(raw.tick) - firstNoteSec) < MIDI_MAX_DURATION_SEC
  );
  const chosenRaw = selectRawNotesWithinBudget(timeFiltered, maxNotes);

  const notes: MidiBgmNote[] = [];
  let maxEndSec = 0;

  for (const raw of chosenRaw) {
    const t0 = Math.max(0, ticksToSec(raw.tick) - firstNoteSec);
    if (t0 >= MIDI_MAX_DURATION_SEC) break;
    const t1 = Math.max(t0 + 0.04, ticksToSec(raw.tick + raw.durTicks) - firstNoteSec);
    const dur = Math.max(0.04, Math.min(8, t1 - t0));
    const isDrum = raw.channel === 9;
    const m = isDrum
      ? Math.max(27, Math.min(87, Math.round(raw.note)))
      : Math.max(12, Math.min(108, Math.round(raw.note)));
    const v = Number(Math.max(0.15, Math.min(1, raw.velocity / 127)).toFixed(2));
    const r: 0 | 1 | 2 | 3 = isDrum ? 3 : m < 52 ? 1 : raw.channel % 2 === 0 ? 0 : 2;

    const noteObj: MidiBgmNote = {
      t: Number(t0.toFixed(3)),
      d: Number(dur.toFixed(3)),
      m,
      v,
      r,
    };
    if (!isDrum && raw.program > 0) {
      noteObj.p = Math.max(0, Math.min(127, Math.round(raw.program)));
    }
    if (Math.abs(raw.pan) >= 0.05) {
      noteObj.pan = Number(Math.max(-1, Math.min(1, raw.pan)).toFixed(2));
    }
    if (!isDrum && Math.abs(raw.bend) >= 0.05) {
      noteObj.bend = Number(Math.max(-24, Math.min(24, raw.bend)).toFixed(2));
    }
    if (!isDrum && raw.mod >= 0.05) {
      noteObj.mod = Number(Math.max(0, Math.min(1, raw.mod)).toFixed(2));
    }
    if (Math.abs(raw.echo - 0.38) >= 0.08) {
      noteObj.echo = Number(Math.max(0, Math.min(1, raw.echo)).toFixed(2));
    }
    if (!isDrum && raw.chorus >= 0.05) {
      noteObj.chorus = Number(Math.max(0, Math.min(1, raw.chorus)).toFixed(2));
    }
    if (!isDrum && Math.abs(raw.bright) >= 0.08) {
      noteObj.bright = Number(Math.max(-1, Math.min(1, raw.bright)).toFixed(2));
    }

    notes.push(noteObj);
    if (t0 + dur > maxEndSec) {
      maxEndSec = t0 + dur;
    }
  }

  const trackEndSec = Math.max(0, ticksToSec(maxTrackEndTick) - firstNoteSec);
  const durationSec = Number(
    Math.max(0.5, Math.min(MIDI_MAX_DURATION_SEC, Math.max(maxEndSec, Math.min(maxEndSec + 0.5, trackEndSec)))).toFixed(3)
  );

  const primaryUs = mergedTempos[mergedTempos.length > 1 ? 1 : 0]?.usPerQuarter || 500000;
  const bpm = Math.max(20, Math.min(400, Math.round(60_000_000 / primaryUs)));

  const cleanFileName = filename.replace(/\.(mid|midi)$/i, '').trim();
  const displayName = (cleanFileName || discoveredTitle || 'MIDI BGM').slice(0, 64);

  return {
    name: displayName,
    durationSec,
    bpm,
    notes,
    experimental: true,
  };
}

export function parseMidiFileToCustomBgm(
  input: ArrayBuffer | Uint8Array,
  filename: string = 'musica.mid'
): CustomMidiBgm {
  return parseMidiFileWithOptions(input, filename, { maxNotes: MIDI_MAX_NOTES });
}

export function parseMidiFileRichBgm(
  input: ArrayBuffer | Uint8Array,
  filename: string = 'musica.mid'
): CustomMidiBgm {
  return parseMidiFileWithOptions(input, filename, { maxNotes: MIDI_RICH_MAX_NOTES });
}

export function sanitizeCustomMidiBgm(
  raw: unknown,
  options?: { maxNotes?: number }
): CustomMidiBgm | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.notes) || obj.notes.length === 0) return undefined;

  const maxNotes = Math.max(64, Math.min(MIDI_RICH_MAX_NOTES, options?.maxNotes ?? MIDI_MAX_NOTES));
  const cleanNotes: MidiBgmNote[] = [];
  let maxEnd = 0;
  for (const item of obj.notes.slice(0, maxNotes)) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    if (typeof n.t !== 'number' || !Number.isFinite(n.t)) continue;
    if (typeof n.d !== 'number' || !Number.isFinite(n.d)) continue;
    if (typeof n.m !== 'number' || !Number.isFinite(n.m)) continue;
    const t = Number(Math.max(0, Math.min(MIDI_MAX_DURATION_SEC, n.t)).toFixed(3));
    const d = Number(Math.max(0.04, Math.min(8, n.d)).toFixed(3));
    const m = Math.max(12, Math.min(108, Math.round(n.m)));
    const v =
      typeof n.v === 'number' && Number.isFinite(n.v)
        ? Number(Math.max(0.15, Math.min(1, n.v)).toFixed(2))
        : 0.75;
    const r: 0 | 1 | 2 | 3 = n.r === 3 ? 3 : n.r === 1 ? 1 : n.r === 2 ? 2 : 0;

    const noteObj: MidiBgmNote = { t, d, m, v, r };
    if (r !== 3 && typeof n.p === 'number' && Number.isFinite(n.p)) {
      const prog = Math.max(0, Math.min(127, Math.round(n.p)));
      if (prog > 0) noteObj.p = prog;
    }
    if (typeof n.pan === 'number' && Number.isFinite(n.pan) && Math.abs(n.pan) >= 0.05) {
      noteObj.pan = Number(Math.max(-1, Math.min(1, n.pan)).toFixed(2));
    }
    if (r !== 3 && typeof n.bend === 'number' && Number.isFinite(n.bend) && Math.abs(n.bend) >= 0.05) {
      noteObj.bend = Number(Math.max(-24, Math.min(24, n.bend)).toFixed(2));
    }
    if (r !== 3 && typeof n.mod === 'number' && Number.isFinite(n.mod) && n.mod >= 0.05) {
      noteObj.mod = Number(Math.max(0, Math.min(1, n.mod)).toFixed(2));
    }
    if (typeof n.echo === 'number' && Number.isFinite(n.echo) && n.echo >= 0 && n.echo <= 1) {
      noteObj.echo = Number(n.echo.toFixed(2));
    }
    if (r !== 3 && typeof n.chorus === 'number' && Number.isFinite(n.chorus) && n.chorus >= 0.05 && n.chorus <= 1) {
      noteObj.chorus = Number(n.chorus.toFixed(2));
    }
    if (r !== 3 && typeof n.bright === 'number' && Number.isFinite(n.bright) && Math.abs(n.bright) >= 0.08 && n.bright >= -1 && n.bright <= 1) {
      noteObj.bright = Number(n.bright.toFixed(2));
    }

    cleanNotes.push(noteObj);
    if (t + d > maxEnd) maxEnd = t + d;
  }

  if (cleanNotes.length === 0) return undefined;
  cleanNotes.sort((a, b) => a.t - b.t);

  const rawDuration =
    typeof obj.durationSec === 'number' && Number.isFinite(obj.durationSec)
      ? obj.durationSec
      : maxEnd;
  const durationSec = Number(Math.max(0.5, Math.min(MIDI_MAX_DURATION_SEC, Math.max(maxEnd, rawDuration))).toFixed(3));
  const rawBpm = typeof obj.bpm === 'number' && Number.isFinite(obj.bpm) ? obj.bpm : 120;
  const bpm = Math.max(20, Math.min(400, Math.round(rawBpm)));
  const rawName = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'MIDI BGM';

  return {
    name: rawName.slice(0, 64),
    durationSec,
    bpm,
    notes: cleanNotes,
    experimental: true,
  };
}

/**
 * Generates a compact valid Standard MIDI Format 0 binary buffer (useful for testing & preview).
 */
export function buildTestStandardMidiBytes(
  notes: { deltaTicks: number; midiNote: number; durationTicks: number; velocity?: number; channel?: number; program?: number }[],
  bpm: number = 120,
  ticksPerQuarter: number = 120
): Uint8Array {
  const usPerQuarter = Math.max(100000, Math.round(60_000_000 / Math.max(20, bpm)));
  const trackBytes: number[] = [];

  const pushVlq = (val: number) => {
    const v = Math.max(0, Math.floor(val));
    const stack: number[] = [v & 0x7f];
    let rem = v >> 7;
    while (rem > 0) {
      stack.push((rem & 0x7f) | 0x80);
      rem >>= 7;
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      trackBytes.push(stack[i]);
    }
  };

  // Tempo meta event at tick 0
  pushVlq(0);
  trackBytes.push(0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff);

  interface Ev {
    tick: number;
    order: number;
    status: number;
    d1: number;
    d2: number | null;
  }
  const evs: Ev[] = [];
  const channelPrograms = new Map<number, number>();
  let cursorTick = 0;
  for (const n of notes) {
    cursorTick += Math.max(0, n.deltaTicks);
    const ch = (n.channel ?? 0) & 0x0f;
    if (typeof n.program === 'number' && ch !== 9) {
      const p = Math.max(0, Math.min(127, Math.round(n.program)));
      if (channelPrograms.get(ch) !== p) {
        channelPrograms.set(ch, p);
        evs.push({ tick: cursorTick, order: 0, status: 0xc0 | ch, d1: p, d2: null });
      }
    }
    const vel = Math.max(1, Math.min(127, n.velocity ?? 96));
    evs.push({ tick: cursorTick, order: 2, status: 0x90 | ch, d1: n.midiNote & 0x7f, d2: vel });
    evs.push({
      tick: cursorTick + Math.max(1, n.durationTicks),
      order: 1,
      status: 0x80 | ch,
      d1: n.midiNote & 0x7f,
      d2: 0,
    });
  }
  evs.sort((a, b) => a.tick - b.tick || a.order - b.order);

  let prevTick = 0;
  for (const ev of evs) {
    pushVlq(ev.tick - prevTick);
    prevTick = ev.tick;
    if (ev.d2 === null) {
      trackBytes.push(ev.status, ev.d1);
    } else {
      trackBytes.push(ev.status, ev.d1, ev.d2);
    }
  }

  // End of Track
  pushVlq(0);
  trackBytes.push(0xff, 0x2f, 0x00);

  const out = new Uint8Array(14 + 8 + trackBytes.length);
  out.set([0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01], 0);
  out[12] = (ticksPerQuarter >> 8) & 0xff;
  out[13] = ticksPerQuarter & 0xff;
  out.set([0x4d, 0x54, 0x72, 0x6b], 14);
  const len = trackBytes.length;
  out[18] = (len >>> 24) & 0xff;
  out[19] = (len >>> 16) & 0xff;
  out[20] = (len >>> 8) & 0xff;
  out[21] = len & 0xff;
  out.set(trackBytes, 22);
  return out;
}

/**
 * Compiles a CustomMidiBgm JSON structure into a full Standard MIDI File (SMF Format 0)
 * binary buffer (.mid / .midi) preserving track title, BPM tempo, GM instruments,
 * stereo pan, percussion channel 9, and note timing.
 */
export function compileCustomMidiBgmToStandardMidiBytes(rawBgm: CustomMidiBgm): Uint8Array {
  const bgm = sanitizeCustomMidiBgm(rawBgm, { maxNotes: MIDI_RICH_MAX_NOTES });
  if (!bgm) {
    throw new Error('Dados MIDI JSON inválidos ou sem notas para compilar em .midi.');
  }

  const ticksPerQuarter = 480;
  const bpm = Math.max(20, Math.min(400, Math.round(bgm.bpm || 120)));
  const usPerQuarter = Math.max(150000, Math.min(3_000_000, Math.round(60_000_000 / bpm)));
  const secToTicks = (sec: number): number =>
    Math.max(0, Math.round((sec * bpm * ticksPerQuarter) / 60));

  const trackBytes: number[] = [];
  const pushVlq = (val: number) => {
    const v = Math.max(0, Math.floor(val));
    const stack: number[] = [v & 0x7f];
    let rem = v >> 7;
    while (rem > 0) {
      stack.push((rem & 0x7f) | 0x80);
      rem >>= 7;
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      trackBytes.push(stack[i]);
    }
  };

  // Sequence / Track Name meta event (0xFF 0x03)
  const titleAscii = Array.from(bgm.name || 'MIDI BGM')
    .map(ch => ch.charCodeAt(0))
    .filter(code => code >= 32 && code < 127)
    .slice(0, 48);
  if (titleAscii.length > 0) {
    pushVlq(0);
    trackBytes.push(0xff, 0x03);
    pushVlq(titleAscii.length);
    trackBytes.push(...titleAscii);
  }

  // Tempo meta event (0xFF 0x51 0x03)
  pushVlq(0);
  trackBytes.push(
    0xff,
    0x51,
    0x03,
    (usPerQuarter >> 16) & 0xff,
    (usPerQuarter >> 8) & 0xff,
    usPerQuarter & 0xff
  );

  // Assign melodic MIDI channels (skipping channel 9 which is reserved for GM Percussion)
  const MELODIC_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  const roleDefaultPrograms: Record<0 | 1 | 2, number> = { 0: 80, 1: 38, 2: 81 };
  const channelByProgramAndRole = new Map<string, number>();
  const currentChannelProgram = new Map<number, number>();
  const currentChannelPan = new Map<number, number>();
  const currentChannelMod = new Map<number, number>();
  const currentChannelEcho = new Map<number, number>();
  const currentChannelChorus = new Map<number, number>();
  const currentChannelBright = new Map<number, number>();

  const allocateMelodicChannel = (role: 0 | 1 | 2, prog: number): number => {
    const key = `${role}:${prog}`;
    const existing = channelByProgramAndRole.get(key);
    if (existing !== undefined) return existing;
    if (channelByProgramAndRole.size < MELODIC_CHANNELS.length) {
      const ch = MELODIC_CHANNELS[channelByProgramAndRole.size];
      channelByProgramAndRole.set(key, ch);
      return ch;
    }
    return role === 1 ? 1 : role === 2 ? 2 : 0;
  };

  interface MidiTickEvent {
    tick: number;
    order: number; // 0 = Program/CC, 1 = NoteOff, 2 = NoteOn
    status: number;
    d1: number;
    d2: number | null;
  }

  const events: MidiTickEvent[] = [];
  let maxEndTick = secToTicks(bgm.durationSec);

  for (const n of bgm.notes) {
    const isDrum = n.r === 3;
    const melodicRole: 0 | 1 | 2 = n.r === 1 ? 1 : n.r === 2 ? 2 : 0;
    const targetProg = isDrum ? 0 : n.p ?? roleDefaultPrograms[melodicRole];
    const ch = isDrum ? 9 : allocateMelodicChannel(melodicRole, targetProg);
    const startTick = secToTicks(n.t);

    if (!isDrum && currentChannelProgram.get(ch) !== targetProg) {
      currentChannelProgram.set(ch, targetProg);
      events.push({ tick: startTick, order: 0, status: 0xc0 | ch, d1: targetProg & 0x7f, d2: null });
    }
    if (typeof n.pan === 'number') {
      const panByte = Math.max(0, Math.min(127, Math.round(n.pan * 63 + 64)));
      if (currentChannelPan.get(ch) !== panByte) {
        currentChannelPan.set(ch, panByte);
        events.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 10, d2: panByte });
      }
    }
    if (typeof n.mod === 'number') {
      const modByte = Math.max(0, Math.min(127, Math.round(n.mod * 127)));
      if ((currentChannelMod.get(ch) ?? 0) !== modByte) {
        currentChannelMod.set(ch, modByte);
        events.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 1, d2: modByte });
      }
    }
    if (typeof n.echo === 'number') {
      const echoByte = Math.max(0, Math.min(127, Math.round(n.echo * 127)));
      if ((currentChannelEcho.get(ch) ?? 64) !== echoByte) {
        currentChannelEcho.set(ch, echoByte);
        events.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 91, d2: echoByte });
      }
    }
    if (!isDrum && typeof n.chorus === 'number') {
      const chorusByte = Math.max(0, Math.min(127, Math.round(n.chorus * 127)));
      if ((currentChannelChorus.get(ch) ?? 0) !== chorusByte) {
        currentChannelChorus.set(ch, chorusByte);
        events.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 93, d2: chorusByte });
      }
    }
    if (!isDrum && typeof n.bright === 'number') {
      const brightByte = Math.max(0, Math.min(127, Math.round(n.bright * 63 + 64)));
      if ((currentChannelBright.get(ch) ?? 64) !== brightByte) {
        currentChannelBright.set(ch, brightByte);
        events.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 74, d2: brightByte });
      }
    }

    const midiNote = Math.max(12, Math.min(108, Math.round(n.m)));
    const vel = Math.max(1, Math.min(127, Math.round((n.v ?? 0.75) * 127)));
    const durTicks = Math.max(12, secToTicks(n.d));
    const endTick = startTick + durTicks;
    if (endTick > maxEndTick) {
      maxEndTick = endTick;
    }

    events.push({ tick: startTick, order: 2, status: 0x90 | ch, d1: midiNote, d2: vel });
    events.push({ tick: endTick, order: 1, status: 0x80 | ch, d1: midiNote, d2: 0 });
  }

  events.sort((a, b) => a.tick - b.tick || a.order - b.order || a.d1 - b.d1);

  let prevTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - prevTick);
    pushVlq(delta);
    prevTick = ev.tick;
    if (ev.d2 === null) {
      trackBytes.push(ev.status, ev.d1);
    } else {
      trackBytes.push(ev.status, ev.d1, ev.d2);
    }
  }

  // End of Track meta event (0xFF 0x2F 0x00)
  const eotDelta = Math.max(0, maxEndTick - prevTick);
  pushVlq(eotDelta);
  trackBytes.push(0xff, 0x2f, 0x00);

  const out = new Uint8Array(14 + 8 + trackBytes.length);
  out.set([0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01], 0);
  out[12] = (ticksPerQuarter >> 8) & 0xff;
  out[13] = ticksPerQuarter & 0xff;
  out.set([0x4d, 0x54, 0x72, 0x6b], 14);
  const len = trackBytes.length;
  out[18] = (len >>> 24) & 0xff;
  out[19] = (len >>> 16) & 0xff;
  out[20] = (len >>> 8) & 0xff;
  out[21] = len & 0xff;
  out.set(trackBytes, 22);
  return out;
}

/**
 * Validates JSON MIDI data (string or object), compiles it into binary Standard MIDI (.mid)
 * bytes, and parses the compiled binary back into playable CustomMidiBgm.
 */
export function compileCloudMidiJsonToMidiExecution(
  rawJsonOrObj: unknown,
  fallbackFilename?: string
): { compiledMidiBytes: Uint8Array; bgm: CustomMidiBgm } | null {
  try {
    const parsedInput =
      typeof rawJsonOrObj === 'string' ? JSON.parse(rawJsonOrObj) : rawJsonOrObj;
    const sanitized = sanitizeCustomMidiBgm(parsedInput);
    if (!sanitized) return null;
    const compiledMidiBytes = compileCustomMidiBgmToStandardMidiBytes(sanitized);
    const filename =
      fallbackFilename && fallbackFilename.trim()
        ? fallbackFilename.trim()
        : `${sanitized.name}.mid`;
    const bgm = parseMidiFileToCustomBgm(compiledMidiBytes, filename);
    return { compiledMidiBytes, bgm };
  } catch {
    return null;
  }
}
