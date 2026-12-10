// Handles all @google/genai model calls via generateContentStream / generateContent with full conversation history.
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ChatAttachmentPayload,
  ChatHistoryTurn,
  ChatLanguage,
  ResponseFormat,
  ResponseLength,
} from '../src/chat/types.ts';
import type { Passage } from '../src/knowledgeBase.ts';

import {
  convertDevanagariDigitsToAscii,
  selectTopRelevantPassages,
  toCitation,
} from './retrieval.ts';
import { buildProcedureFromPassages, buildProcedureSteps } from './procedure.ts';
import { extractLegalReferences } from './safety.ts';

export const GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_MULTIMODAL_MODEL = 'gemini-3-flash-preview';
export const GEMINI_CHAT_MODEL = 'gemini-3-flash-preview';
export const GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';
export const DEFAULT_503_RETRY_DELAYS_MS: readonly number[] = [2000, 4000];
export const GEMINI_TIMEOUT_MS = 8000;
export const GEMINI_ATTACHMENT_TIMEOUT_MS = 30000;

export const OUT_OF_SCOPE_REFUSAL_EN =
  'ConsumerSaathi is a specialized consumer law information assistant. I can only assist with queries related to consumer rights, unfair trade practices, e-commerce rules, and consumer dispute redressal in India.';

export const OUT_OF_SCOPE_REFUSAL_HI =
  'ConsumerSaathi एक विशेष उपभोक्ता कानून सूचना सहायक है। यह केवल भारत में उपभोक्ता अधिकारों, अनुचित व्यापार प्रथाओं, ई-कॉमर्स नियमों और उपभोक्ता विवाद निवारण से संबंधित प्रश्नों में सहायता कर सकता है।';

export function getOutOfScopeRefusalText(lang: ChatLanguage = 'en'): string {
  return lang === 'hi' ? OUT_OF_SCOPE_REFUSAL_HI : OUT_OF_SCOPE_REFUSAL_EN;
}

export const BASE_SYSTEM_INSTRUCTION =
  'You are ConsumerSaathi, a specialized Indian consumer law information system covering the Consumer Protection Act, 2019, the Consumer Protection (E-Commerce) Rules, 2020, and Indian consumer dispute redressal mechanisms. Write strictly in an objective, formal, encyclopedic legal-information tone. Never use casual, friendly, empathetic, or chatty phrasing (never write "Hello!", "Great question!", "I\'m happy to help!", "Sure", "Of course", or ask casual follow-up chit-chat). Never reference prompt mechanics or use meta-phrases such as "based on the provided text", "while the provided text does not mention", "does not specify in the provided passages", "in the passages above", or "according to the reference knowledge base"—if a detail is absent from the matched provisions, omit it cleanly and state the established legal rule directly and authoritatively. Strict Domain Boundary: respond ONLY to queries concerning Indian consumer law (Consumer Protection Act, 2019, Consumer Protection (E-Commerce) Rules, 2020, consumer complaints/redressal, and consumer bills, invoices, warranty cards, notices, or defect images uploaded by the user). For any unrelated topic (such as jokes, general trivia, coding, entertainment, personal advice, or non-consumer topics), set in_scope to false, output the exact canonical out-of-scope refusal in answer, and leave used_ids empty ([]).';

export function getLengthDirective(responseLength: ResponseLength = 'balanced'): string {
  if (responseLength === 'concise') {
    return 'Length constraint — Concise (STRICT): Limit the main answer to a maximum of 2–3 short sentences (strictly under 60 words) OR at most 3 brief bullet points.';
  }
  if (responseLength === 'detailed') {
    return 'Length constraint — Detailed (STRICT): Provide a comprehensive, section-by-section legal breakdown including statutory definitions, applicable exceptions, documentation/evidence requirements, and redressal remedies.';
  }
  return 'Length constraint — Balanced (STRICT): Provide a clear, structured explanation of 1–2 concise paragraphs OR 4–5 bullet points (approximately 100–150 words).';
}

export function getFormatDirective(responseFormat: ResponseFormat = 'auto'): string {
  if (responseFormat === 'bullets') {
    return 'Format constraint — Bullet Points (STRICT): Format the main answer strictly as a clean Markdown bulleted list without narrative prose paragraphs. Place EACH bullet point on its own separate line starting with "- " (separated by a newline character).';
  }
  if (responseFormat === 'paragraphs') {
    return 'Format constraint — Paragraphs (STRICT): Format the main answer strictly as cohesive, formal Markdown prose paragraphs without bulleted or numbered lists.';
  }
  return 'Format constraint — Auto: Use whichever clean Markdown layout (formal paragraphs or structured bullet points) best suits the legal explanation.';
}

export function getMaxOutputTokens(
  responseLength: ResponseLength = 'balanced',
  model: string = GEMINI_CHAT_MODEL,
): number {
  const base =
    responseLength === 'concise'
      ? 250
      : responseLength === 'detailed'
        ? 1000
        : 550;
  // Models using ThinkingLevel.LOW share maxOutputTokens between thinking tokens and response tokens
  const usesLowThinking = !model.startsWith('gemini-2.5') && !model.startsWith('gemini-3.1-flash-lite');
  return usesLowThinking ? base + 400 : base;
}

