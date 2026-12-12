/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'natashaivanovichlegasov@gmail.com';
const PORT = 3000;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseWebConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    }
  } catch {
    // ignore
  }
  return {};
}

async function verifyAdminFirebaseToken(authHeader: string | undefined): Promise<{
  uid: string;
  email: string;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Autenticação Firebase obrigatória (Bearer token ausente).');
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    throw new Error('Token Firebase inválido.');
  }

  const fbConfig = loadFirebaseWebConfig();
  if (!fbConfig.apiKey) {
    throw new Error('Configuração do Firebase (firebase-applet-config.json) não encontrada.');
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    throw new Error('Sessão Firebase inválida ou expirada. Faça login novamente.');
  }

  const data = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = data.users?.[0];
  if (!user || !user.localId || !user.email) {
    throw new Error('Usuário Firebase não encontrado.');
  }
  if (!user.emailVerified || user.email.toLowerCase() !== ADMIN_EMAIL) {
    throw new Error('Acesso negado: apenas o administrador verificado pode gerar updates.');
  }

  return { uid: user.localId, email: user.email };
}

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/admin/generate-update', async (req, res) => {
    try {
      const adminUser = await verifyAdminFirebaseToken(req.headers.authorization);
      const body = req.body as {
        prompt?: unknown;
        currentGameState?: unknown;
        currentVersion?: unknown;
        model?: unknown;
      };

      const ALLOWED_MODELS = new Set([
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-4-hydrogen',
      ]);
      const selectedModel =
        typeof body.model === 'string' && ALLOWED_MODELS.has(body.model.trim())
          ? body.model.trim()
          : 'gemini-3.5-flash-lite';

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 2000) {
        res.status(400).json({ error: 'Descreva a atualização desejada (1 a 2000 caracteres).' });
        return;
      }

      const currentVersion =
        typeof body.currentVersion === 'string' && body.currentVersion.trim()
          ? body.currentVersion.trim()
          : '1.0.0';

      const gameContextJson = JSON.stringify(body.currentGameState ?? {}, null, 2).slice(0, 12000);

      const ai = getGenAiClient();

      const systemInstruction = `Você é o engenheiro de live-ops do jogo "Sonic TypeScript" (2D Mega Drive engine).
Analise o estado/configuração atual do jogo fornecido e gere um pacote de atualização estruturado em JSON válido.
Regras:
- Incremente "version" semanticamente a partir de "${currentVersion}" (apenas letras, números, pontos, traços ou underscores, ex: "1.0.1").
- Escreva "notes" em português claro resumindo o que foi alterado.
- Em "patchData", inclua somente os parâmetros que devem ser atualizados em tempo real no jogo em execução:
  - "physics": { "topSpeed" (padrão 6.2, intervalo 3..14), "gravity" (padrão 0.21875, intervalo 0.08..0.45), "jumpForce" (padrão -6.6, intervalo -11..-4), "spinDashBoost" (padrão 8.0, intervalo 5..14), "acceleration" (padrão 0.046875), "friction" (padrão 0.046875) }
  - "gameplay": { "startingLives" (1..99), "enemyScore" (50..1000), "ringValue" (1..10), "motd" (mensagem curta opcional no topo da fase) }
  - "renderScale": multiplicador opcional de resolução HiDPI (1..4, ex: 2 para HD 2x, 3 ou 4 para Ultra HD).
  - "visuals": { "updateTitle" (título curto do update para exibição no HUD), "renderScale" (1..4, multiplicador de resolução do canvas), "skyTop" (hex #RRGGBB), "skyBottom" (hex #RRGGBB), "hudAccent" (hex #RRGGBB), "particleScale" (número 0.5..4.0), "particleColor" (hex #RRGGBB), "ringParticleColor" (hex #RRGGBB), "bannerSvgPath" (caminho relativo em files se gerar um SVG), "backgroundImagePath" (caminho relativo em files para imagem de fundo), "playerSpritePath" (caminho relativo em files para sprite do personagem) }
  - "stageOverrides": lista opcional de overrides por fase ("green_hill_1", "green_hill_2", "marble_1", "ice_cap_1", "star_light_1"), podendo adicionar "timeLimitSec", "waterLevelY", "extraRings" ([{x,y}]), "extraMonitors" ([{x,y,content}]) onde content é "rings_10" | "shield_classic" | "shield_flame" | "shield_bubble" | "shield_lightning" | "speed_shoes" | "invincibility" | "extra_life", "extraSprings" ([{x,y,color,dir}]), "extraBadniks" ([{kind,x,y,patrolRange}]), e "extraPlatforms" ([{x,y,width,height,axis,amplitude,speed,color}]).
- Em "files", retorne uma lista de novos arquivos/assets (texto, JSON, SVG ou Base64) com "path", "content" e "contentType" (mimeType) quando a atualização exigir novos arquivos (ex.: "manifest.json", "assets/banner.svg", "config/balance.json"). Se não precisar de arquivos extras, pode retornar "files": [] ou incluir "manifest.json".
- Nunca inclua caminhos locais como "/" inicial ou "..". Use caminhos relativos limpos como "assets/emblem.svg" ou "config/patch.json".`;

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents: `Estado atual do jogo:\n${gameContextJson}\n\nPedido do administrador (${adminUser.email}):\n${prompt}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              version: {
                type: Type.STRING,
                description: 'Nova versão semântica (ex: 1.0.1)',
              },
              notes: {
                type: Type.STRING,
                description: 'Notas da atualização em português',
              },
              patchData: {
                type: Type.OBJECT,
                properties: {
                  renderScale: { type: Type.NUMBER },
                  physics: {
                    type: Type.OBJECT,
                    properties: {
                      topSpeed: { type: Type.NUMBER },
                      gravity: { type: Type.NUMBER },
                      jumpForce: { type: Type.NUMBER },
                      spinDashBoost: { type: Type.NUMBER },
                      acceleration: { type: Type.NUMBER },
                      friction: { type: Type.NUMBER },
                    },
                  },
                  gameplay: {
                    type: Type.OBJECT,
                    properties: {
                      startingLives: { type: Type.INTEGER },
                      enemyScore: { type: Type.INTEGER },
                      ringValue: { type: Type.INTEGER },
                      motd: { type: Type.STRING },
                    },
                  },
                  visuals: {
                    type: Type.OBJECT,
                    properties: {
                      updateTitle: { type: Type.STRING },
                      renderScale: { type: Type.NUMBER },
                      skyTop: { type: Type.STRING },
                      skyBottom: { type: Type.STRING },
                      hudAccent: { type: Type.STRING },
                      particleScale: { type: Type.NUMBER },
                      particleColor: { type: Type.STRING },
                      ringParticleColor: { type: Type.STRING },
                      bannerSvgPath: { type: Type.STRING },
                      backgroundImagePath: { type: Type.STRING },
                      playerSpritePath: { type: Type.STRING },
                    },
                  },
                  stageOverrides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stageId: { type: Type.STRING },
                        timeLimitSec: { type: Type.INTEGER },
                        waterLevelY: { type: Type.NUMBER, nullable: true },
                        extraRings: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                            },
                            required: ['x', 'y'],
                          },
                        },
                        extraMonitors: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                              content: { type: Type.STRING },
                            },
                            required: ['x', 'y', 'content'],
                          },
                        },
                        extraSprings: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                              color: { type: Type.STRING },
                              dir: { type: Type.STRING },
                            },
                            required: ['x', 'y', 'color', 'dir'],
                          },
                        },
                        extraBadniks: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              kind: { type: Type.STRING },
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                              patrolRange: { type: Type.NUMBER },
                            },
                            required: ['kind', 'x', 'y', 'patrolRange'],
                          },
                        },
                        extraPlatforms: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              x: { type: Type.NUMBER },
                              y: { type: Type.NUMBER },
                              width: { type: Type.NUMBER },
                              height: { type: Type.NUMBER },
                              axis: { type: Type.STRING },
                              amplitude: { type: Type.NUMBER },
                              speed: { type: Type.NUMBER },
                              color: { type: Type.STRING },
                            },
                            required: ['x', 'y', 'width', 'height'],
                          },
                        },
                      },
                      required: ['stageId'],
                    },
                  },
                },
              },
              files: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    path: { type: Type.STRING },
                    content: { type: Type.STRING },
                    contentType: { type: Type.STRING },
                    encoding: { type: Type.STRING },
                  },
                  required: ['path', 'content'],
                },
              },
            },
            required: ['version', 'notes', 'patchData', 'files'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini retornou uma resposta vazia.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ ...parsed, modelUsed: selectedModel });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Falha inesperada ao gerar update com Gemini.';
      const errObj = error as { status?: unknown; code?: unknown } | null;
      const numericCode =
        typeof errObj?.status === 'number'
          ? errObj.status
          : typeof errObj?.code === 'number'
          ? errObj.code
          : 0;

      let status = 500;
      if (
        message.includes('Acesso negado') ||
        message.includes('Autenticação') ||
        message.includes('Sessão')
      ) {
        status = 403;
      } else if (
        numericCode === 503 ||
        /"code"\s*:\s*503/.test(message) ||
        /\bUNAVAILABLE\b/i.test(message)
      ) {
        status = 503;
      } else if (
        numericCode === 429 ||
        /"code"\s*:\s*429/.test(message) ||
        /\bRESOURCE_EXHAUSTED\b/i.test(message)
      ) {
        status = 429;
      } else if (
        numericCode === 404 ||
        /"code"\s*:\s*404/.test(message) ||
        /\bNOT_FOUND\b/i.test(message)
      ) {
        status = 404;
      }

      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sonic TypeScript server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
