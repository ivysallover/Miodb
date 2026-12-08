/**
 * src/lib/geminiChat.ts
 * Chat de MIO. Todas las preguntas pasan por el backend (/chat), que es el único que
 * conoce la clave del modelo. El navegador nunca recibe ni envía claves de IA.
 */

import { apiClient } from './apiClient';

export interface GeminiChatResponse {
  response: string;
  /** Un gráfico que el chat propone cambiar: cuál (`index`) y con qué datos. */
  chart_override?: { index?: number; chart_data?: unknown } | null;
}

/** Lo que contesta `/chat`: según la versión del servidor, el texto viene en uno u otro campo. */
type ChatReply = { response?: string; reply?: string; message?: string; text?: string; chart_override?: GeminiChatResponse['chart_override'] } | null;

export async function askGemini(
  message: string,
  context: object | null | undefined,
  charts?: unknown[]
): Promise<GeminiChatResponse> {
  try {
    const res = await apiClient.post<ChatReply>('/chat', { message, context: context || {}, charts: charts || [] });
    const text = res?.response || res?.reply || res?.message || res?.text;
    if (text) return { response: text, chart_override: res?.chart_override || null };
  } catch (err) {
    console.warn('[MIO Chat] El servicio de chat no respondió:', err);
  }
  // Honest failure: never fabricate an answer about the user's data.
  return {
    response: 'Ahora no pude responder. Probá de nuevo en un momento; mientras tanto, los números del panel siguen disponibles.',
    chart_override: null,
  };
}
