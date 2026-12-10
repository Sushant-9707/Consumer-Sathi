import { KNOWLEDGE_BASE, type Passage } from '../knowledgeBase.ts';
import {
  CONSUMERSAATHI_DISCLAIMER,
  CONSUMERSAATHI_DISCLAIMER_HI,
  type AllowedAttachmentMimeType,
  type BotChatMessage,
  type ChatApiResponse,
  type ChatAttachment,
  type ChatAttachmentPayload,
  type ChatCitation,
  type ChatFontSize,
  type ChatHistoryTurn,
  type ChatLanguage,
  type ChatMessage,
  type ChatSession,
  type ChatTheme,
  type ProcedureStep,
  type ResponseFormat,
  type ResponseLength,
  type UserChatMessage,
} from './types.ts';

export const LANGUAGE_STORAGE_KEY = 'consumersaathi-lang';
export const THEME_STORAGE_KEY = 'consumersaathi-theme';
export const RESPONSE_LENGTH_STORAGE_KEY = 'consumersaathi-response-length';
export const RESPONSE_FORMAT_STORAGE_KEY = 'consumersaathi-response-format';
export const FONT_SIZE_STORAGE_KEY = 'consumersaathi-font-size';
export const HIGH_CONTRAST_STORAGE_KEY = 'consumersaathi-high-contrast';
export const FIRST_VISIT_STORAGE_KEY = 'consumersaathi-notice-accepted';
export const CHAT_SESSIONS_STORAGE_KEY = 'consumersaathi-chat-sessions';
export const ACTIVE_SESSION_STORAGE_KEY = 'consumersaathi-active-session';

export const ALLOWED_ATTACHMENT_MIME_TYPES: readonly AllowedAttachmentMimeType[] = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
];

export const MAX_ATTACHMENT_SIZE_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_MESSAGE = 3;
export const MAX_STORED_SESSIONS = 50;

export const DEFAULT_ATTACHMENT_PROMPT_EN =
  'Analyze this document/image for consumer rights, billing, warranty, or product issues.';
export const DEFAULT_ATTACHMENT_PROMPT_HI =
  'उपभोक्ता अधिकारों, बिलिंग, वारंटी या उत्पाद से जुड़ी समस्याओं के लिए इस दस्तावेज़/चित्र का विश्लेषण करें।';

export interface PortalLink {
  id: string;
  labelEn: string;
  labelHi: string;
  url: string;
}

export function containsDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function loadStoredLanguage(): ChatLanguage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'hi' || saved === 'en') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access failures
  }
  return 'en';
}

export function saveStoredLanguage(lang: ChatLanguage): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadStoredTheme(): ChatTheme {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access failures
  }
  return 'light';
}

export function saveStoredTheme(theme: ChatTheme): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadStoredResponseLength(): ResponseLength {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(RESPONSE_LENGTH_STORAGE_KEY);
      if (saved === 'concise' || saved === 'balanced' || saved === 'detailed') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access failures
  }
  return 'balanced';
}

export function saveStoredResponseLength(length: ResponseLength): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RESPONSE_LENGTH_STORAGE_KEY, length);
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadStoredResponseFormat(): ResponseFormat {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(RESPONSE_FORMAT_STORAGE_KEY);
      if (saved === 'auto' || saved === 'bullets' || saved === 'paragraphs') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access failures
  }
  return 'auto';
}

export function saveStoredResponseFormat(format: ResponseFormat): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RESPONSE_FORMAT_STORAGE_KEY, format);
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadStoredFontSize(): ChatFontSize {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
      if (saved === '14' || saved === '16' || saved === '20') {
        return Number(saved) as ChatFontSize;
      }
    }
  } catch {
    // Ignore storage access failures
  }
  return 16;
}

export function saveStoredFontSize(size: ChatFontSize): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(size));
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadStoredHighContrast(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(HIGH_CONTRAST_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access failures
  }
  return false;
}

export function saveStoredHighContrast(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(HIGH_CONTRAST_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage write failures
  }
}

export function loadFirstVisitAccepted(): boolean {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(FIRST_VISIT_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access failures
  }
  return false;
}

export function saveFirstVisitAccepted(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(FIRST_VISIT_STORAGE_KEY, 'true');
    }
  } catch {
    // Ignore storage write failures
  }
}