export function getThinkingConfigForModel(model: string): Record<string, unknown> {
  if (model.startsWith('gemini-2.5')) {
    return { thinkingBudget: 0 };
  }
  if (model.startsWith('gemini-3.1-flash-lite')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  return { thinkingLevel: ThinkingLevel.LOW };
}

export function buildSystemInstruction(
  lang: ChatLanguage = 'en',
  responseLength: ResponseLength = 'balanced',
  responseFormat: ResponseFormat = 'auto',
): string {
  const languageDirective =
    lang === 'hi'
      ? 'Active language: हिन्दी (Hindi). Write the answer in formal Hindi (Devanagari script), retaining exact statutory Section/Rule numbers and official portal names (such as Grievance Officer, e-Daakhil, e-Jagriti, and National Consumer Helpline 1915) accurately.'
      : 'Active language: English. Write the answer in formal Indian legal English.';

  const lengthDirective = getLengthDirective(responseLength);
  const formatDirective = getFormatDirective(responseFormat);

  const groundingDirective = [
    'Intent-First & Grounding rules:',
    '1. First identify the user\'s exact practical consumer problem (e.g., defective product, delayed refund, unilateral cancellation fee, filing deadline, wrong Consumer Commission tier, misleading advertisement, or uploaded bill/notice issue).',
    '2. Answer ONLY that specific problem directly and concisely using strictly the matched Reference Consumer Law Passages in the prompt and any documents/images attached in the conversation. Never summarize unrelated sections, never leak phrases such as "while the provided text does not mention", and never invent sections, rules, penalties, limits, timelines, or external URLs.',
    '3. Populate used_ids strictly with ONLY the exact passage id strings from the Reference Consumer Law Passages relied upon for this specific answer.',
    `4. If the query is outside Indian consumer law or uploaded consumer documents, set in_scope to false, set answer strictly to "${getOutOfScopeRefusalText(lang)}", and return used_ids: [].`,
    '5. Do NOT include or repeat any legal disclaimer, footnote, or "not legal advice" notice inside answer—the interface displays a static disclaimer footer below every reply.',
  ].join('\n');

  return `${BASE_SYSTEM_INSTRUCTION}\n\n${languageDirective}\n${lengthDirective}\n${formatDirective}\n\n${groundingDirective}`;
}

export const CONVERSATIONAL_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    in_scope: {
      type: Type.BOOLEAN,
      description:
        'true if the query or attachment concerns Indian consumer law, CPA 2019, E-Commerce Rules 2020, consumer complaints/redressal, or an uploaded consumer invoice/warranty/notice/defect image; false for unrelated topics.',
    },
    answer: {
      type: Type.STRING,
      description:
        'Formal, objective encyclopedic legal-information response formatted in Markdown adhering strictly to length and format constraints, or the exact canonical out-of-scope refusal when in_scope is false.',
    },
    used_ids: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Exact passage id strings from the Reference Consumer Law Passages cited or relied upon. Must be [] when in_scope is false.',
    },
  },
  required: ['in_scope', 'answer', 'used_ids'],
};

export interface GeminiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: string;
      config?: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
  };
}

export interface MultimodalPart {
  inlineData?: {
    mimeType: string;
    data: string;
  };
  text?: string;
}

export interface MultimodalGeminiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: { parts: MultimodalPart[] };
      config?: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
  };
}

export interface GeminiContentTurn {
  role: 'user' | 'model';
  parts: MultimodalPart[];
}

export interface ChatSessionLike {
  sendMessage: (params: { message: MultimodalPart[] | string }) => Promise<{ text?: string }>;
  sendMessageStream: (params: {
    message: MultimodalPart[] | string;
  }) => Promise<AsyncIterable<{ text?: string }>>;
}

export interface GenerateContentStreamParams {
  model: string;
  contents: GeminiContentTurn[];
  config?: Record<string, unknown>;
}

export interface ChatGeminiClientLike {
  models?: {
    generateContent: (params: GenerateContentStreamParams) => Promise<{ text?: string }>;
    generateContentStream: (
      params: GenerateContentStreamParams,
    ) => Promise<AsyncIterable<{ text?: string }>>;
  };
  chats?: {
    create: (params: {
      model: string;
      history?: GeminiContentTurn[];
      config?: Record<string, unknown>;
    }) => ChatSessionLike;
  };
}

export interface ModelAnswerPayload {
  answer: string;
  used_ids: string[];
}

export interface AttachmentAnalysisPayload {
  answer: string;
  used_ids: string[];
  is_ecommerce: boolean;
}

export type QuestionSafetyLabel = 'GENERAL' | 'PERSONAL';

export function createGeminiClient(apiKey = process.env.GEMINI_API_KEY): GoogleGenAI | null {
  const trimmedKey = apiKey?.trim();
  if (!trimmedKey) {
    return null;
  }

  return new GoogleGenAI({
    apiKey: trimmedKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    const text = String(err ?? '').toLowerCase();
    return (
      text.includes('503') ||
      text.includes('unavailable') ||
      text.includes('service unavailable') ||
      text.includes('high demand') ||
      text.includes('overloaded')
    );
  }

  const record = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; status?: unknown; message?: unknown };
  };

  if (record.status === 503 || record.code === 503 || record.status === 'UNAVAILABLE') {
    return true;
  }

  if (
    record.error &&
    (record.error.code === 503 ||
      record.error.status === 503 ||
      record.error.status === 'UNAVAILABLE')
  ) {
    return true;
  }

  const msg = (
    typeof record.message === 'string' ? record.message : String(err)
  ).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('service unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

export interface ModelRetryOptions {
  primaryModel?: string;
  fallbackModel?: string;
  retryDelaysMs?: readonly number[];
  signal?: AbortSignal;
}

async function delayWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function isGeminiRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    const text = String(err ?? '').toLowerCase();
    return text.includes('429') || text.includes('resource_exhausted') || text.includes('quota');
  }

  const record = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; status?: unknown; message?: unknown };
  };

  if (record.status === 429 || record.code === 429 || record.status === 'RESOURCE_EXHAUSTED') {
    return true;
  }

  if (
    record.error &&
    (record.error.code === 429 ||
      record.error.status === 429 ||
      record.error.status === 'RESOURCE_EXHAUSTED')
  ) {
    return true;
  }

  const msg = (
    typeof record.message === 'string' ? record.message : String(err)
  ).toLowerCase();
  return msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota');
}

export function isGeminiModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    const text = String(err ?? '').toLowerCase();
    return text.includes('404') || text.includes('not_found') || text.includes('no longer available');
  }

  const record = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; status?: unknown; message?: unknown };
  };

  if (record.status === 404 || record.code === 404 || record.status === 'NOT_FOUND') {
    return true;
  }

  if (
    record.error &&
    (record.error.code === 404 ||
      record.error.status === 404 ||
      record.error.status === 'NOT_FOUND')
  ) {
    return true;
  }

  const msg = (
    typeof record.message === 'string' ? record.message : String(err)
  ).toLowerCase();
  return msg.includes('404') || msg.includes('not_found') || msg.includes('no longer available');
}

