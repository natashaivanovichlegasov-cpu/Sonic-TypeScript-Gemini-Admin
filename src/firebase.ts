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
import {
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadString,
} from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  GameUpdateManifest,
  GeneratedUpdatePayload,
  LivePatchData,
  UploadedUpdateFileMeta,
} from './game/types.ts';

export const ADMIN_EMAIL = 'natashaivanovichlegasov@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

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

function sanitizeRelativeStoragePath(rawPath: string, index: number): string {
  const normalized = rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter(seg => seg && seg !== '.' && seg !== '..')
    .map(seg => seg.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .join('/');
  return normalized || `asset_${index}.txt`;
}

function sanitizePatchData(raw: LivePatchData | undefined): LivePatchData {
  if (!raw || typeof raw !== 'object') return {};
  const out: LivePatchData = {};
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
    if (typeof raw.visuals.skyTop === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.skyTop)) {
      out.visuals.skyTop = raw.visuals.skyTop;
    }
    if (typeof raw.visuals.skyBottom === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.skyBottom)) {
      out.visuals.skyBottom = raw.visuals.skyBottom;
    }
    if (typeof raw.visuals.hudAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.visuals.hudAccent)) {
      out.visuals.hudAccent = raw.visuals.hudAccent;
    }
    if (typeof raw.visuals.bannerSvgPath === 'string') {
      out.visuals.bannerSvgPath = raw.visuals.bannerSvgPath.trim().slice(0, 120);
    }
  }
  if (Array.isArray(raw.stageOverrides)) {
    out.stageOverrides = raw.stageOverrides.slice(0, 5);
  }
  return out;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), ms);
    promise
      .then(val => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch(err => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

export async function publishGameUpdateToFirebase(
  payload: GeneratedUpdatePayload,
  promptSummary: string
): Promise<{
  version: string;
  historyDocId: string;
  uploadedFiles: UploadedUpdateFileMeta[];
  storageWarning?: string;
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
  const uploadedFiles: UploadedUpdateFileMeta[] = [];
  let storageUnavailable = false;
  let storageWarning: string | undefined;
  let totalInlineBytes = 0;

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    if (!file || typeof file.content !== 'string' || !file.path) continue;
    const relPath = sanitizeRelativeStoragePath(file.path, i);
    const fullStoragePath = `updates/${version}/${relPath}`;
    const fileRef = storageRef(storage, fullStoragePath);

    const contentType =
      file.contentType ||
      (relPath.endsWith('.svg')
        ? 'image/svg+xml'
        : relPath.endsWith('.json')
        ? 'application/json'
        : 'text/plain; charset=utf-8');

    const isDataUrl = file.content.startsWith('data:');
    const isBase64 = file.encoding?.toLowerCase() === 'base64';

    if (!storageUnavailable) {
      try {
        await withTimeout(
          uploadString(
            fileRef,
            file.content,
            isDataUrl ? 'data_url' : isBase64 ? 'base64' : 'raw',
            { contentType }
          ),
          10000,
          'Tempo limite excedido ao conectar ao Firebase Storage.'
        );
        const downloadUrl = await withTimeout(
          getDownloadURL(fileRef),
          8000,
          'Tempo limite excedido ao obter URL do Firebase Storage.'
        );

        uploadedFiles.push({
          path: relPath,
          storagePath: fullStoragePath,
          downloadUrl,
          contentType,
          sizeBytes: file.content.length,
          storedIn: 'firebase_storage',
        });
        continue;
      } catch (storageErr) {
        storageUnavailable = true;
        const rawMsg = storageErr instanceof Error ? storageErr.message : String(storageErr);
        const bucketName = firebaseConfig.storageBucket || `${firebaseConfig.projectId}.firebasestorage.app`;
        if (
          rawMsg.includes('storage/unknown') ||
          rawMsg.includes('storage/bucket-not-found') ||
          rawMsg.includes('storage/project-not-found')
        ) {
          storageWarning = `O bucket Firebase Storage (${bucketName}) ainda não foi ativado no Console do Firebase (erro 404 / storage/unknown). Ative o Storage no Console do Firebase para salvar os arquivos diretamente em updates/${version}/. O patch e os metadados foram publicados no Firestore normalmente.`;
        } else if (rawMsg.includes('storage/unauthorized')) {
          storageWarning = `Sem permissão de escrita nas regras do Firebase Storage (${bucketName}) para updates/${version}/. Revise as regras do Storage no Console do Firebase. O patch foi publicado no Firestore normalmente.`;
        } else {
          storageWarning = `Falha no envio ao Firebase Storage (${rawMsg}). O patch foi publicado no Firestore normalmente.`;
        }
      }
    }

    const canEmbedInline =
      !isBase64 &&
      !isDataUrl &&
      file.content.length <= 16384 &&
      totalInlineBytes + file.content.length <= 49152;
    if (canEmbedInline) {
      totalInlineBytes += file.content.length;
    }

    uploadedFiles.push({
      path: relPath,
      storagePath: fullStoragePath,
      downloadUrl: '',
      contentType,
      sizeBytes: file.content.length,
      storedIn: 'firestore_fallback',
      ...(canEmbedInline ? { inlineText: file.content } : {}),
    });
  }

  const historyDocId = `v_${version.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 128);

  // Write historical version document
  const historyPath = `game_updates/${historyDocId}`;
  try {
    await setDoc(doc(db, 'game_updates', historyDocId), {
      version,
      notes,
      promptSummary: cleanSummary,
      patchData,
      files: uploadedFiles,
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, historyPath);
  }

  // Write or update 'latest' live document
  const latestPath = 'game_updates/latest';
  const latestRef = doc(db, 'game_updates', 'latest');
  try {
    const existingSnap = await getDoc(latestRef);
    if (existingSnap.exists()) {
      await updateDoc(latestRef, {
        version,
        notes,
        promptSummary: cleanSummary,
        patchData,
        files: uploadedFiles,
        authorUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(latestRef, {
        version,
        notes,
        promptSummary: cleanSummary,
        patchData,
        files: uploadedFiles,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, latestPath);
  }

  return { version, historyDocId, uploadedFiles, storageWarning };
}

export function subscribeToLatestGameUpdate(
  onUpdate: (manifest: GameUpdateManifest | null) => void,
  onError?: (err: Error) => void
): () => void {
  const latestPath = 'game_updates/latest';
  const latestRef = doc(db, 'game_updates', 'latest');
  return onSnapshot(
    latestRef,
    snapshot => {
      if (!snapshot.exists()) {
        onUpdate(null);
        return;
      }
      const data = snapshot.data() as Partial<GameUpdateManifest>;
      if (data && typeof data.version === 'string' && data.patchData) {
        onUpdate({
          version: data.version,
          notes: data.notes || '',
          promptSummary: data.promptSummary,
          patchData: data.patchData,
          files: Array.isArray(data.files) ? data.files : [],
          authorUid: data.authorUid || '',
        });
      }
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