export function isAllowedAttachmentMimeType(
  mimeType: string,
): mimeType is AllowedAttachmentMimeType {
  return (ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function getDefaultAttachmentPrompt(lang: ChatLanguage): string {
  return lang === 'hi' ? DEFAULT_ATTACHMENT_PROMPT_HI : DEFAULT_ATTACHMENT_PROMPT_EN;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function getAttachmentShortType(mimeType: AllowedAttachmentMimeType): string {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === 'image/png') return 'PNG';
  if (mimeType === 'image/webp') return 'WEBP';
  return 'JPG';
}

export function generateChatTitle(
  firstText: string,
  attachments?: readonly ChatAttachment[],
  lang: ChatLanguage = 'en',
): string {
  const cleaned = firstText.replace(/\s+/g, ' ').trim();
  const isDefaultPrompt =
    cleaned === DEFAULT_ATTACHMENT_PROMPT_EN || cleaned === DEFAULT_ATTACHMENT_PROMPT_HI;

  if (cleaned && !isDefaultPrompt) {
    const maxLen = 44;
    if (cleaned.length <= maxLen) return cleaned;
    const sliced = cleaned.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const base = lastSpace >= 20 ? sliced.slice(0, lastSpace) : sliced;
    return `${base.trim()}…`;
  }

  if (attachments && attachments.length > 0) {
    const firstName = attachments[0].name.trim();
    if (firstName.length <= 44) return firstName;
    return `${firstName.slice(0, 41).trim()}…`;
  }

  return lang === 'hi' ? 'नई बातचीत' : 'New chat';
}

function sanitizeStoredMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.map((msg) => {
    if (msg.role !== 'user' || !msg.attachments || msg.attachments.length === 0) {
      return msg;
    }
    return {
      ...msg,
      attachments: msg.attachments.map((att) => ({
        id: att.id,
        name: att.name,
        mimeType: att.mimeType,
        size: att.size,
        ...(att.previewUrl && att.previewUrl.length <= 160_000
          ? { previewUrl: att.previewUrl }
          : {}),
        ...(att.data && att.data.length <= 1_500_000 ? { data: att.data } : {}),
      })),
    };
  });
}

function stripAttachmentBinaries(sessions: readonly ChatSession[]): ChatSession[] {
  return sessions.map((session) => ({
    ...session,
    messages: session.messages.map((msg) => {
      if (msg.role !== 'user' || !msg.attachments) return msg;
      return {
        ...msg,
        attachments: msg.attachments.map(({ id, name, mimeType, size }) => ({
          id,
          name,
          mimeType,
          size,
        })),
      };
    }),
  }));
}

function isValidStoredSession(item: unknown): item is ChatSession {
  if (!item || typeof item !== 'object') return false;
  const s = item as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    typeof s.title === 'string' &&
    (s.lang === 'en' || s.lang === 'hi') &&
    Array.isArray(s.messages) &&
    typeof s.createdAt === 'number' &&
    typeof s.updatedAt === 'number'
  );
}

export function loadChatSessions(): ChatSession[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidStoredSession)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_STORED_SESSIONS);
  } catch {
    return [];
  }
}

export function saveChatSessions(sessions: readonly ChatSession[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const trimmed = sessions
      .slice(0, MAX_STORED_SESSIONS)
      .map((s) => ({ ...s, messages: sanitizeStoredMessages(s.messages) }));
    try {
      window.localStorage.setItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      const compact = stripAttachmentBinaries(trimmed);
      window.localStorage.setItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(compact));
    }
  } catch {
    // Ignore storage write failures
  }
}

export function buildChatHistoryPayload(messages: readonly ChatMessage[]): ChatHistoryTurn[] {
  const turns: ChatHistoryTurn[] = [];

  for (const msg of messages) {
    if (msg.role === 'user') {
      const attachments: ChatAttachmentPayload[] = (msg.attachments ?? [])
        .filter((att) => typeof att.data === 'string' && att.data.trim().length > 0)
        .map((att) => ({
          name: att.name,
          mimeType: att.mimeType,
          data: att.data as string,
        }));

      const attachmentNote =
        attachments.length === 0 && msg.attachments && msg.attachments.length > 0
          ? `[Previously attached files: ${msg.attachments.map((a) => `${a.name} (${a.mimeType})`).join(', ')}]`
          : '';

      const text = [msg.text.trim(), attachmentNote].filter(Boolean).join('\n');
      if (!text && attachments.length === 0) continue;

      if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
        const prev = turns[turns.length - 1];
        prev.text = [prev.text, text].filter(Boolean).join('\n\n');
        if (attachments.length > 0) {
          prev.attachments = [...(prev.attachments ?? []), ...attachments];
        }
      } else {
        turns.push({
          role: 'user',
          text,
          ...(attachments.length > 0 ? { attachments } : {}),
        });
      }
    } else if (!msg.isError && msg.response.answer.trim().length > 0) {
      if (turns.length === 0) continue;
      if (turns[turns.length - 1].role === 'model') {
        turns[turns.length - 1].text = `${turns[turns.length - 1].text}\n\n${msg.response.answer.trim()}`;
      } else {
        turns.push({
          role: 'model',
          text: msg.response.answer.trim(),
        });
      }
    }
  }

  // Ensure history passed to ai.chats.create ends with a model turn before the next user message
  while (turns.length > 0 && turns[turns.length - 1].role === 'user') {
    turns.pop();
  }

  return turns;
}