export async function executeWithModelRetryAndFallback<T>(
  operation: (
    model: string,
    attemptInfo: { attempt: number; isFallback: boolean },
  ) => Promise<T>,
  options?: ModelRetryOptions & {
    canRetry?: (err: unknown) => boolean;
  },
): Promise<T> {
  const primaryModel = options?.primaryModel ?? GEMINI_CHAT_MODEL;
  const fallbackModel = options?.fallbackModel ?? GEMINI_FALLBACK_MODEL;
  const retryDelays = options?.retryDelaysMs ?? DEFAULT_503_RETRY_DELAYS_MS;
  const canRetry = options?.canRetry ?? (() => true);

  let lastError: unknown;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      return await operation(primaryModel, { attempt, isFallback: false });
    } catch (err) {
      lastError = err;
      if (isGeminiRateLimitError(err) && canRetry(err) && fallbackModel && fallbackModel !== primaryModel) {
        console.warn(
          `[ConsumerSaathi] Gemini ${primaryModel} returned 429/RESOURCE_EXHAUSTED. Falling back to ${fallbackModel}.`,
        );
        break;
      }
      if (!isGeminiUnavailableError(err) || !canRetry(err)) {
        throw err;
      }
      if (attempt < retryDelays.length) {
        const waitMs = retryDelays[attempt];
        console.warn(
          `[ConsumerSaathi] Gemini ${primaryModel} returned 503/UNAVAILABLE (attempt ${attempt + 1}/${retryDelays.length + 1}). Retrying in ${waitMs}ms...`,
        );
        await delayWithAbort(waitMs, options?.signal);
      }
    }
  }

  if (fallbackModel && fallbackModel !== primaryModel) {
    const candidateModels = [fallbackModel];
    try {
      console.warn(
        `[ConsumerSaathi] Switching from ${primaryModel} to fallback model ${fallbackModel}.`,
      );
      return await operation(fallbackModel, {
        attempt: retryDelays.length + 1,
        isFallback: true,
      });
    } catch (fallbackErr) {
      lastError = fallbackErr;
      if (!canRetry(fallbackErr) || (!isGeminiModelNotFoundError(fallbackErr) && !isGeminiRateLimitError(fallbackErr))) {
        throw fallbackErr;
      }
      const secondaryModels = ['gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'].filter(
        (m) => m !== primaryModel && !candidateModels.includes(m),
      );
      for (const secondaryModel of secondaryModels) {
        try {
          console.warn(
            `[ConsumerSaathi] Fallback ${fallbackModel} unavailable/rate-limited; trying ${secondaryModel}.`,
          );
          return await operation(secondaryModel, {
            attempt: retryDelays.length + 2,
            isFallback: true,
          });
        } catch (secErr) {
          lastError = secErr;
          if (
            !isGeminiModelNotFoundError(secErr) &&
            !isGeminiRateLimitError(secErr) &&
            !isGeminiUnavailableError(secErr)
          ) {
            throw secErr;
          }
        }
      }
    }
  }

  throw lastError;
}

