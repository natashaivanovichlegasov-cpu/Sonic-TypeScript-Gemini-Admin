/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  Loader2,
  LogIn,
  LogOut,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  bytesToBase64,
  isVerifiedAdminUser,
  publishGameUpdateToFirebase,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../firebase.ts';
import { base64ToBlob, base64ToUint8Array } from '../game/liveAssets.ts';
import type {
  FirestoreUpdateFile,
  GameUpdateManifest,
  GeneratedFileItem,
  GeneratedUpdatePayload,
} from '../game/types.ts';

interface AdminUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  authUser: User | null;
  activeManifest: GameUpdateManifest | null;
  getLiveContext: () => Record<string, unknown>;
}

type PipelineStage = 'idle' | 'gemini' | 'firestore' | 'done' | 'error';

interface AttachedLocalFile {
  id: string;
  path: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
}

interface ChatEntry {
  id: string;
  role: 'admin' | 'system';
  text: string;
  timestamp: string;
  stage?: PipelineStage;
  stageLabel?: string;
  publishedVersion?: string;
  historyDocId?: string;
  notes?: string;
  files?: FirestoreUpdateFile[];
  filesStorageMode?: 'document' | 'subcollection';
  estimatedBytes?: number;
  patchJson?: string;
  errorDetail?: string;
}

const PRIMARY_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-2.5-flash-lite';
const RETRY_DELAYS_MS = [1500, 3000, 4500] as const;

function waitMs(ms: number): Promise<void> {
  return new Promise(resolve => {
    window.setTimeout(resolve, ms);
  });
}

function isRetryableStatusOrMessage(status: number, message: string): boolean {
  if (status === 503 || status === 429) return true;
  return /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(message);
}

function isUnavailable503(status: number, message: string): boolean {
  if (status === 503) return true;
  return /503|UNAVAILABLE/i.test(message);
}

const QUICK_PROMPTS = [
  'Ative alta resolução HiDPI com renderScale: 2 (HD 2x), aumente topSpeed para 8.0 e defina motd "MODO HD 2X ATIVO"',
  'Adicione 8 anéis extras e um monitor de invencibilidade perto do início de green_hill_1 (x: 340, y: 270)',
  'Deixe o céu de entardecer (#1e1b4b para #f97316), mude renderScale para 3 (HD 3x) e gere config/sunset-preset.json',
];

function buildSunsetVisualPresetPayload(currentVersion: string | undefined): GeneratedUpdatePayload {
  const version =
    !currentVersion || currentVersion === '1.0.4'
      ? '1.0.5'
      : nextPatchVersion(currentVersion);

  return {
    version,
    notes: `v${version} (evolução da ${currentVersion || '1.0.4'}): resolução HiDPI 2x (renderScale: 2) com pixel art nítido; céu alterado para pôr do sol roxo/laranja (#2e1065 -> #fb923c) com disco solar; partículas de pulo e coleta de anéis ampliadas (2.2x) em magenta e dourado; mola vermelha, plataforma móvel dourada e arco de anéis extras no início da Green Hill Act 1.`,
    patchData: {
      renderScale: 2,
      physics: {
        topSpeed: 7.6,
        gravity: 0.2,
        jumpForce: -6.9,
        spinDashBoost: 8.6,
      },
      gameplay: {
        startingLives: 5,
        enemyScore: 150,
        ringValue: 1,
        motd: `PATCH v${version} ATIVO · HD 2X + PÔR DO SOL TURBO`,
      },
      visuals: {
        updateTitle: 'Pôr do Sol HD',
        renderScale: 2,
        skyTop: '#2e1065',
        skyBottom: '#fb923c',
        hudAccent: '#fb923c',
        particleScale: 2.2,
        particleColor: '#f472b6',
        ringParticleColor: '#fde047',
      },
      stageOverrides: [
        {
          stageId: 'green_hill_1',
          extraSprings: [{ x: 112, y: 288, color: 'red', dir: 'up' }],
          extraPlatforms: [
            {
              x: 142,
              y: 236,
              width: 76,
              height: 12,
              axis: 'y',
              amplitude: 14,
              speed: 0.045,
              color: '#fb923c',
            },
          ],
          extraMonitors: [{ x: 148, y: 280, content: 'speed_shoes' }],
          extraRings: [
            { x: 118, y: 222 },
            { x: 138, y: 204 },
            { x: 162, y: 196 },
            { x: 186, y: 204 },
            { x: 206, y: 222 },
          ],
        },
      ],
    },
    files: [],
  };
}