export function loadActiveSessionId(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
      return saved && saved.trim().length > 0 ? saved : null;
    }
  } catch {
    // Ignore storage access failures
  }
  return null;
}

export function saveActiveSessionId(sessionId: string | null): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (sessionId) {
        window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
      } else {
        window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage write failures
  }
}

export function upsertChatSession(
  sessions: readonly ChatSession[],
  session: ChatSession,
): ChatSession[] {
  const filtered = sessions.filter((s) => s.id !== session.id);
  return [session, ...filtered]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_SESSIONS);
}

export function deleteChatSession(
  sessions: readonly ChatSession[],
  sessionId: string,
): ChatSession[] {
  return sessions.filter((s) => s.id !== sessionId);
}

export function clearAllStoredChatSessions(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CHAT_SESSIONS_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write failures
  }
}

export function formatChatSessionForDownload(
  session: ChatSession,
): { filename: string; content: string } {
  const isHi = session.lang === 'hi';
  const disclaimer = isHi ? CONSUMERSAATHI_DISCLAIMER_HI : CONSUMERSAATHI_DISCLAIMER;
  const dateFormatter = new Intl.DateTimeFormat(isHi ? 'hi-IN' : 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const exportedAt = dateFormatter.format(new Date(session.updatedAt || session.createdAt || Date.now()));
  const title = session.title.trim() || (isHi ? 'ConsumerSaathi चैट' : 'ConsumerSaathi Chat');

  const lines: string[] = [
    `# ${title}`,
    '',
    isHi ? `निर्यात समय: ${exportedAt}` : `Exported: ${exportedAt}`,
    '',
    '---',
    '',
  ];

  for (const msg of session.messages) {
    if (msg.role === 'user') {
      lines.push(isHi ? '### आप' : '### You');
      if (msg.attachments && msg.attachments.length > 0) {
        const attachmentSummary = msg.attachments
          .map((att) => `${att.name} (${getAttachmentShortType(att.mimeType)})`)
          .join(', ');
        lines.push(
          isHi ? `**संलग्न फ़ाइलें:** ${attachmentSummary}` : `**Attachments:** ${attachmentSummary}`,
        );
      }
      if (msg.text.trim()) {
        lines.push(msg.text.trim());
      }
      lines.push('');
    } else {
      lines.push('### ConsumerSaathi');
      lines.push(msg.response.answer.trim());
      lines.push('');
    }
  }

  lines.push('---', '', `_${disclaimer}_`, '');

  const rawSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const filename = `${rawSlug || 'consumersaathi-chat'}.md`;

  return {
    filename,
    content: lines.join('\n'),
  };
}

export function getPortalLinks(passages: readonly Passage[] = KNOWLEDGE_BASE): PortalLink[] {
  const byId = new Map(passages.map((p) => [p.id, p]));
  const specs: Array<{ id: string; labelEn: string; labelHi: string }> = [
    {
      id: 'nch-redressal-1915',
      labelEn: 'National Consumer Helpline (1915)',
      labelHi: 'राष्ट्रीय उपभोक्ता हेल्पलाइन (1915)',
    },
    {
      id: 'edaakhil-process-overview',
      labelEn: 'e-Daakhil Online Filing Portal',
      labelHi: 'e-Daakhil ऑनलाइन शिकायत पोर्टल',
    },
    {
      id: 'cdrc-jurisdiction-limits-2021',
      labelEn: 'Consumer Commission Jurisdiction Rules',
      labelHi: 'उपभोक्ता आयोग क्षेत्राधिकार नियम',
    },
  ];

  return specs
    .map((spec) => {
      const url = byId.get(spec.id)?.url;
      return url ? { ...spec, url } : null;
    })
    .filter((item): item is PortalLink => item !== null);
}

export function validateUserInput(raw: string): { valid: boolean; trimmed: string } {
  const trimmed = raw.trim();
  return {
    valid: trimmed.length > 0,
    trimmed,
  };
}

export function createUserMessage(
  text: string,
  id: string,
  attachments?: ChatAttachment[],
): UserChatMessage {
  return {
    id,
    role: 'user',
    text,
    ...(attachments && attachments.length > 0 ? { attachments } : {}),
  };
}

function isValidChatCitation(item: unknown): item is ChatCitation {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.document === 'string' &&
    typeof c.section === 'string' &&
    typeof c.authority === 'string' &&
    typeof c.text === 'string' &&
    typeof c.url === 'string' &&
    typeof c.needsVerification === 'boolean'
  );
}

