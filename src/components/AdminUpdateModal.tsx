/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  FileCode2,
  Loader2,
  LogIn,
  LogOut,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  isVerifiedAdminUser,
  publishGameUpdateToFirebase,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../firebase.ts';
import type {
  GameUpdateManifest,
  GeneratedUpdatePayload,
  UploadedUpdateFileMeta,
} from '../game/types.ts';

interface AdminUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  authUser: User | null;
  activeManifest: GameUpdateManifest | null;
  getLiveContext: () => Record<string, unknown>;
}

type PipelineStage = 'idle' | 'gemini' | 'storage_firestore' | 'done' | 'error';

interface ChatEntry {
  id: string;
  role: 'admin' | 'system';
  text: string;
  timestamp: string;
  stage?: PipelineStage;
  publishedVersion?: string;
  historyDocId?: string;
  notes?: string;
  uploadedFiles?: UploadedUpdateFileMeta[];
  storageWarning?: string;
  patchJson?: string;
  errorDetail?: string;
}

const QUICK_PROMPTS = [
  'Aumente topSpeed para 8.4, reduza gravidade para 0.17 e defina motd "TURBO LIVE ATIVO", gerando também assets/turbo-badge.svg',
  'Adicione 8 anéis extras e um monitor de invencibilidade perto do início de green_hill_1 (x: 340, y: 270)',
  'Deixe o céu de entardecer (#1e1b4b para #f97316), mude startingLives para 5 e gere config/sunset-preset.json',
];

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

