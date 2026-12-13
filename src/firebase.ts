/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  FirestoreUpdateFile,
  GameUpdateManifest,
  GeneratedFileItem,
  GeneratedUpdatePayload,
  LivePatchData,
} from './game/types.ts';

export const ADMIN_EMAIL = 'natashaivanovichlegasov@gmail.com';
export const FIRESTORE_INLINE_LIMIT_BYTES = 700 * 1024; // 700 KB
const MAX_SINGLE_FILE_RAW_BYTES = 700 * 1024; // Keeps single subcollection doc well below 1 MiB

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isVerifiedAdminUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

function sanitizeVersion(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 32);
  return cleaned || `1.0.${Date.now() % 10000}`;
}

function sanitizeRelativeFilePath(rawPath: string, index: number): string {
  const normalized = rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter(seg => seg && seg !== '.' && seg !== '..')
    .map(seg => seg.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .join('/')
    .slice(0, 256);
  return normalized || `asset_${index}.txt`;
}

function inferMimeTypeFromPath(relPath: string): string {
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.webm')) return 'audio/webm';
  if (lower.endsWith('.mid') || lower.endsWith('.midi')) return 'audio/midi';
  if (lower.endsWith('.json')) return 'application/json';
  return 'text/plain; charset=utf-8';
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function textToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

function estimateBase64DecodedBytes(b64: string): number {
  const clean = b64.replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

function normalizeFileToFirestoreObject(
  file: GeneratedFileItem,
  index: number
): FirestoreUpdateFile {
  const path = sanitizeRelativeFilePath(file.path, index);
  let mimeType = (file.contentType || '').trim();
  let base64 = '';

  const rawContent = file.content ?? '';
  if (rawContent.startsWith('data:')) {
    const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?(?:;(base64))?,(.*)$/s.exec(rawContent);
    if (match) {
      if (!mimeType && match[1]) {
        mimeType = match[1].trim();
      }
      if (match[2] === 'base64') {
        base64 = match[3].replace(/\s+/g, '');
      } else {
        base64 = textToBase64(decodeURIComponent(match[3]));
      }
    } else {
      base64 = textToBase64(rawContent);
    }
  } else if (file.encoding?.toLowerCase() === 'base64') {
    base64 = rawContent.replace(/\s+/g, '');
  } else {
    base64 = textToBase64(rawContent);
  }

  if (!mimeType) {
    mimeType = inferMimeTypeFromPath(path);
  }
  mimeType = mimeType.slice(0, 128);

  const sizeBytes = estimateBase64DecodedBytes(base64);
  if (sizeBytes > MAX_SINGLE_FILE_RAW_BYTES || base64.length > 950000) {
    throw new Error(
      `O arquivo "${path}" (${Math.round(sizeBytes / 1024)} KB) excede o limite de 700 KB por documento da subcoleção do Firestore.`
    );
  }

  return {
    path,
    mimeType,
    base64,
    sizeBytes,
  };
}

function sanitizePatchData(raw: LivePatchData | undefined): LivePatchData {
  if (!raw || typeof raw !== 'object') return {};
  const out: LivePatchData = {};
  if (typeof raw.renderScale === 'number' && Number.isFinite(raw.renderScale)) {
    out.renderScale = Math.max(1, Math.min(4, raw.renderScale));
  }
  if (raw.physics && typeof raw.physics === 'object') {
    out.physics = {};
    if (typeof raw.physics.topSpeed === 'number' && Number.isFinite(raw.physics.topSpeed)) {
      out.physics.topSpeed = Math.max(3, Math.min(14, raw.physics.topSpeed));
    }
    if (typeof raw.physics.gravity === 'number' && Number.isFinite(raw.physics.gravity)) {
      out.physics.gravity = Math.max(0.08, Math.min(0.45, raw.physics.gravity));
    }
    if (typeof raw.physics.jumpForce === 'number' && Number.isFinite(raw.physics.jumpForce)) {
      out.physics.jumpForce = Math.max(-11, Math.min(-4, raw.physics.jumpForce));
    }
    if (typeof raw.physics.spinDashBoost === 'number' && Number.isFinite(raw.physics.spinDashBoost)) {
      out.physics.spinDashBoost = Math.max(5, Math.min(14, raw.physics.spinDashBoost));
    }
    if (typeof raw.physics.acceleration === 'number' && Number.isFinite(raw.physics.acceleration)) {
      out.physics.acceleration = Math.max(0.02, Math.min(0.25, raw.physics.acceleration));
    }
    if (typeof raw.physics.friction === 'number' && Number.isFinite(raw.physics.friction)) {
      out.physics.friction = Math.max(0.01, Math.min(0.25, raw.physics.friction));
    }
  }
  if (raw.gameplay && typeof raw.gameplay === 'object') {
    out.gameplay = {};
    if (typeof raw.gameplay.startingLives === 'number' && Number.isFinite(raw.gameplay.startingLives)) {
      out.gameplay.startingLives = Math.max(1, Math.min(99, Math.floor(raw.gameplay.startingLives)));
    }
    if (typeof raw.gameplay.enemyScore === 'number' && Number.isFinite(raw.gameplay.enemyScore)) {
      out.gameplay.enemyScore = Math.max(50, Math.min(5000, Math.floor(raw.gameplay.enemyScore)));
    }
    if (typeof raw.gameplay.ringValue === 'number' && Number.isFinite(raw.gameplay.ringValue)) {
      out.gameplay.ringValue = Math.max(1, Math.min(10, Math.floor(raw.gameplay.ringValue)));
    }
    if (typeof raw.gameplay.motd === 'string') {
      out.gameplay.motd = raw.gameplay.motd.trim().slice(0, 140);
    }
  }
  if (raw.visuals && typeof raw.visuals === 'object') {
    out.visuals = {};
    if (typeof raw.visuals.updateTitle === 'string') {
      out.visuals.updateTitle = raw.visuals.updateTitle.trim().slice(0, 80);
    }
    if (typeof raw.visuals.updateCode === 'string') {
      out.visuals.updateCode = raw.visuals.updateCode.trim().slice(0, 40);
    }
    if (typeof raw.visuals.skyTop === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.skyTop)) {
      out.visuals.skyTop = raw.visuals.skyTop;
    }
    if (typeof raw.visuals.skyBottom === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.skyBottom)) {
      out.visuals.skyBottom = raw.visuals.skyBottom;
    }
    if (typeof raw.visuals.hudAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.hudAccent)) {
      out.visuals.hudAccent = raw.visuals.hudAccent;
    }
    if (typeof raw.visuals.particleScale === 'number' && Number.isFinite(raw.visuals.particleScale)) {
      out.visuals.particleScale = Math.max(0.5, Math.min(4, raw.visuals.particleScale));
    }
    if (typeof raw.visuals.particleColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.particleColor)) {
      out.visuals.particleColor = raw.visuals.particleColor;
    }
    if (typeof raw.visuals.ringParticleColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.ringParticleColor)) {
      out.visuals.ringParticleColor = raw.visuals.ringParticleColor;
    }
    if (typeof raw.visuals.renderScale === 'number' && Number.isFinite(raw.visuals.renderScale)) {
      out.visuals.renderScale = Math.max(1, Math.min(4, raw.visuals.renderScale));
    }
    if (typeof raw.visuals.afterimages === 'boolean') {
      out.visuals.afterimages = raw.visuals.afterimages;
    }
    if (typeof raw.visuals.enhancedGraphics === 'boolean') {
      out.visuals.enhancedGraphics = raw.visuals.enhancedGraphics;
    }
    if (typeof raw.visuals.bannerSvgPath === 'string') {
      out.visuals.bannerSvgPath = raw.visuals.bannerSvgPath.trim().slice(0, 120);
    }
    if (typeof raw.visuals.backgroundImagePath === 'string') {
      out.visuals.backgroundImagePath = raw.visuals.backgroundImagePath.trim().slice(0, 120);
    }
    if (typeof raw.visuals.playerSpritePath === 'string') {
      out.visuals.playerSpritePath = raw.visuals.playerSpritePath.trim().slice(0, 120);
    }
  }
  if (Array.isArray(raw.stageOverrides)) {
    out.stageOverrides = raw.stageOverrides.slice(0, 5);
  }
  return out;
}