function isValidProcedureStep(item: unknown): item is ProcedureStep {
  if (!item || typeof item !== 'object') return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.step === 'string' &&
    p.step.trim().length > 0 &&
    typeof p.authority === 'string' &&
    p.authority.trim().length > 0
  );
}

export function normalizeChatResponse(payload: unknown): ChatApiResponse {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid response from server.');
  }

  const record = payload as Record<string, unknown>;
  const type = typeof record.type === 'string' && record.type.trim() ? record.type : 'answer';
  const answer = typeof record.answer === 'string' ? record.answer : '';

  if (!answer.trim()) {
    throw new Error('Server returned an empty reply.');
  }

  const citations: ChatCitation[] = Array.isArray(record.citations)
    ? record.citations.filter(isValidChatCitation).map((c) => ({
        document: c.document,
        ...(typeof c.act === 'string' && c.act.trim() ? { act: c.act } : {}),
        section: c.section,
        authority: c.authority,
        ...(typeof c.authorityName === 'string' && c.authorityName.trim()
          ? { authorityName: c.authorityName }
          : {}),
        text: c.text,
        ...(typeof c.verbatimText === 'string' && c.verbatimText.trim()
          ? { verbatimText: c.verbatimText }
          : {}),
        url: c.url,
        ...(typeof c.officialUrl === 'string' && c.officialUrl.trim()
          ? { officialUrl: c.officialUrl }
          : {}),
        needsVerification: c.needsVerification,
        ...(c.isClosestMatch === true ? { isClosestMatch: true } : {}),
      }))
    : [];

  const procedure: ProcedureStep[] = Array.isArray(record.procedure)
    ? record.procedure.filter(isValidProcedureStep)
    : [];

  const lang: ChatLanguage | undefined =
    record.lang === 'hi' || record.lang === 'en' ? record.lang : undefined;

  const defaultDisclaimer =
    lang === 'hi' || containsDevanagari(answer)
      ? CONSUMERSAATHI_DISCLAIMER_HI
      : CONSUMERSAATHI_DISCLAIMER;

  const disclaimer =
    typeof record.disclaimer === 'string' && record.disclaimer.trim().length > 0
      ? record.disclaimer
      : defaultDisclaimer;

  const suggestions = Array.isArray(record.suggestions)
    ? record.suggestions
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
    : [];

  const isClosestMatch = record.isClosestMatch === true;

  return {
    type,
    answer,
    citations,
    procedure,
    disclaimer,
    ...(suggestions.length > 0 ? { suggestions } : {}),
    ...(lang ? { lang } : {}),
    ...(isClosestMatch ? { isClosestMatch: true } : {}),
  };
}

export function createBotMessage(response: ChatApiResponse, id: string): BotChatMessage {
  return {
    id,
    role: 'bot',
    response,
  };
}

export function createErrorBotMessage(
  errorMessage: string,
  id: string,
  lang: ChatLanguage = 'en',
): BotChatMessage {
  return {
    id,
    role: 'bot',
    isError: true,
    response: {
      type: 'error',
      answer: errorMessage,
      citations: [],
      procedure: [],
      disclaimer: lang === 'hi' ? CONSUMERSAATHI_DISCLAIMER_HI : CONSUMERSAATHI_DISCLAIMER,
      lang,
    },
  };
}

export function formatCitationLabel(citation: ChatCitation): string {
  const actName = citation.act?.trim() || citation.document;
  const authorityName = citation.authorityName?.trim() || citation.authority;
  return `${actName} · ${citation.section} · ${authorityName}`;
}
