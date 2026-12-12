/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CustomMidiBgm, parseMidiFileRichBgm } from './midiBgm.ts';

export type SonicMidiTrack = 'ice_cap' | 'starman' | 'bonus' | 'credits';

const FILE_TO_TRACK: Record<string, SonicMidiTrack> = {
  'ice-cap-zone-act-1-18-': 'ice_cap',
  starman: 'starman',
  bonus: 'bonus',
  credits: 'credits',
};

const PARSED_MIDI_MAP = new Map<SonicMidiTrack, CustomMidiBgm>();

function decodeInlineDataUrlToBytes(dataUrl: string): Uint8Array | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  try {
    if (meta.includes(';base64')) {
      const bin = atob(payload);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    const decoded = decodeURIComponent(payload);
    const out = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      out[i] = decoded.charCodeAt(i) & 0xff;
    }
    return out;
  } catch {
    return null;
  }
}

try {
  const modules = import.meta.glob('./midiLevels/*.mid', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;

  for (const [modPath, inlineVal] of Object.entries(modules)) {
    const filename = modPath.split('/').pop() || '';
    const stem = filename.replace(/\.(mid|midi)$/i, '').trim();
    const mapped = FILE_TO_TRACK[stem];
    if (!mapped || typeof inlineVal !== 'string') continue;
    const bytes = decodeInlineDataUrlToBytes(inlineVal);
    if (bytes && bytes.byteLength >= 14) {
      try {
        const parsed = parseMidiFileRichBgm(bytes, filename);
        if (parsed.notes.length > 0) {
          PARSED_MIDI_MAP.set(mapped, parsed);
        }
      } catch {
        // Ignore malformed MIDI
      }
    }
  }
} catch {
  // Fallback safely to procedural FM synthesis
}

export function getSonicRepoMidi(track: SonicMidiTrack): CustomMidiBgm | null {
  const cached = PARSED_MIDI_MAP.get(track);
  if (!cached) return null;
  return {
    ...cached,
    notes: cached.notes.map(n => ({ ...n })),
  };
}