export async function publishGameUpdateToFirebase(
  payload: GeneratedUpdatePayload,
  promptSummary: string
): Promise<{
  version: string;
  historyDocId: string;
  files: FirestoreUpdateFile[];
  filesStorageMode: 'document' | 'subcollection';
  estimatedBytes: number;
}> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    throw new Error('Faça login com a conta de administrador verificada para publicar no Firebase.');
  }

  const version = sanitizeVersion(payload.version);
  const notes = (payload.notes || 'Atualização aplicada via Gemini.').trim().slice(0, 2000);
  const cleanSummary = promptSummary.trim().slice(0, 500);
  const patchData = sanitizePatchData(payload.patchData);

  const rawFiles = Array.isArray(payload.files) ? payload.files.slice(0, 16) : [];
  const fileObjects: FirestoreUpdateFile[] = [];

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    if (!file || typeof file.content !== 'string' || !file.path) continue;
    fileObjects.push(normalizeFileToFirestoreObject(file, i));
  }

  const historyDocId = `v_${version.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 128);

  const estimatedBytes = new TextEncoder().encode(
    JSON.stringify({
      version,
      notes,
      promptSummary: cleanSummary,
      patchData,
      files: fileObjects,
      authorUid: user.uid,
    })
  ).length;

  const useSubcollection =
    fileObjects.length > 0 && estimatedBytes > FIRESTORE_INLINE_LIMIT_BYTES;
  const filesStorageMode: 'document' | 'subcollection' = useSubcollection
    ? 'subcollection'
    : 'document';

  const manifestFiles: FirestoreUpdateFile[] = useSubcollection
    ? fileObjects.map((f, idx) => ({
        path: f.path,
        mimeType: f.mimeType,
        base64: '',
        sizeBytes: f.sizeBytes ?? estimateBase64DecodedBytes(f.base64),
        subcollectionDocId: `f_${idx}`,
      }))
    : fileObjects;

  // 1. Write historical version document first (required parent for Master Gate if subcollection is used)
  const historyPath = `game_updates/${historyDocId}`;
  try {
    await setDoc(doc(db, 'game_updates', historyDocId), {
      version,
      notes,
      promptSummary: cleanSummary,
      patchData,
      files: manifestFiles,
      filesStorageMode,
      ...(useSubcollection ? { filesSourceDocId: historyDocId } : {}),
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, historyPath);
  }

  // 2. If > 700 KB, store each { path, mimeType, base64 } file in game_updates/{historyDocId}/files/{fileId}
  if (useSubcollection) {
    for (let i = 0; i < fileObjects.length; i++) {
      const fileObj = fileObjects[i];
      const fileDocId = `f_${i}`;
      const subPath = `game_updates/${historyDocId}/files/${fileDocId}`;
      try {
        await setDoc(doc(db, 'game_updates', historyDocId, 'files', fileDocId), {
          path: fileObj.path,
          mimeType: fileObj.mimeType,
          base64: fileObj.base64,
          sizeBytes: fileObj.sizeBytes ?? estimateBase64DecodedBytes(fileObj.base64),
          orderIndex: i,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, subPath);
      }
    }
  }

  // 3. Publish/update 'latest' live document last so active listeners see complete subcollection data immediately
  const latestPath = 'game_updates/latest';
  const latestRef = doc(db, 'game_updates', 'latest');
  try {
    const existingSnap = await getDoc(latestRef);
    const baseFields = {
      version,
      notes,
      promptSummary: cleanSummary,
      patchData,
      files: manifestFiles,
      filesStorageMode,
      ...(useSubcollection ? { filesSourceDocId: historyDocId } : {}),
      authorUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(latestRef, baseFields);
    } else {
      await setDoc(latestRef, {
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, latestPath);
  }

  return {
    version,
    historyDocId,
    files: fileObjects,
    filesStorageMode,
    estimatedBytes,
  };
}

async function hydrateManifestFiles(
  data: Partial<GameUpdateManifest>,
  docId: string
): Promise<FirestoreUpdateFile[]> {
  const rawFiles = Array.isArray(data.files) ? data.files : [];
  if (data.filesStorageMode !== 'subcollection') {
    return rawFiles.map((f, idx) => {
      const legacy = f as FirestoreUpdateFile & {
        contentType?: string;
        inlineText?: string;
      };
      const path = legacy.path || `asset_${idx}.txt`;
      const mimeType = legacy.mimeType || legacy.contentType || inferMimeTypeFromPath(path);
      const base64 =
        typeof legacy.base64 === 'string' && legacy.base64
          ? legacy.base64
          : typeof legacy.inlineText === 'string'
          ? textToBase64(legacy.inlineText)
          : '';
      return {
        path,
        mimeType,
        base64,
        sizeBytes: legacy.sizeBytes ?? estimateBase64DecodedBytes(base64),
        subcollectionDocId: legacy.subcollectionDocId,
      };
    });
  }

  const sourceDocId = data.filesSourceDocId || docId;
  const hydrated = await Promise.all(
    rawFiles.map(async (f, idx) => {
      const subId = f.subcollectionDocId || `f_${idx}`;
      if (f.base64) return f;
      const subPath = `game_updates/${sourceDocId}/files/${subId}`;
      try {
        const snap = await getDoc(doc(db, 'game_updates', sourceDocId, 'files', subId));
        if (snap.exists()) {
          const subData = snap.data() as Partial<FirestoreUpdateFile>;
          return {
            path: subData.path || f.path || `asset_${idx}.txt`,
            mimeType: subData.mimeType || f.mimeType || 'application/octet-stream',
            base64: subData.base64 || '',
            sizeBytes: subData.sizeBytes ?? f.sizeBytes,
            subcollectionDocId: subId,
          };
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, subPath);
      }
      return {
        path: f.path || `asset_${idx}.txt`,
        mimeType: f.mimeType || 'application/octet-stream',
        base64: '',
        sizeBytes: f.sizeBytes ?? 0,
        subcollectionDocId: subId,
      };
    })
  );

  return hydrated;
}

export function subscribeToLatestGameUpdate(
  onUpdate: (manifest: GameUpdateManifest | null) => void,
  onError?: (err: Error) => void
): () => void {
  const latestPath = 'game_updates/latest';
  const latestRef = doc(db, 'game_updates', 'latest');
  let seq = 0;

  return onSnapshot(
    latestRef,
    snapshot => {
      const currentSeq = ++seq;
      if (!snapshot.exists()) {
        onUpdate(null);
        return;
      }
      const data = snapshot.data() as Partial<GameUpdateManifest>;
      if (!data || typeof data.version !== 'string' || !data.patchData) {
        return;
      }

      void hydrateManifestFiles(data, snapshot.id)
        .then(files => {
          if (currentSeq !== seq) return;
          onUpdate({
            version: data.version!,
            notes: data.notes || '',
            promptSummary: data.promptSummary,
            patchData: data.patchData!,
            files,
            filesStorageMode: data.filesStorageMode ?? 'document',
            filesSourceDocId: data.filesSourceDocId,
            authorUid: data.authorUid || '',
          });
        })
        .catch(err => {
          onError?.(err instanceof Error ? err : new Error(String(err)));
        });
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.GET, latestPath);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
