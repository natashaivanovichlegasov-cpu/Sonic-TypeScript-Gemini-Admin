/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SonicMusicTrack } from './audio.ts';

export interface SoundTestEntry {
  code: string;
  track: SonicMusicTrack;
  label: string;
  subtitle: string;
  source: 'FM' | 'MIDI';
}

export const SONIC_SOUND_TEST_CATALOG: readonly SoundTestEntry[] = [
  {
    code: '01',
    track: 'green_hill',
    label: 'Green Hill Zone',
    subtitle: 'Tema ensolarado clássico de abertura',
    source: 'FM',
  },
  {
    code: '02',
    track: 'marble',
    label: 'Marble Zone',
    subtitle: 'Ruínas antigas e câmaras de lava',
    source: 'FM',
  },
  {
    code: '03',
    track: 'ice_cap',
    label: 'Ice Cap Zone (Act 1)',
    subtitle: 'MIDI original importado de Super Mario TypeScript',
    source: 'MIDI',
  },
  {
    code: '04',
    track: 'star_light',
    label: 'Star Light Zone',
    subtitle: 'Melodia noturna das torres iluminadas',
    source: 'FM',
  },
  {
    code: '05',
    track: 'boss',
    label: 'Dr. Eggman Boss',
    subtitle: 'Confronto tenso contra o Eggmobile',
    source: 'FM',
  },
  {
    code: '06',
    track: 'invincible',
    label: 'Invencibilidade / Estrela',
    subtitle: 'MIDI acelerado ao quebrar monitor de estrelas',
    source: 'MIDI',
  },
  {
    code: '07',
    track: 'super_sonic',
    label: 'Super Sonic',
    subtitle: 'Tema dourado das 7 Esmeraldas do Caos',
    source: 'FM',
  },
  {
    code: '08',
    track: 'act_clear',
    label: 'Act Clear Fanfare',
    subtitle: 'Fanfarra de vitória ao passar pela placa',
    source: 'FM',
  },
  {
    code: '09',
    track: 'title',
    label: 'Title Screen',
    subtitle: 'Tema de abertura Sonic TypeScript',
    source: 'FM',
  },
  {
    code: '0A',
    track: 'credits',
    label: 'Ending Credits',
    subtitle: 'Tema de encerramento (MIDI)',
    source: 'MIDI',
  },
];