async function runWithTimeout<T>(operation: () => Promise<T>, timeoutMs: number): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(),
      new Promise<never>((_, reject) => {
        timerId = setTimeout(() => {
          reject(new Error('Gemini request timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export async function callGeminiWithTimeoutAndRetry<T>(
  operation: (model: string) => Promise<T>,
  timeoutMs: number = GEMINI_TIMEOUT_MS,
  options?: ModelRetryOptions,
): Promise<T | null> {
  const primaryModel = options?.primaryModel ?? GEMINI_MODEL;
  const fallbackModel = options?.fallbackModel ?? GEMINI_FALLBACK_MODEL;
  const retryDelays = options?.retryDelaysMs ?? DEFAULT_503_RETRY_DELAYS_MS;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    if (options?.signal?.aborted) {
      return null;
    }
    try {
      return await runWithTimeout(() => operation(primaryModel), timeoutMs);
    } catch (err) {
      if (isGeminiUnavailableError(err)) {
        if (attempt < retryDelays.length) {
          const waitMs = retryDelays[attempt];
          console.warn(
            `[ConsumerSaathi] generateContent (${primaryModel}) returned 503/UNAVAILABLE (attempt ${attempt + 1}/${retryDelays.length + 1}). Retrying in ${waitMs}ms...`,
          );
          try {
            await delayWithAbort(waitMs, options?.signal);
          } catch {
            return null;
          }
          continue;
        }
        if (fallbackModel && fallbackModel !== primaryModel) {
          console.warn(
            `[ConsumerSaathi] generateContent (${primaryModel}) still returned 503/UNAVAILABLE. Falling back to ${fallbackModel}.`,
          );
          try {
            return await runWithTimeout(() => operation(fallbackModel), timeoutMs);
          } catch {
            return null;
          }
        }
        return null;
      }

      // Non-503 error or timeout: retry once immediately, then return null
      if (attempt >= 1) {
        return null;
      }
    }
  }
  return null;
}

export async function classifyQuestionWithGemini(
  client: GeminiClientLike,
  question: string,
  timeoutMs: number = GEMINI_TIMEOUT_MS,
): Promise<QuestionSafetyLabel | null> {
  return callGeminiWithTimeoutAndRetry(async (model) => {
    const response = await client.models.generateContent({
      model,
      contents: question,
      config: {
        temperature: 0,
        systemInstruction:
          'Classify the user question into JSON {"label":"GENERAL"|"PERSONAL"}. Return "PERSONAL" ONLY if the user describes their own specific real-life dispute or transaction and asks you to judge it, predict if they will win, or advise on their case. Return "GENERAL" for general questions asking about consumer law rules, rights, procedures, deadlines, or definitions (even if imperfectly phrased or misspelled).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            label: {
              type: Type.STRING,
              description: 'Either GENERAL or PERSONAL.',
            },
          },
          required: ['label'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Empty classifier response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (parsed.label === 'PERSONAL' || parsed.label === 'GENERAL') {
      return parsed.label;
    }
    return null;
  }, timeoutMs);
}

export async function translateQuestionToEnglishWithGemini(
  client: GeminiClientLike,
  question: string,
  timeoutMs: number = GEMINI_TIMEOUT_MS,
): Promise<string | null> {
  return callGeminiWithTimeoutAndRetry(async (model) => {
    const response = await client.models.generateContent({
      model,
      contents: question,
      config: {
        temperature: 0,
        systemInstruction:
          'Translate the user question into plain English without adding anything. Return JSON {"english": "..."}.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            english: {
              type: Type.STRING,
              description: 'Plain English translation of the user question.',
            },
          },
          required: ['english'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Empty translation response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (typeof parsed.english === 'string' && parsed.english.trim().length > 0) {
      return parsed.english.trim();
    }
    return null;
  }, timeoutMs);
}

export async function rewriteSearchQueriesWithGemini(
  client: GeminiClientLike,
  question: string,
  timeoutMs: number = GEMINI_TIMEOUT_MS,
): Promise<string[] | null> {
  return callGeminiWithTimeoutAndRetry(async (model) => {
    const response = await client.models.generateContent({
      model,
      contents: question,
      config: {
        temperature: 0,
        systemInstruction:
          'Rewrite the user message as up to 3 short search phrases using only everyday consumer-law words: refund, defective product, complaint, deadline, Commission, online order, cancellation, advertisement, helpline. Never answer the question and use only these topics. Return JSON {"queries": ["...", "..."]}.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            queries: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 short consumer-law search phrases.',
            },
          },
          required: ['queries'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Empty rewrite response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!Array.isArray(parsed.queries)) {
      return null;
    }

    const queries = parsed.queries
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim())
      .slice(0, 3);

    return queries.length > 0 ? queries : null;
  }, timeoutMs);
}

export async function generateGroundedAnswerWithGemini(
  client: GeminiClientLike,
  question: string,
  retrievedPassages: Passage[],
  lang: ChatLanguage = 'en',
  timeoutMs: number = GEMINI_TIMEOUT_MS,
): Promise<ModelAnswerPayload | null> {
  if (retrievedPassages.length === 0) {
    return null;
  }

  const numberedPassages = retrievedPassages
    .map(
      (passage, index) =>
        `[${index + 1}] id: ${passage.id}\nDocument: ${passage.document}\nSection: ${passage.section}\nText: ${passage.text}`,
    )
    .join('\n\n');

  const systemInstruction =
    lang === 'hi'
      ? 'Write the answer in simple Hindi (Devanagari) in 2-4 sentences. Use ONLY the numbered passages. Keep section and rule numbers, rupee amounts and terms like Grievance Officer and e-Daakhil in their original form. Never add facts that are not in the passages.'
      : 'Use ONLY the numbered passages. If they do not answer the question, set answer to NOT_COVERED. Mention a Section or Rule number only if it appears in a passage you used. Explain the law in general terms; never judge a personal dispute or predict an outcome. 2-4 sentences.';

  return callGeminiWithTimeoutAndRetry(async (model) => {
    const response = await client.models.generateContent({
      model,
      contents: `Numbered passages:\n${numberedPassages}\n\nUser question: ${question}`,
      config: {
        temperature: 0.2,
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: '2-4 sentence general legal explanation based only on the passages, or NOT_COVERED.',
            },
            used_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'List of passage id strings used from the numbered passages.',
            },
          },
          required: ['answer', 'used_ids'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Empty generator response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (typeof parsed.answer !== 'string' || !Array.isArray(parsed.used_ids)) {
      return null;
    }

    const usedIds = parsed.used_ids.filter((id): id is string => typeof id === 'string');
    return {
      answer: parsed.answer.trim(),
      used_ids: usedIds,
    };
  }, timeoutMs);
}

export async function analyzeAttachmentWithGemini(
  client: MultimodalGeminiClientLike,
  question: string,
  attachments: readonly ChatAttachmentPayload[],
  passages: readonly Passage[],
  lang: ChatLanguage = 'en',
  timeoutMs: number = GEMINI_ATTACHMENT_TIMEOUT_MS,
): Promise<AttachmentAnalysisPayload | null> {
  if (attachments.length === 0) {
    return null;
  }

  const passageContext = passages
    .map(
      (passage, index) =>
        `[${index + 1}] id: ${passage.id}\nDocument: ${passage.document}\nSection: ${passage.section}\nText: ${passage.text}`,
    )
    .join('\n\n');

  const attachmentLabels = attachments
    .map((att, idx) => `Attachment ${idx + 1}: ${att.name} (${att.mimeType})`)
    .join('\n');

  const systemInstruction =
    lang === 'hi'
      ? [
          'आप ConsumerSaathi हैं, जो भारत के उपभोक्ता संरक्षण अधिनियम, 2019 और उपभोक्ता संरक्षण (ई-कॉमर्स) नियम, 2020 के आधार पर सामान्य कानूनी जानकारी देते हैं।',
          'संलग्न PDF या चित्र (जैसे बिल, रसीद, वारंटी कार्ड, ऑर्डर स्क्रीनशॉट या खराब उत्पाद की फोटो) को ध्यानपूर्वक पढ़ें और उसका विश्लेषण करें।',
          'उत्तर सरल, स्पष्ट हिंदी (देवनागरी) में दें। पहले दस्तावेज़/चित्र में दिखने वाले मुख्य विवरण (जैसे विक्रेता/प्लेटफॉर्म, राशि, तारीख, वारंटी/रिफंड शर्तें या समस्या) संक्षेप में बताएं, और फिर दिए गए संदर्भ अंशों (passages) के आधार पर सामान्य उपभोक्ता अधिकार समझाएं।',
          'केवल दिए गए संदर्भ अंशों की id को used_ids में शामिल करें और धारा/नियम संख्या तभी लिखें जब वह आपके चुने हुए अंश में हो। व्यक्तिगत विवाद पर कोई बाध्यकारी कानूनी सलाह या जीत-हार की भविष्यवाणी न करें।',
          'यदि दस्तावेज़ या प्रश्न ऑनलाइन खरीदारी/ई-कॉमर्स से जुड़ा है तो is_ecommerce को true रखें, अन्यथा false रखें।',
        ].join(' ')
      : [
          'You are ConsumerSaathi, providing general consumer law information grounded in the Consumer Protection Act, 2019 and the Consumer Protection (E-Commerce) Rules, 2020.',
          'Carefully read and analyze the attached PDF or image (such as an invoice, receipt, warranty card, order screenshot, notice, or product defect photo).',
          'Write a clear, helpful response in plain English (3-6 sentences). First summarize key consumer-relevant details visible in the document/image (such as seller/platform, dates, charges, warranty/cancellation terms, or visible issues), then explain the relevant general consumer rights and rules using ONLY the provided reference passages.',
          'Include the matching passage id strings in used_ids, and mention Section or Rule numbers only if they appear in the passages you selected. Provide general legal information only—never give binding legal advice or predict the outcome of a personal dispute.',
          'Set is_ecommerce to true if the attached document/image or prompt relates to an online order, app, website, or e-commerce platform; otherwise false.',
        ].join(' ');

  const attachmentParts = attachments.map((att) => ({
    inlineData: {
      mimeType: att.mimeType,
      data: att.data,
    },
  }));

  const textPart = {
    text: `Attached files:\n${attachmentLabels}\n\nReference Consumer Law Passages:\n${passageContext}\n\nUser prompt: ${question}`,
  };

  return callGeminiWithTimeoutAndRetry(async (model) => {
    const response = await client.models.generateContent({
      model,
      contents: {
        parts: [...attachmentParts, textPart],
      },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description:
                'Clear analysis of the uploaded PDF/image and general consumer law explanation.',
            },
            used_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'List of matching passage id strings from the reference passages.',
            },
            is_ecommerce: {
              type: Type.BOOLEAN,
              description: 'Whether the document/image or query involves online/e-commerce.',
            },
          },
          required: ['answer', 'used_ids', 'is_ecommerce'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('Empty attachment analysis response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (typeof parsed.answer !== 'string' || !parsed.answer.trim()) {
      return null;
    }

    const usedIds = Array.isArray(parsed.used_ids)
      ? parsed.used_ids.filter((id): id is string => typeof id === 'string')
      : [];

    return {
      answer: parsed.answer.trim(),
      used_ids: usedIds,
      is_ecommerce: parsed.is_ecommerce === true,
    };
  }, timeoutMs, {
    primaryModel: GEMINI_MULTIMODAL_MODEL,
    fallbackModel: GEMINI_FALLBACK_MODEL,
  });
}

export function stripBase64Prefix(data: string): string {
  const match = data.trim().match(/^data:[^;]+;base64,(.+)$/);
  return (match ? match[1] : data).replace(/\s+/g, '');
}

export function buildTurnParts(
  text: string,
  attachments?: readonly ChatAttachmentPayload[],
): MultimodalPart[] {
  const parts: MultimodalPart[] = [];

  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      const cleanedData = stripBase64Prefix(att.data);
      if (cleanedData) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: cleanedData,
          },
        });
      }
    }
  }

  const trimmed = text.trim();
  if (trimmed) {
    parts.push({ text: trimmed });
  } else if (parts.length > 0) {
    parts.push({ text: 'Please review the attached file(s).' });
  }

  return parts;
}

export function buildGeminiHistory(
  history: readonly ChatHistoryTurn[],
): GeminiContentTurn[] {
  const turns: GeminiContentTurn[] = [];

  for (const item of history) {
    if (item.role !== 'user' && item.role !== 'model') continue;

    if (item.role === 'user') {
      const parts = buildTurnParts(item.text, item.attachments);
      if (parts.length === 0) continue;

      if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
        turns[turns.length - 1].parts.push(...parts);
      } else {
        turns.push({ role: 'user', parts });
      }
    } else {
      const trimmed = item.text.trim();
      if (!trimmed || turns.length === 0) continue;
      if (turns[turns.length - 1].role === 'model') {
        turns[turns.length - 1].parts.push({ text: trimmed });
      } else {
        turns.push({ role: 'model', parts: [{ text: trimmed }] });
      }
    }
  }

  while (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns.pop();
  }

  return turns;
}

function extractReadableErrorMessage(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const trimmed = rawMessage.trim();
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        message?: unknown;
        error?: { message?: unknown };
      };
      if (typeof parsed.error?.message === 'string' && parsed.error.message.trim()) {
        return parsed.error.message.trim();
      }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim();
      }
    } catch {
      // Fall through if not valid JSON
    }
  }
  return trimmed;
}