function buildSystemReportUpdatePayload(currentVersion: string | undefined): GeneratedUpdatePayload {
  const version = nextPatchVersion(currentVersion);
  return {
    version,
    notes:
      'Update STS.C.C.2143.7EA (Sistema · 12/12/2026, 21:49): Implementação de melhorias gráficas e outros recursos — resolução HiDPI HD 2x, rastro de velocidade (afterimages), cartão de título clássico da fase, girassóis animados e espuma de cachoeira em Green Hill, raios cáusticos subaquáticos, corrida sobre a água (water skimming), combo aéreo de badniks e escudos elementais (Fogo, Bolha e Raio).',
    patchData: {
      renderScale: 2,
      gameplay: {
        enemyScore: 100,
        ringValue: 1,
        motd: 'UPDATE STS.C.C.2143.7EA APLICADO · MELHORIAS GRÁFICAS & RECURSOS',
      },
      visuals: {
        updateTitle: 'STS.C.C.2143.7EA',
        updateCode: 'STS.C.C.2143.7EA',
        renderScale: 2,
        hudAccent: '#34d399',
        afterimages: true,
        enhancedGraphics: true,
      },
    },
    files: [
      {
        path: 'updates/STS.C.C.2143.7EA.json',
        contentType: 'application/json',
        content: JSON.stringify(
          {
            idUpdate: 'STS.C.C.2143.7EA',
            projeto: 'Sonic TypeScript (STS)',
            descricao: 'Implementação de melhorias gráficas e outros recursos',
            categoria: 'Sistema',
            status: 'Publicado',
            registradoEm: '2026-12-12T21:49:00',
            version,
          },
          null,
          2
        ),
      },
    ],
  };
}

function nextPatchVersion(current: string | undefined): string {
  const base = (current || '1.0.0').trim();
  const parts = base.split('.');
  const last = Number(parts[parts.length - 1]);
  if (parts.length >= 2 && Number.isInteger(last)) {
    parts[parts.length - 1] = String(last + 1);
    return parts.join('.');
  }
  return '1.0.1';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FirestoreFilePreview: React.FC<{ file: FirestoreUpdateFile }> = ({ file }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file.base64) {
      setBlobUrl(null);
      return;
    }
    const blob = base64ToBlob(file.base64, file.mimeType);
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file.base64, file.mimeType]);

  const decodedText = useMemo(() => {
    const lower = file.mimeType.toLowerCase();
    if (!file.base64) return null;
    if (lower.includes('json') || lower.startsWith('text/') || lower.includes('svg')) {
      try {
        return new TextDecoder('utf-8').decode(base64ToUint8Array(file.base64));
      } catch {
        return null;
      }
    }
    return null;
  }, [file.base64, file.mimeType]);

  const lowerMime = file.mimeType.toLowerCase();
  const fileName = file.path.split('/').pop() || file.path;

  return (
    <li className="bg-slate-950/80 border border-slate-800 rounded px-2.5 py-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-slate-200 truncate">
          <FileCode2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="truncate">{file.path}</span>
          <span className="text-[10px] text-slate-500 shrink-0">({file.mimeType})</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-400 font-tabular">
            {formatBytes(file.sizeBytes ?? 0)}
          </span>
          {blobUrl && (
            <a
              href={blobUrl}
              download={fileName}
              className="text-[11px] text-amber-300 hover:underline flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>Baixar</span>
            </a>
          )}
        </div>
      </div>

      {blobUrl && lowerMime.startsWith('image/') && (
        <div className="p-2 rounded bg-slate-900/90 border border-slate-800 flex items-center justify-center">
          <img
            src={blobUrl}
            alt={file.path}
            className="max-h-24 max-w-full object-contain"
          />
        </div>
      )}

      {blobUrl && lowerMime.startsWith('audio/') && !lowerMime.includes('midi') && (
        <audio controls src={blobUrl} className="w-full h-8" />
      )}

      {decodedText !== null && (
        <details className="text-[11px] text-slate-400">
          <summary className="cursor-pointer hover:text-slate-200">
            Ver conteúdo decodificado ({file.path})
          </summary>
          <pre className="mt-1.5 p-2 rounded bg-slate-900 text-sky-200 overflow-x-auto max-h-36">
            {decodedText}
          </pre>
        </details>
      )}
    </li>
  );
};

