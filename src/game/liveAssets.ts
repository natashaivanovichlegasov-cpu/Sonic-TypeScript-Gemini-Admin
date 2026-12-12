/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { FirestoreUpdateFile, LiveVisualPatch } from './types.ts';

export interface HydratedAssetBase {
  path: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  sizeBytes: number;
}

export interface HydratedImageAsset extends HydratedAssetBase {
  kind: 'image';
  image: HTMLImageElement;
}

export interface HydratedAudioAsset extends HydratedAssetBase {
  kind: 'audio';
  audio: HTMLAudioElement;
}

export interface HydratedDataAsset extends HydratedAssetBase {
  kind: 'data';
  text: string;
  json?: unknown;
}

export type HydratedAsset = HydratedImageAsset | HydratedAudioAsset | HydratedDataAsset;

export interface LiveAssetBundle {
  assetsByPath: Map<string, HydratedAsset>;
  imagesByPath: Map<string, HydratedImageAsset>;
  audiosByPath: Map<string, HydratedAudioAsset>;
  dataByPath: Map<string, HydratedDataAsset>;
  bannerImage: HydratedImageAsset | null;
  backgroundImage: HydratedImageAsset | null;
  playerSprite: HydratedImageAsset | null;
  ringSprite: HydratedImageAsset | null;
  dispose: () => void;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bytes = base64ToUint8Array(base64);
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  return new Blob([buffer], { type: mimeType || 'application/octet-stream' });
}

function loadHtmlImageFromUrl(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar HTMLImageElement a partir de Blob.'));
    img.src = objectUrl;
  });
}

export function createEmptyAssetBundle(): LiveAssetBundle {
  return {
    assetsByPath: new Map(),
    imagesByPath: new Map(),
    audiosByPath: new Map(),
    dataByPath: new Map(),
    bannerImage: null,
    backgroundImage: null,
    playerSprite: null,
    ringSprite: null,
    dispose: () => {},
  };
}

export async function hydrateManifestAssets(
  files: FirestoreUpdateFile[],
  visuals?: LiveVisualPatch
): Promise<LiveAssetBundle> {
  const assetsByPath = new Map<string, HydratedAsset>();
  const imagesByPath = new Map<string, HydratedImageAsset>();
  const audiosByPath = new Map<string, HydratedAudioAsset>();
  const dataByPath = new Map<string, HydratedDataAsset>();
  const objectUrls: string[] = [];
  const audioInstances: HTMLAudioElement[] = [];

  for (const file of files) {
    if (!file || !file.path || typeof file.base64 !== 'string' || !file.base64) continue;
    const mimeType = file.mimeType || 'application/octet-stream';
    const blob = base64ToBlob(file.base64, mimeType);
    const objectUrl = URL.createObjectURL(blob);
    objectUrls.push(objectUrl);

    const lowerMime = mimeType.toLowerCase();
    if (lowerMime.startsWith('image/')) {
      try {
        const image = await loadHtmlImageFromUrl(objectUrl);
        const entry: HydratedImageAsset = {
          kind: 'image',
          path: file.path,
          mimeType,
          blob,
          objectUrl,
          sizeBytes: blob.size,
          image,
        };
        assetsByPath.set(file.path, entry);
        imagesByPath.set(file.path, entry);
      } catch {
        // Ignore malformed image payload gracefully
      }
      continue;
    }

    if (lowerMime.startsWith('audio/')) {
      const audio = new Audio(objectUrl);
      audio.preload = 'auto';
      audioInstances.push(audio);
      const entry: HydratedAudioAsset = {
        kind: 'audio',
        path: file.path,
        mimeType,
        blob,
        objectUrl,
        sizeBytes: blob.size,
        audio,
      };
      assetsByPath.set(file.path, entry);
      audiosByPath.set(file.path, entry);
      continue;
    }

    const bytes = base64ToUint8Array(file.base64);
    const text = new TextDecoder('utf-8').decode(bytes);
    let json: unknown;
    if (lowerMime.includes('json') || file.path.toLowerCase().endsWith('.json')) {
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
    }
    const entry: HydratedDataAsset = {
      kind: 'data',
      path: file.path,
      mimeType,
      blob,
      objectUrl,
      sizeBytes: blob.size,
      text,
      json,
    };
    assetsByPath.set(file.path, entry);
    dataByPath.set(file.path, entry);
  }

  const findImageByHint = (explicitPath?: string, keywords: string[] = []): HydratedImageAsset | null => {
    if (explicitPath) {
      const exact = imagesByPath.get(explicitPath);
      if (exact) return exact;
    }
    for (const [path, asset] of imagesByPath.entries()) {
      const lower = path.toLowerCase();
      if (keywords.some(kw => lower.includes(kw))) {
        return asset;
      }
    }
    return null;
  };

  const bannerImage = findImageByHint(visuals?.bannerSvgPath, [
    'banner',
    'emblem',
    'badge',
    'logo',
    'hud',
  ]);
  const backgroundImage = findImageByHint(visuals?.backgroundImagePath, [
    'background',
    'backdrop',
    'sky',
    'bg_',
    '/bg',
  ]);
  const playerSprite = findImageByHint(visuals?.playerSpritePath, [
    'sonic',
    'tails',
    'knuckles',
    'player',
    'hero',
  ]);
  const ringSprite = findImageByHint(undefined, ['ring']);

  return {
    assetsByPath,
    imagesByPath,
    audiosByPath,
    dataByPath,
    bannerImage,
    backgroundImage,
    playerSprite,
    ringSprite,
    dispose: () => {
      for (const a of audioInstances) {
        try {
          a.pause();
          a.src = '';
        } catch {
          // ignore
        }
      }
      for (const url of objectUrls) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      }
    },
  };
}