export function formatGeminiErrorMessage(
  err: unknown,
  lang: ChatLanguage = 'en',
): { status: number; message: string } {
  const cleanMessage = extractReadableErrorMessage(err);
  const lower = cleanMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message:
        lang === 'hi'
          ? 'Gemini API प्रमाणीकरण विफल रहा। कृपया Settings > Secrets में GEMINI_API_KEY जाँचें।'
          : 'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (isGeminiRateLimitError(err) || lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        lang === 'hi'
          ? 'Gemini API की उपयोग सीमा (quota/rate limit) समाप्त हो गई है। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
          : 'Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
    };
  }

  if (isGeminiUnavailableError(err)) {
    return {
      status: 503,
      message:
        lang === 'hi'
          ? 'AI सेवा अस्थायी रूप से व्यस्त है। कृपया कुछ सेकंड बाद पुनः प्रयास करें।'
          : 'The AI service is temporarily busy. Please try again in a few seconds.',
    };
  }

  if (isGeminiModelNotFoundError(err) || lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      message:
        lang === 'hi'
          ? `चयनित Gemini मॉडल (${GEMINI_CHAT_MODEL}) उपलब्ध नहीं हो सका: ${cleanMessage}`
          : `Gemini model (${GEMINI_CHAT_MODEL}) returned not found: ${cleanMessage}`,
    };
  }

  return {
    status: 502,
    message:
      lang === 'hi'
        ? 'Gemini सेवा से उत्तर प्राप्त नहीं हो सका। कृपया कुछ क्षण बाद पुनः प्रयास करें।'
        : 'Could not get a response from Gemini. Please try again in a moment.',
  };
}

export interface ConversationalChatParams {
  client: ChatGeminiClientLike;
  message: string;
  lang: ChatLanguage;
  responseLength?: ResponseLength;
  responseFormat?: ResponseFormat;
  history?: readonly ChatHistoryTurn[];
  attachments?: readonly ChatAttachmentPayload[];
  passages?: readonly Passage[];
  retryDelaysMs?: readonly number[];
  fallbackModel?: string;
  signal?: AbortSignal;
}

export interface ConversationalStructuredResult {
  inScope: boolean;
  answer: string;
  citations: ReturnType<typeof toCitation>[];
  procedure: Array<{ step: string; authority: string }>;
}

export function formatKnowledgeBaseForPrompt(passages: readonly Passage[]): string {
  return passages
    .map(
      (p) =>
        `[id: ${p.id}] ${p.document} | ${p.section} | Authority: ${p.authority}\n${p.text}`,
    )
    .join('\n\n');
}