export const AdminUpdateModal: React.FC<AdminUpdateModalProps> = ({
  isOpen,
  onClose,
  authUser,
  activeManifest,
  getLiveContext,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'system',
      text: 'Descreva uma alteração de física, regras, visual ou objetos de fase. O Gemini 3.5 Flash Lite gera o manifesto estruturado e envia diretamente para o Firebase Storage e Firestore.',
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const listEndRef = useRef<HTMLDivElement>(null);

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

  const handleSubmitPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = promptInput.trim();
    if (!prompt || isBusy || !authUser || !isAdmin) return;

    setPromptInput('');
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
        text: prompt,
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

      const response = await fetch('/api/admin/generate-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt,
          currentGameState: liveContext,
          currentVersion,
        }),
      });

      const body = (await response.json()) as GeneratedUpdatePayload & { error?: string };
      if (!response.ok) {
        throw new Error(body.error || `Erro HTTP ${response.status} ao gerar patch com Gemini.`);
      }

      setStatusLabel('Enviando arquivos para Firebase Storage e Firestore...');
      updateEntry(sysEntryId, {
        text: `Versão ${body.version} gerada pelo Gemini. Publicando no Firebase Storage e Firestore...`,
        stage: 'storage_firestore',
      });

      const published = await publishGameUpdateToFirebase(body, prompt);

      setStatusLabel(
        published.storageWarning
          ? 'Patch publicado no Firestore (Storage pendente de ativação).'
          : 'Atualização publicada e aplicada em tempo real.'
      );
      updateEntry(sysEntryId, {
        text: `Publicação concluída e aplicada ao jogo em execução.`,
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: body.notes,
        uploadedFiles: published.uploadedFiles,
        storageWarning: published.storageWarning,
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
        stage: 'storage_firestore',
      },
    ]);

    try {
      const defaultPayload: GeneratedUpdatePayload = {
        version: targetVersion,
        notes: 'Restauração dos parâmetros originais de física, jogabilidade e paleta visual.',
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
        text: 'Parâmetros originais restaurados e sincronizados via Firebase.',
        stage: 'done',
        publishedVersion: published.version,
        historyDocId: published.historyDocId,
        notes: defaultPayload.notes,
        uploadedFiles: published.uploadedFiles,
        storageWarning: published.storageWarning,
        patchJson: JSON.stringify(defaultPayload.patchData, null, 2),
      });
    } catch (err) {
      updateEntry(sysEntryId, {
        text: 'Falha ao restaurar parâmetros padrão no Firebase.',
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
                Gemini 3.5 Flash Lite · Firebase Storage & Firestore · Versão ativa:{' '}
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
                Este painel permite gerar patches via Gemini 3.5 Flash Lite e publicá-los diretamente em{' '}
                <code className="text-sky-300">game_updates/latest</code> e no Firebase Storage.
                Entre com a conta Google autorizada para liberar o chat.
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

                    {(entry.stage === 'gemini' || entry.stage === 'storage_firestore') && (
                      <div className="flex items-center gap-2 text-xs text-sky-300 pt-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>
                          {entry.stage === 'gemini'
                            ? 'Executando Gemini 3.5 Flash Lite...'
                            : 'Gravando em Firebase Storage e Firestore...'}
                        </span>
                      </div>
                    )}

                    {entry.stage === 'done' && entry.publishedVersion && (
                      <div className="space-y-2.5 pt-1 border-t border-slate-800 text-xs">
                        <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Publicado no Firebase: v{entry.publishedVersion} (aplicado ao vivo)
                          </span>
                        </div>

                        {entry.notes && (
                          <p className="text-slate-300">
                            <span className="text-slate-400">Notas:</span> {entry.notes}
                          </p>
                        )}

                        <div className="text-slate-400 space-y-0.5">
                          <div>
                            Firestore:{' '}
                            <code className="text-sky-300">game_updates/latest</code> e{' '}
                            <code className="text-sky-300">game_updates/{entry.historyDocId}</code>
                          </div>
                        </div>

                        {entry.storageWarning && (
                          <div className="p-2.5 rounded bg-amber-950/50 border border-amber-700/60 text-amber-200 space-y-1">
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <span className="break-words leading-relaxed">
                                {entry.storageWarning}
                              </span>
                            </div>
                            <a
                              href="https://console.firebase.google.com/project/gen-lang-client-0068826282/storage"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block text-[11px] text-amber-300 underline hover:text-amber-200 pl-6"
                            >
                              Abrir Firebase Storage no Console
                            </a>
                          </div>
                        )}

                        {entry.uploadedFiles && entry.uploadedFiles.length > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                              <CloudUpload className="w-3.5 h-3.5 text-amber-400" />
                              <span>
                                Arquivos ({entry.uploadedFiles.length}{' '}
                                {entry.uploadedFiles.length === 1 ? 'arquivo' : 'arquivos'})
                              </span>
                            </div>
                            <ul className="space-y-1 pl-1">
                              {entry.uploadedFiles.map(file => (
                                <li
                                  key={file.storagePath}
                                  className="bg-slate-950/80 border border-slate-800 rounded px-2.5 py-1.5 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1.5 text-slate-200 truncate">
                                      <FileCode2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                      <span className="truncate">{file.storagePath}</span>
                                    </span>
                                    {file.downloadUrl ? (
                                      <a
                                        href={file.downloadUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[11px] text-amber-300 hover:underline shrink-0"
                                      >
                                        Abrir Storage ({file.sizeBytes} B)
                                      </a>
                                    ) : (
                                      <span className="text-[11px] text-slate-400 shrink-0">
                                        Manifesto Firestore ({file.sizeBytes} B)
                                      </span>
                                    )}
                                  </div>
                                  {file.inlineText && (
                                    <details className="text-[11px] text-slate-400">
                                      <summary className="cursor-pointer hover:text-slate-200">
                                        Ver conteúdo gerado ({file.path})
                                      </summary>
                                      <pre className="mt-1.5 p-2 rounded bg-slate-900 text-sky-200 overflow-x-auto max-h-36">
                                        {file.inlineText}
                                      </pre>
                                    </details>
                                  )}
                                </li>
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

            {/* Quick Suggestions + Composer */}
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

              <form onSubmit={handleSubmitPrompt} className="flex gap-2">
                <input
                  type="text"
                  value={promptInput}
                  onChange={e => setPromptInput(e.target.value)}
                  disabled={isBusy}
                  maxLength={1500}
                  placeholder="Ex: Aumente topSpeed para 8.5, mude o céu para noturno e gere assets/emblem.svg"
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isBusy || !promptInput.trim()}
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