export const AdminUpdateModal: React.FC<AdminUpdateModalProps> = ({
  isOpen,
  onClose,
  authUser,
  activeManifest,
  getLiveContext,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<AttachedLocalFile[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'system',
      text: 'Descreva uma alteração de física, regras, visual ou objetos de fase, ou anexe sprites/áudios/JSON. O Gemini gera o manifesto e tudo é salvo em Base64 diretamente no Firestore (ou subcoleção acima de 700 KB) e aplicado ao vivo no jogo.',
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const listEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [entries, isOpen]);

  if (!isOpen) return null;

  const isAdmin = isVerifiedAdminUser(authUser);

  const handleLogin = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const signedUser = await signInAdminWithGoogle();
      if (!isVerifiedAdminUser(signedUser)) {
        setAuthError(
          `A conta ${signedUser.email ?? 'selecionada'} não corresponde ao administrador autorizado (${ADMIN_EMAIL}).`
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Falha ao autenticar com Google no Firebase.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthError(null);
    await signOutAdmin();
  };

  const updateEntry = (id: string, patch: Partial<ChatEntry>) => {
    setEntries(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const nextAttached: AttachedLocalFile[] = [];
    for (let i = 0; i < fileList.length && attachedFiles.length + nextAttached.length < 8; i++) {
      const f = fileList[i];
      if (f.size > 700 * 1024) {
        setStatusLabel(
          `Arquivo "${f.name}" (${formatBytes(f.size)}) excede o limite de 700 KB por arquivo no Firestore.`
        );
        continue;
      }
      const buf = await f.arrayBuffer();
      const base64 = bytesToBase64(new Uint8Array(buf));
      const cleanName = f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      nextAttached.push({
        id: `${Date.now()}_${i}`,
        path: `assets/${cleanName}`,
        mimeType: f.type || 'application/octet-stream',
        base64,
        sizeBytes: f.size,
      });
    }

    if (nextAttached.length > 0) {
      setAttachedFiles(prev => [...prev, ...nextAttached]);
      setStatusLabel(`${nextAttached.length} arquivo(s) anexado(s) pronto(s) para envio.`);
    }
    e.target.value = '';
  };

  const handleSubmitPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = promptInput.trim();
    if ((!prompt && attachedFiles.length === 0) || isBusy || !authUser || !isAdmin) return;

    const currentAttachments = [...attachedFiles];
    const effectivePrompt =
      prompt ||
      `Aplicar os ${currentAttachments.length} arquivo(s) anexado(s) ao jogo: ${currentAttachments
        .map(f => `${f.path} (${f.mimeType})`)
        .join(', ')}`;

    setPromptInput('');
    setAttachedFiles([]);
    setIsBusy(true);

    const nowTime = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userEntryId = `usr_${Date.now()}`;
    const sysEntryId = `sys_${Date.now() + 1}`;

    setEntries(prev => [
      ...prev,
      {
        id: userEntryId,
        role: 'admin',
        text:
          currentAttachments.length > 0
            ? `${effectivePrompt} [Anexos: ${currentAttachments.map(a => a.path).join(', ')}]`
            : effectivePrompt,
        timestamp: nowTime,
      },
      {
        id: sysEntryId,
        role: 'system',
        text: 'Analisando estado do jogo com Gemini 3.5 Flash Lite...',
        timestamp: nowTime,
        stage: 'gemini',
      },
    ]);

    try {
      setStatusLabel('Consultando Gemini 3.5 Flash Lite...');
      const idToken = await authUser.getIdToken();
      const liveContext = getLiveContext();
      const currentVersion = activeManifest?.version ?? '1.0.0';

      const attachmentHint =
        currentAttachments.length > 0
          ? `\n\nArquivos anexados pelo administrador disponíveis em "files": ${currentAttachments
              .map(a => `${a.path} (${a.mimeType}, ${formatBytes(a.sizeBytes)})`)
              .join(', ')}. Referencie-os em patchData.visuals quando aplicável.`
          : '';

      const requestGeminiPatch = async (modelName: string) => {
        const res = await fetch('/api/admin/generate-update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            prompt: `${effectivePrompt}${attachmentHint}`,
            currentGameState: liveContext,
            currentVersion,
            model: modelName,
          }),
        });
        const json = (await res.json()) as GeneratedUpdatePayload & {
          error?: string;
          modelUsed?: string;
        };
        return { res, json };
      };

      let body: (GeneratedUpdatePayload & { error?: string; modelUsed?: string }) | null = null;
      let lastStatus = 0;
      let lastErrorMessage = '';

      // Initial attempt + up to 3 automatic retries (1.5s, 3s, 4.5s) on primary model
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        const { res, json } = await requestGeminiPatch(PRIMARY_GEMINI_MODEL);
        if (res.ok) {
          body = json;
          break;
        }

        lastStatus = res.status;
        lastErrorMessage =
          json.error || `Erro HTTP ${res.status} ao gerar patch com Gemini.`;

        const canRetry =
          attempt < RETRY_DELAYS_MS.length &&
          isRetryableStatusOrMessage(lastStatus, lastErrorMessage);

        if (!canRetry) {
          break;
        }

        const delayMs = RETRY_DELAYS_MS[attempt];
        const delaySecLabel = (delayMs / 1000).toFixed(1).replace('.0', '');
        const retryMsg = `Servidor ocupado, tentando novamente... (tentativa ${attempt + 1}/${RETRY_DELAYS_MS.length} em ${delaySecLabel}s)`;
        setStatusLabel(retryMsg);
        updateEntry(sysEntryId, {
          text: 'O servidor do Gemini está temporariamente sobrecarregado.',
          stage: 'gemini',
          stageLabel: retryMsg,
        });
        await waitMs(delayMs);
      }

      // Automatic fallback to gemini-2.5-flash-lite if primary kept returning 503
      if (!body && isUnavailable503(lastStatus, lastErrorMessage)) {
        const fallbackMsg = `Servidor ocupado, tentando novamente com o modelo de contingência (${FALLBACK_GEMINI_MODEL})...`;
        setStatusLabel(fallbackMsg);
        updateEntry(sysEntryId, {
          text: 'Modelo principal indisponível (503). Alternando automaticamente para fallback...',
          stage: 'gemini',
          stageLabel: fallbackMsg,
        });

        const { res: fbRes, json: fbJson } = await requestGeminiPatch(FALLBACK_GEMINI_MODEL);
        if (fbRes.ok) {
          body = fbJson;
        } else {
          lastStatus = fbRes.status;
          lastErrorMessage =
            fbJson.error || `Erro HTTP ${fbRes.status} no modelo de fallback.`;
        }
      }

      if (!body) {
        throw new Error(
          lastErrorMessage || 'Não foi possível obter resposta da API Gemini após múltiplas tentativas.'
        );
      }

      // Merge user-attached binary/media Base64 files into generated files
      const mergedFiles: GeneratedFileItem[] = Array.isArray(body.files) ? [...body.files] : [];
      for (const att of currentAttachments) {
        const idx = mergedFiles.findIndex(f => f.path === att.path);
        const item: GeneratedFileItem = {
          path: att.path,
          content: att.base64,
          contentType: att.mimeType,
          encoding: 'base64',
        };
        if (idx >= 0) {
          mergedFiles[idx] = item;
        } else {
          mergedFiles.unshift(item);
        }
      }
      body.files = mergedFiles;

      setStatusLabel('Convertendo arquivos para Base64 e salvando no Firestore...');
      updateEntry(sysEntryId, {
        text: `Versão ${body.version} gerada${body.modelUsed === FALLBACK_GEMINI_MODEL ? ` (via fallback ${FALLBACK_GEMINI_MODEL})` : ''}. Gravando manifesto e arquivos Base64 no Firestore...`,
        stage: 'firestore',
        stageLabel: undefined,
      });

      const published = await publishGameUpdateToFirebase(body, effectivePrompt);

      setStatusLabel(
        published.filesStorageMode === 'subcollection'
          ? 'Atualização publicada na subcoleção do Firestore (> 700 KB) e aplicada ao vivo.'
          : 'Atualização publicada no Firestore e aplicada em tempo real.'
      );
      updateEntry(sysEntryId, {
        text: 'Publicação concluída no Firestore e aplicada ao jogo em execução.',
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: body.notes,
        files: published.files,
        filesStorageMode: published.filesStorageMode,
        estimatedBytes: published.estimatedBytes,
        patchJson: JSON.stringify(body.patchData, null, 2),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido durante a publicação.';
      setStatusLabel('Falha ao publicar atualização.');
      updateEntry(sysEntryId, {
        text: 'Não foi possível concluir a atualização.',
        stage: 'error',
        errorDetail: msg,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublishSunsetPreset = async () => {
    if (isBusy || !authUser || !isAdmin) return;
    setIsBusy(true);
    const nowTime = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sysEntryId = `preset_${Date.now()}`;
    const presetPayload = buildSunsetVisualPresetPayload(activeManifest?.version);

    setEntries(prev => [
      ...prev,
      {
        id: `usr_${Date.now()}`,
        role: 'admin',
        text: `Publicar atualização visual direta v${presetPayload.version} (Pôr do Sol + Partículas + Mola/Plataforma no início, sem upload de arquivos).`,
        timestamp: nowTime,
      },
      {
        id: sysEntryId,
        role: 'system',
        text: `Salvando v${presetPayload.version} diretamente em game_updates/latest no Firestore...`,
        timestamp: nowTime,
        stage: 'firestore',
      },
    ]);

    try {
      setStatusLabel(`Publicando v${presetPayload.version} no Firestore...`);
      const published = await publishGameUpdateToFirebase(
        presetPayload,
        'Preset visual v1.0.5: Pôr do Sol Turbo + Partículas + Plataforma/Mola no início'
      );

      setStatusLabel(`Versão v${published.version} publicada no Firestore e aplicada ao vivo.`);
      updateEntry(sysEntryId, {
        text: `Versão v${published.version} publicada no Firestore (sem arquivos extras) e aplicada imediatamente no jogo.`,
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: presetPayload.notes,
        files: published.files,
        filesStorageMode: published.filesStorageMode,
        estimatedBytes: published.estimatedBytes,
        patchJson: JSON.stringify(presetPayload.patchData, null, 2),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao publicar atualização direta no Firestore.';
      setStatusLabel('Falha ao publicar atualização no Firestore.');
      updateEntry(sysEntryId, {
        text: 'Não foi possível concluir a publicação no Firestore.',
        stage: 'error',
        errorDetail: msg,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handlePublishSystemReportUpdate = async () => {
    if (isBusy || !authUser || !isAdmin) return;
    setIsBusy(true);
    const nowTime = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sysEntryId = `sts_${Date.now()}`;
    const payload = buildSystemReportUpdatePayload(activeManifest?.version);

    setEntries(prev => [
      ...prev,
      {
        id: `usr_${Date.now()}`,
        role: 'admin',
        text: `Publicar update do relatório STS.C.C.2143.7EA (v${payload.version} · Implementação de melhorias gráficas e outros recursos).`,
        timestamp: nowTime,
      },
      {
        id: sysEntryId,
        role: 'system',
        text: `Sincronizando STS.C.C.2143.7EA (v${payload.version}) em game_updates/latest no Firestore...`,
        timestamp: nowTime,
        stage: 'firestore',
      },
    ]);

    try {
      setStatusLabel(`Publicando STS.C.C.2143.7EA (v${payload.version}) no Firestore...`);
      const published = await publishGameUpdateToFirebase(
        payload,
        'STS.C.C.2143.7EA: Implementação de melhorias gráficas e outros recursos'
      );

      setStatusLabel(`STS.C.C.2143.7EA (v${published.version}) publicado no Firestore.`);
      updateEntry(sysEntryId, {
        text: `Update STS.C.C.2143.7EA (v${published.version}) salvo no Firestore e sincronizado em tempo real.`,
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: payload.notes,
        files: published.files,
        filesStorageMode: published.filesStorageMode,
        estimatedBytes: published.estimatedBytes,
        patchJson: JSON.stringify(payload.patchData, null, 2),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao publicar STS.C.C.2143.7EA no Firestore.';
      setStatusLabel('Falha ao publicar STS.C.C.2143.7EA no Firestore.');
      updateEntry(sysEntryId, {
        text: 'Não foi possível concluir a publicação do update STS.C.C.2143.7EA.',
        stage: 'error',
        errorDetail: msg,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestoreDefaults = async () => {
    if (isBusy || !authUser || !isAdmin) return;
    setIsBusy(true);
    const nowTime = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sysEntryId = `rst_${Date.now()}`;
    const targetVersion = nextPatchVersion(activeManifest?.version);

    setEntries(prev => [
      ...prev,
      {
        id: sysEntryId,
        role: 'system',
        text: `Restaurando parâmetros padrão do jogo na versão ${targetVersion}...`,
        timestamp: nowTime,
        stage: 'firestore',
      },
    ]);

    try {
      const defaultPayload: GeneratedUpdatePayload = {
        version: targetVersion,
        notes: 'Restauração dos parâmetros originais de física, jogabilidade, paleta visual e assets.',
        patchData: {
          physics: {
            topSpeed: 6.2,
            gravity: 0.21875,
            jumpForce: -6.6,
            spinDashBoost: 8.0,
            acceleration: 0.046875,
            friction: 0.046875,
          },
          gameplay: {
            startingLives: 3,
            enemyScore: 100,
            ringValue: 1,
            motd: '',
          },
          visuals: {},
          stageOverrides: [],
        },
        files: [
          {
            path: 'config/default-restore.json',
            contentType: 'application/json',
            content: JSON.stringify(
              {
                restoredAt: new Date().toISOString(),
                version: targetVersion,
                preset: 'classic_genesis_16bit',
              },
              null,
              2
            ),
          },
        ],
      };

      const published = await publishGameUpdateToFirebase(
        defaultPayload,
        'Restaurar parâmetros originais'
      );

      updateEntry(sysEntryId, {
        text: 'Parâmetros originais restaurados e sincronizados via Firestore.',
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: defaultPayload.notes,
        files: published.files,
        filesStorageMode: published.filesStorageMode,
        estimatedBytes: published.estimatedBytes,
        patchJson: JSON.stringify(defaultPayload.patchData, null, 2),
      });
    } catch (err) {
      updateEntry(sysEntryId, {
        text: 'Falha ao restaurar parâmetros padrão no Firestore.',
        stage: 'error',
        errorDetail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#111827] border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1424]">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate">
                Painel Admin de Updates ao Vivo
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Gemini 3.5 Flash Lite · Firestore Base64 · Versão ativa:{' '}
                <span className="font-tabular text-amber-300 font-semibold">
                  {activeManifest?.version ? `v${activeManifest.version}` : 'Original (base)'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {authUser && (
              <button
                type="button"
                onClick={handleLogout}
                title="Sair da conta Firebase"
                className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel admin"
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate when not signed in as verified admin */}
        {!isAdmin ? (
          <div className="p-6 sm:p-8 space-y-5 text-sm">
            <div className="p-4 rounded-lg bg-slate-900/90 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Acesso Restrito ao Administrador</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Este painel permite gerar patches via Gemini 3.5 Flash Lite e salvá-los diretamente
                em <code className="text-sky-300">game_updates/latest</code> no Firestore (incluindo
                sprites, áudio e JSON em Base64). Entre com a conta Google autorizada para liberar o
                chat.
              </p>
              <p className="text-xs text-slate-400">
                Conta configurada: <span className="text-slate-200">{ADMIN_EMAIL}</span>
              </p>
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-red-950/60 border border-red-700/70 text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              {authUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Trocar Conta
                </button>
              )}
              <button
                type="button"
                disabled={authBusy}
                onClick={handleLogin}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
              >
                {authBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Entrar com Google (Admin)</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Active Patch Summary Strip */}
            <div className="px-5 py-2.5 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-300 truncate max-w-md">
                {activeManifest ? (
                  <span>
                    Última nota: <span className="text-white">{activeManifest.notes}</span>
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Nenhum manifesto remoto publicado ainda em game_updates/latest.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handlePublishSystemReportUpdate}
                  className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Sincronizar STS.C.C.2143.7EA</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handlePublishSunsetPreset}
                  className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    Publicar v
                    {!activeManifest?.version || activeManifest.version === '1.0.4'
                      ? '1.0.5'
                      : nextPatchVersion(activeManifest.version)}{' '}
                    (Pôr do Sol + Mola)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleRestoreDefaults}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar Padrão</span>
                </button>
              </div>
            </div>

            {/* Chat History */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#0b111e]">
              {entries.map(entry => (
                <div
                  key={entry.id}
                  className={`flex flex-col ${
                    entry.role === 'admin' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-4 py-3 text-xs sm:text-sm space-y-2 border ${
                      entry.role === 'admin'
                        ? 'bg-blue-600/20 border-blue-500/40 text-slate-100'
                        : entry.stage === 'error'
                        ? 'bg-red-950/50 border-red-700/60 text-red-100'
                        : 'bg-slate-900/95 border-slate-800 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">
                        {entry.role === 'admin' ? authUser?.email || 'Admin' : 'Sistema Live-Ops'}
                      </span>
                      <span className="font-tabular">{entry.timestamp}</span>
                    </div>

                    <p className="leading-relaxed">{entry.text}</p>

                    {(entry.stage === 'gemini' || entry.stage === 'firestore') && (
                      <div className="flex items-center gap-2 text-xs text-sky-300 pt-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>
                          {entry.stageLabel ||
                            (entry.stage === 'gemini'
                              ? 'Executando Gemini 3.5 Flash Lite...'
                              : 'Gravando manifesto e Base64 no Firestore...')}
                        </span>
                      </div>
                    )}

                    {entry.stage === 'done' && entry.publishedVersion && (
                      <div className="space-y-2.5 pt-1 border-t border-slate-800 text-xs">
                        <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Publicado no Firestore: v{entry.publishedVersion} (aplicado ao vivo)
                          </span>
                        </div>

                        {entry.notes && (
                          <p className="text-slate-300">
                            <span className="text-slate-400">Notas:</span> {entry.notes}
                          </p>
                        )}

                        <div className="text-slate-400 space-y-0.5">
                          <div>
                            Documentos:{' '}
                            <code className="text-sky-300">game_updates/latest</code> e{' '}
                            <code className="text-sky-300">game_updates/{entry.historyDocId}</code>
                          </div>
                          <div>
                            Modo de armazenamento:{' '}
                            <span className="text-slate-200 font-medium">
                              {entry.filesStorageMode === 'subcollection'
                                ? `Subcoleção game_updates/${entry.historyDocId}/files (> 700 KB)`
                                : 'Documento Firestore inline (<= 700 KB)'}
                            </span>
                            {typeof entry.estimatedBytes === 'number' && (
                              <span className="text-slate-400 font-tabular">
                                {' '}
                                · {formatBytes(entry.estimatedBytes)}
                              </span>
                            )}
                          </div>
                        </div>

                        {entry.files && entry.files.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                              <Database className="w-3.5 h-3.5 text-amber-400" />
                              <span>
                                Assets Base64 no Firestore ({entry.files.length}{' '}
                                {entry.files.length === 1 ? 'arquivo' : 'arquivos'})
                              </span>
                            </div>
                            <ul className="space-y-1.5 pl-1">
                              {entry.files.map((file, idx) => (
                                <FirestoreFilePreview
                                  key={`${file.path}_${idx}`}
                                  file={file}
                                />
                              ))}
                            </ul>
                          </div>
                        )}

                        {entry.patchJson && (
                          <details className="bg-slate-950/70 border border-slate-800 rounded p-2">
                            <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
                              Ver patchData aplicado
                            </summary>
                            <pre className="mt-2 text-[11px] text-emerald-200 overflow-x-auto max-h-40">
                              {entry.patchJson}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}

                    {entry.stage === 'error' && entry.errorDetail && (
                      <div className="p-2.5 rounded bg-red-950/70 border border-red-800/70 text-xs text-red-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <span className="break-words">{entry.errorDetail}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={listEndRef} />
            </div>

            {/* Quick Suggestions + Attachments + Composer */}
            <div className="p-4 border-t border-slate-800 bg-[#0d1424] space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((suggestion, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setPromptInput(suggestion)}
                    className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 disabled:opacity-50 text-[11px] text-slate-300 text-left truncate max-w-full cursor-pointer"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              {attachedFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachedFiles.map(att => (
                    <div
                      key={att.id}
                      className="flex items-center gap-2 px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-[11px] text-slate-200"
                    >
                      <span className="truncate max-w-44">{att.path}</span>
                      <span className="text-slate-400 font-tabular">
                        {formatBytes(att.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedFiles(prev => prev.filter(item => item.id !== att.id))
                        }
                        aria-label={`Remover ${att.path}`}
                        className="text-slate-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmitPrompt} className="flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,audio/*,.json,.svg,.txt,.mid"
                  onChange={handleAttachFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  title="Anexar imagem, áudio ou JSON (convertido para Base64 no Firestore)"
                  className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                  <span className="hidden sm:inline text-xs">Anexar</span>
                </button>
                <input
                  type="text"
                  value={promptInput}
                  onChange={e => setPromptInput(e.target.value)}
                  disabled={isBusy}
                  maxLength={1500}
                  placeholder="Ex: Aumente topSpeed para 8.5, mude o céu para noturno ou anexe sprites/áudios"
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isBusy || (!promptInput.trim() && attachedFiles.length === 0)}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Publicar</span>
                </button>
              </form>

              {statusLabel && (
                <p className="text-[11px] text-slate-400">Status: {statusLabel}</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