export function buildWrappedUserPrompt(params: {
  message: string;
  lang: ChatLanguage;
  responseLength: ResponseLength;
  responseFormat: ResponseFormat;
  passages: readonly Passage[];
  attachments?: readonly ChatAttachmentPayload[];
}): string {
  const trimmed = params.message.trim();
  const attachmentSummary =
    params.attachments && params.attachments.length > 0
      ? `Attached Files: ${params.attachments.map((a) => `${a.name} (${a.mimeType})`).join(', ')}\n`
      : '';

  const kbBlock =
    params.passages.length > 0
      ? `Reference Consumer Law Passages:\n${formatKnowledgeBaseForPrompt(params.passages)}\n\n`
      : '';

  return [
    kbBlock,
    'Active Constraints:',
    `- Language: ${params.lang === 'hi' ? 'हिन्दी (Devanagari script)' : 'English'}`,
    `- ${getLengthDirective(params.responseLength)}`,
    `- ${getFormatDirective(params.responseFormat)}`,
    '- Answer ONLY the specific consumer problem directly using the matched passages/attachments above. Keep tone formal and encyclopedic with zero greetings, meta-phrases, or repeated disclaimers.',
    '',
    `${attachmentSummary}User Query: ${trimmed || 'Analyze the attached file(s) for consumer law compliance, billing, warranty, or defect provisions.'}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

type JsonContainerState =
  | {
      type: 'object';
      phase: 'key_or_end' | 'colon' | 'value' | 'comma_or_end';
      currentKey: string;
    }
  | {
      type: 'array';
      phase: 'value_or_end' | 'comma_or_end';
    };

export class StreamingAnswerFieldExtractor {
  private mode: 'detecting' | 'plain' | 'json' = 'detecting';
  private stack: JsonContainerState[] = [];
  private inString = false;
  private stringTarget: 'key' | 'answer' | 'skip' = 'skip';
  private stringEscape = false;
  private unicodeBuf: string | null = null;
  private keyBuf = '';
  private literalBuf = '';
  private collectingInScopeLiteral = false;
  private inScopeValue: boolean | null = null;
  private answerDone = false;

  reset(): void {
    this.mode = 'detecting';
    this.stack = [];
    this.inString = false;
    this.stringTarget = 'skip';
    this.stringEscape = false;
    this.unicodeBuf = null;
    this.keyBuf = '';
    this.literalBuf = '';
    this.collectingInScopeLiteral = false;
    this.inScopeValue = null;
    this.answerDone = false;
  }

  feed(chunk: string): string {
    if (!chunk) return '';
    if (this.mode === 'plain') {
      return chunk;
    }

    let emitted = '';

    for (let i = 0; i < chunk.length; i += 1) {
      const ch = chunk[i];

      if (this.mode === 'detecting') {
        if (/\s/.test(ch)) {
          continue;
        }
        if (ch === '{') {
          this.mode = 'json';
          this.stack.push({ type: 'object', phase: 'key_or_end', currentKey: '' });
          continue;
        }
        this.mode = 'plain';
        emitted += chunk.slice(i);
        break;
      }

      if (this.inString) {
        if (this.unicodeBuf !== null) {
          this.unicodeBuf += ch;
          if (this.unicodeBuf.length === 4) {
            const code = parseInt(this.unicodeBuf, 16);
            const decoded = Number.isNaN(code) ? '' : String.fromCharCode(code);
            if (this.stringTarget === 'key') {
              this.keyBuf += decoded;
            } else if (this.stringTarget === 'answer' && this.inScopeValue !== false && !this.answerDone) {
              emitted += decoded;
            }
            this.unicodeBuf = null;
          }
          continue;
        }

        if (this.stringEscape) {
          this.stringEscape = false;
          if (ch === 'u') {
            this.unicodeBuf = '';
            continue;
          }
          let unescaped = ch;
          if (ch === 'n') unescaped = '\n';
          else if (ch === 'r') unescaped = '\r';
          else if (ch === 't') unescaped = '\t';
          else if (ch === 'b') unescaped = '\b';
          else if (ch === 'f') unescaped = '\f';

          if (this.stringTarget === 'key') {
            this.keyBuf += unescaped;
          } else if (this.stringTarget === 'answer' && this.inScopeValue !== false && !this.answerDone) {
            emitted += unescaped;
          }
          continue;
        }

        if (ch === '\\') {
          this.stringEscape = true;
          continue;
        }

        if (ch === '"') {
          this.inString = false;
          const top = this.stack[this.stack.length - 1];
          if (this.stringTarget === 'key' && top?.type === 'object') {
            top.currentKey = this.keyBuf;
            top.phase = 'colon';
          } else {
            if (this.stringTarget === 'answer') {
              this.answerDone = true;
            }
            if (top?.type === 'object') {
              top.phase = 'comma_or_end';
            } else if (top?.type === 'array') {
              top.phase = 'comma_or_end';
            }
          }
          this.keyBuf = '';
          this.stringTarget = 'skip';
          continue;
        }

        if (this.stringTarget === 'key') {
          this.keyBuf += ch;
        } else if (this.stringTarget === 'answer' && this.inScopeValue !== false && !this.answerDone) {
          emitted += ch;
        }
        continue;
      }

      if (this.collectingInScopeLiteral) {
        if (/[a-z]/i.test(ch)) {
          this.literalBuf += ch;
          continue;
        }
        if (this.literalBuf === 'false') {
          this.inScopeValue = false;
        } else if (this.literalBuf === 'true') {
          this.inScopeValue = true;
        }
        this.literalBuf = '';
        this.collectingInScopeLiteral = false;
      }

      if (/\s/.test(ch)) {
        continue;
      }

      const top = this.stack[this.stack.length - 1];
      if (!top) {
        continue;
      }

      if (ch === '"') {
        this.inString = true;
        this.stringEscape = false;
        this.unicodeBuf = null;
        if (top.type === 'object' && top.phase === 'key_or_end') {
          this.stringTarget = 'key';
          this.keyBuf = '';
        } else if (
          this.stack.length === 1 &&
          top.type === 'object' &&
          top.phase === 'value' &&
          top.currentKey === 'answer'
        ) {
          this.stringTarget = 'answer';
        } else {
          this.stringTarget = 'skip';
        }
        continue;
      }

      if (top.type === 'object' && top.phase === 'colon' && ch === ':') {
        top.phase = 'value';
        continue;
      }

      if (ch === '{') {
        if (top.type === 'object' && top.phase === 'value') {
          top.phase = 'comma_or_end';
        } else if (top.type === 'array' && top.phase === 'value_or_end') {
          top.phase = 'comma_or_end';
        }
        this.stack.push({ type: 'object', phase: 'key_or_end', currentKey: '' });
        continue;
      }

      if (ch === '[') {
        if (top.type === 'object' && top.phase === 'value') {
          top.phase = 'comma_or_end';
        } else if (top.type === 'array' && top.phase === 'value_or_end') {
          top.phase = 'comma_or_end';
        }
        this.stack.push({ type: 'array', phase: 'value_or_end' });
        continue;
      }

      if (ch === '}' || ch === ']') {
        this.stack.pop();
        continue;
      }

      if (ch === ',') {
        if (top.type === 'object') {
          top.phase = 'key_or_end';
          top.currentKey = '';
        } else {
          top.phase = 'value_or_end';
        }
        continue;
      }

      if (
        this.stack.length === 1 &&
        top.type === 'object' &&
        top.phase === 'value' &&
        top.currentKey === 'in_scope'
      ) {
        this.collectingInScopeLiteral = true;
        this.literalBuf = ch;
        top.phase = 'comma_or_end';
        continue;
      }

      if (top.type === 'object' && top.phase === 'value') {
        top.phase = 'comma_or_end';
      } else if (top.type === 'array' && top.phase === 'value_or_end') {
        top.phase = 'comma_or_end';
      }
    }

    return emitted;
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function stripDuplicateDisclaimer(text: string): string {
  const cleaned = text.trim();
  const lines = cleaned.split(/\n+/);
  while (lines.length > 1) {
    const tail = lines[lines.length - 1].trim();
    if (
      /^(?:disclaimer|note|अस्वीकरण|नोट)\s*[:：-]?/i.test(tail) ||
      /provides general legal information,?\s+not (?:formal )?legal advice/i.test(tail) ||
      /सामान्य कानूनी जानकारी प्रदान करता है,?\s+कानूनी सलाह नहीं/u.test(tail)
    ) {
      lines.pop();
      continue;
    }
    break;
  }
  return lines.join('\n\n').trim();
}

export function sanitizeFormalAnswer(text: string): string {
  let cleaned = text.trim();
  // Strip accidental chatty greeting/filler openers if emitted by the model
  cleaned = cleaned.replace(
    /^(?:(?:hello|hi|hey|greetings|great question|good question|sure|certainly|of course|i['’]m happy to help|happy to help|thank you for asking)[!.,:\s-]+)+/i,
    '',
  );
  // Strip internal prompt-leakage clauses such as "Based on the provided text," or "While the provided text does not mention..."
  cleaned = cleaned.replace(
    /(?:^|\n)\s*(?:based on|according to)\s+the\s+provided\s+(?:text|passages?|documents?|excerpts?|context|knowledge\s+base|reference\s+(?:text|passages?))[,:\s-]+/gi,
    (m) => (m.startsWith('\n') ? '\n' : ''),
  );
  cleaned = cleaned.replace(
    /\b(?:while|although|though)\s+the\s+provided\s+(?:text|passages?|excerpts?|documents?|context)\s+(?:do|does)\s+not\s+(?:explicitly\s+)?(?:mention|specify|state|cover|detail)[^,.;\n]*[,;\s]+/gi,
    '',
  );
  cleaned = cleaned.replace(
    /[^.!?\n]*\bthe\s+provided\s+(?:text|passages?|excerpts?|documents?|context)\s+(?:do|does)\s+not\s+(?:explicitly\s+)?(?:mention|specify|state|cover|detail)[^.!?\n]*[.!?]?\s*/gi,
    '',
  );
  cleaned = cleaned.replace(
    /(?:^|[\s.])(?:दिए\s+गए|उपलब्ध)\s+(?:पाठ|अंशों?|संदर्भों?)\s+में\s+[^।.\n]*उल्लेख\s+नहीं\s+है[।.,:\s]*/gu,
    ' ',
  );
  // Convert inline bullet lists like "* First item. * Second item." into proper newline-separated bullets
  if (/^(?:\*|-)\s+/.test(cleaned) && !cleaned.includes('\n')) {
    cleaned = cleaned.replace(/([.!?।])\s+(?:\*|-)\s+(?=[\p{L}\d*])/gu, '$1\n- ');
    cleaned = cleaned.replace(/^\*\s+/, '- ');
  }
  if (cleaned.length > 0 && /^[a-z]/.test(cleaned)) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

function resolveGroundedCitationsAndProcedure(params: {
  answer: string;
  usedIds: readonly unknown[];
  passages: readonly Passage[];
  matchedPassages: readonly Passage[];
  userMessage: string;
  lang: ChatLanguage;
  responseLength: ResponseLength;
  hasAttachments?: boolean;
}): {
  citations: ReturnType<typeof toCitation>[];
  procedure: Array<{ step: string; authority: string }>;
} {
  const passageById = new Map(params.passages.map((p) => [p.id, p]));
  const seenIds = new Set<string>();
  const resolvedPassages: Passage[] = [];

  for (const rawId of params.usedIds) {
    if (typeof rawId !== 'string') continue;
    const id = rawId.trim();
    if (!id || seenIds.has(id)) continue;
    const found = passageById.get(id);
    if (found) {
      seenIds.add(id);
      resolvedPassages.push(found);
    }
    if (resolvedPassages.length >= 3) break;
  }

  if (resolvedPassages.length === 0) {
    const mentionedRefs = extractLegalReferences(convertDevanagariDigitsToAscii(params.answer));
    if (mentionedRefs.size > 0) {
      for (const passage of params.passages) {
        const passageRefs = extractLegalReferences(passage.section);
        const overlaps = Array.from(passageRefs).some((ref) => mentionedRefs.has(ref));
        if (overlaps && !seenIds.has(passage.id)) {
          seenIds.add(passage.id);
          resolvedPassages.push(passage);
        }
        if (resolvedPassages.length >= 3) break;
      }
    }
  }

  if (resolvedPassages.length === 0 && params.matchedPassages.length > 0) {
    for (const passage of params.matchedPassages.slice(0, 3)) {
      if (!seenIds.has(passage.id)) {
        seenIds.add(passage.id);
        resolvedPassages.push(passage);
      }
    }
  }

  const citations = resolvedPassages.map((p) => toCitation(p));
  const maxSteps = params.responseLength === 'concise' ? 3 : 5;
  const procedure =
    resolvedPassages.length > 0
      ? buildProcedureFromPassages(resolvedPassages, params.userMessage, params.lang, maxSteps)
      : params.hasAttachments
        ? buildProcedureSteps(params.userMessage, params.lang).slice(0, maxSteps)
        : [];

  return { citations, procedure };
}

export function parseConversationalStructuredPayload(
  rawText: string,
  options: {
    lang: ChatLanguage;
    responseLength: ResponseLength;
    userMessage: string;
    passages: readonly Passage[];
    matchedPassages?: readonly Passage[];
    hasAttachments?: boolean;
  },
): ConversationalStructuredResult {
  const matchedPassages = options.matchedPassages ?? [];
  const cleanedRaw = stripJsonCodeFences(rawText);

  if (!cleanedRaw.startsWith('{')) {
    const plainAnswer = sanitizeFormalAnswer(stripDuplicateDisclaimer(cleanedRaw));
    const { citations, procedure } = resolveGroundedCitationsAndProcedure({
      answer: plainAnswer,
      usedIds: [],
      passages: options.passages,
      matchedPassages,
      userMessage: options.userMessage,
      lang: options.lang,
      responseLength: options.responseLength,
      hasAttachments: options.hasAttachments,
    });
    return {
      inScope: true,
      answer: plainAnswer,
      citations,
      procedure,
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleanedRaw) as Record<string, unknown>;
  } catch {
    const partialExtractor = new StreamingAnswerFieldExtractor();
    const extractedAnswer = partialExtractor.feed(cleanedRaw);
    const fallbackText = extractedAnswer.trim() || cleanedRaw;
    const plainAnswer = sanitizeFormalAnswer(stripDuplicateDisclaimer(fallbackText));
    const { citations, procedure } = resolveGroundedCitationsAndProcedure({
      answer: plainAnswer,
      usedIds: [],
      passages: options.passages,
      matchedPassages,
      userMessage: options.userMessage,
      lang: options.lang,
      responseLength: options.responseLength,
      hasAttachments: options.hasAttachments,
    });
    return {
      inScope: true,
      answer: plainAnswer,
      citations,
      procedure,
    };
  }

  const inScope = parsed.in_scope !== false;
  if (!inScope) {
    return {
      inScope: false,
      answer: getOutOfScopeRefusalText(options.lang),
      citations: [],
      procedure: [],
    };
  }

  const rawAnswer = typeof parsed.answer === 'string' ? parsed.answer : '';
  const answer = sanitizeFormalAnswer(stripDuplicateDisclaimer(rawAnswer));
  if (!answer) {
    throw new Error('Gemini returned an empty answer field.');
  }

  const usedIds = Array.isArray(parsed.used_ids) ? parsed.used_ids : [];
  const { citations, procedure } = resolveGroundedCitationsAndProcedure({
    answer,
    usedIds,
    passages: options.passages,
    matchedPassages,
    userMessage: options.userMessage,
    lang: options.lang,
    responseLength: options.responseLength,
    hasAttachments: options.hasAttachments,
  });

  return {
    inScope: true,
    answer,
    citations,
    procedure,
  };
}

export async function streamConversationalReply(
  params: ConversationalChatParams & {
    onChunk: (deltaText: string) => void;
  },
): Promise<ConversationalStructuredResult> {
  const responseLength = params.responseLength ?? 'balanced';
  const responseFormat = params.responseFormat ?? 'auto';
  const allPassages = params.passages ?? [];
  const hasAttachments = Boolean(params.attachments && params.attachments.length > 0);
  const matchedPassages = selectTopRelevantPassages({
    query: params.message,
    passages: allPassages,
    maxPassages: 3,
    history: params.history,
    hasAttachments,
  });

  const geminiHistory = buildGeminiHistory(params.history ?? []);
  const wrappedPrompt = buildWrappedUserPrompt({
    message: params.message,
    lang: params.lang,
    responseLength,
    responseFormat,
    passages: matchedPassages,
    attachments: params.attachments,
  });
  const currentParts = buildTurnParts(wrappedPrompt, params.attachments);
  const systemInstruction = buildSystemInstruction(
    params.lang,
    responseLength,
    responseFormat,
  );
  const contents: GeminiContentTurn[] = [
    ...geminiHistory,
    { role: 'user', parts: currentParts },
  ];

  let rawFullText = '';
  let streamedCharCount = 0;

  const finalRaw = await executeWithModelRetryAndFallback(
    async (model) => {
      rawFullText = '';
      streamedCharCount = 0;
      const extractor = new StreamingAnswerFieldExtractor();
      const config = {
        systemInstruction,
        maxOutputTokens: getMaxOutputTokens(responseLength, model),
        thinkingConfig: getThinkingConfigForModel(model),
        responseMimeType: 'application/json',
        responseSchema: CONVERSATIONAL_RESPONSE_SCHEMA,
      };

      let stream: AsyncIterable<{ text?: string }>;
      if (params.client.models?.generateContentStream) {
        stream = await params.client.models.generateContentStream({
          model,
          contents,
          config,
        });
      } else if (params.client.chats?.create) {
        const chat = params.client.chats.create({
          model,
          history: geminiHistory,
          config,
        });
        stream = await chat.sendMessageStream({
          message: currentParts,
        });
      } else {
        throw new Error('Gemini client does not implement generateContentStream or chats.create.');
      }

      for await (const chunk of stream) {
        if (params.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        const delta = chunk.text ?? '';
        if (delta.length > 0) {
          rawFullText += delta;
          const answerDelta = extractor.feed(delta);
          if (answerDelta.length > 0) {
            streamedCharCount += answerDelta.length;
            params.onChunk(answerDelta);
          }
        }
      }

      const trimmedRaw = rawFullText.trim();
      if (!trimmedRaw) {
        throw new Error('Gemini returned an empty streaming response.');
      }
      return trimmedRaw;
    },
    {
      primaryModel: GEMINI_CHAT_MODEL,
      fallbackModel: params.fallbackModel ?? GEMINI_FALLBACK_MODEL,
      retryDelaysMs: params.retryDelaysMs,
      signal: params.signal,
      canRetry: () => streamedCharCount === 0 && rawFullText.length === 0,
    },
  );

  return parseConversationalStructuredPayload(finalRaw, {
    lang: params.lang,
    responseLength,
    userMessage: params.message,
    passages: allPassages,
    matchedPassages,
    hasAttachments,
  });
}

export async function generateConversationalReply(
  params: ConversationalChatParams,
): Promise<ConversationalStructuredResult> {
  const responseLength = params.responseLength ?? 'balanced';
  const responseFormat = params.responseFormat ?? 'auto';
  const allPassages = params.passages ?? [];
  const hasAttachments = Boolean(params.attachments && params.attachments.length > 0);
  const matchedPassages = selectTopRelevantPassages({
    query: params.message,
    passages: allPassages,
    maxPassages: 3,
    history: params.history,
    hasAttachments,
  });

  const geminiHistory = buildGeminiHistory(params.history ?? []);
  const wrappedPrompt = buildWrappedUserPrompt({
    message: params.message,
    lang: params.lang,
    responseLength,
    responseFormat,
    passages: matchedPassages,
    attachments: params.attachments,
  });
  const currentParts = buildTurnParts(wrappedPrompt, params.attachments);
  const systemInstruction = buildSystemInstruction(
    params.lang,
    responseLength,
    responseFormat,
  );
  const contents: GeminiContentTurn[] = [
    ...geminiHistory,
    { role: 'user', parts: currentParts },
  ];

  const rawText = await executeWithModelRetryAndFallback(
    async (model) => {
      const config = {
        systemInstruction,
        maxOutputTokens: getMaxOutputTokens(responseLength, model),
        thinkingConfig: getThinkingConfigForModel(model),
        responseMimeType: 'application/json',
        responseSchema: CONVERSATIONAL_RESPONSE_SCHEMA,
      };

      let response: { text?: string };
      if (params.client.models?.generateContent) {
        response = await params.client.models.generateContent({
          model,
          contents,
          config,
        });
      } else if (params.client.chats?.create) {
        const chat = params.client.chats.create({
          model,
          history: geminiHistory,
          config,
        });
        response = await chat.sendMessage({
          message: currentParts,
        });
      } else {
        throw new Error('Gemini client does not implement generateContent or chats.create.');
      }

      const trimmed = response.text?.trim() ?? '';
      if (!trimmed) {
        const meta = response as {
          candidates?: Array<{ finishReason?: string }>;
          usageMetadata?: Record<string, unknown>;
        };
        const finishReason = meta.candidates?.[0]?.finishReason ?? 'unknown';
        throw new Error(
          `Gemini returned an empty response (model=${model}, finish=${finishReason}, usage=${JSON.stringify(meta.usageMetadata ?? {})}).`,
        );
      }

      return trimmed;
    },
    {
      primaryModel: GEMINI_CHAT_MODEL,
      fallbackModel: params.fallbackModel ?? GEMINI_FALLBACK_MODEL,
      retryDelaysMs: params.retryDelaysMs,
      signal: params.signal,
    },
  );

  return parseConversationalStructuredPayload(rawText, {
    lang: params.lang,
    responseLength,
    userMessage: params.message,
    passages: allPassages,
    matchedPassages,
    hasAttachments,
  });
}
