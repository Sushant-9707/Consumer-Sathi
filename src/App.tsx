import { useEffect, useRef, useState } from 'react';
import { ChatComposer, type PendingAttachment } from './components/ChatComposer';
import { ChatHeader } from './components/ChatHeader';
import { ChatMessageList } from './components/ChatMessageList';
import { ChatSidebar } from './components/ChatSidebar';
import { SettingsModal } from './components/SettingsModal';
import { WelcomePanel } from './components/WelcomePanel';
import {
  buildChatHistoryPayload,
  clearAllStoredChatSessions,
  createBotMessage,
  createErrorBotMessage,
  createUserMessage,
  deleteChatSession,
  formatChatSessionForDownload,
  generateChatTitle,
  getDefaultAttachmentPrompt,
  isAllowedAttachmentMimeType,
  loadActiveSessionId,
  loadChatSessions,
  loadStoredLanguage,
  loadStoredResponseFormat,
  loadStoredResponseLength,
  loadStoredTheme,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_ATTACHMENT_SIZE_BYTES,
  normalizeChatResponse,
  saveActiveSessionId,
  saveChatSessions,
  saveStoredLanguage,
  saveStoredResponseFormat,
  saveStoredResponseLength,
  saveStoredTheme,
  upsertChatSession,
  validateUserInput,
} from './chat/chatLogic';
import {
  CONSUMERSAATHI_DISCLAIMER,
  CONSUMERSAATHI_DISCLAIMER_HI,
  type ChatAttachment,
  type ChatAttachmentPayload,
  type ChatLanguage,
  type ChatMessage,
  type ChatSession,
  type ChatTheme,
  type ResponseFormat,
  type ResponseLength,
} from './chat/types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function createCompactImageThumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return (commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl).replace(/\s+/g, '');
}

function getInitialSidebarOpen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth > 900;
}

function formatClientFacingApiError(
  rawError: unknown,
  status: number | undefined,
  lang: ChatLanguage,
): string {
  const isHi = lang === 'hi';
  const busyMessage = isHi
    ? 'AI सेवा अस्थायी रूप से व्यस्त है। कृपया कुछ सेकंड बाद पुनः प्रयास करें।'
    : 'The AI service is temporarily busy. Please try again in a few seconds.';

  if (status === 503) {
    return busyMessage;
  }

  const rawText = typeof rawError === 'string' ? rawError.trim() : '';
  if (!rawText) {
    return isHi
      ? `सर्वर त्रुटि (${status ?? 500}): कृपया पुनः प्रयास करें।`
      : `Server error (${status ?? 500}): Please try again.`;
  }

  const lower = rawText.toLowerCase();
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('temporarily busy')
  ) {
    return busyMessage;
  }

  // Never show raw JSON error blobs in the chat UI
  if (rawText.startsWith('{') && rawText.includes('"error"')) {
    try {
      const parsed = JSON.parse(rawText) as { error?: { message?: unknown } };
      if (typeof parsed.error?.message === 'string' && parsed.error.message.trim()) {
        return parsed.error.message.trim();
      }
    } catch {
      return busyMessage;
    }
  }

  return rawText;
}

export default function App() {
  const [lang, setLang] = useState<ChatLanguage>(() => loadStoredLanguage());
  const [theme, setTheme] = useState<ChatTheme>(() => loadStoredTheme());
  const [responseLength, setResponseLength] = useState<ResponseLength>(() =>
    loadStoredResponseLength(),
  );
  const [responseFormat, setResponseFormat] = useState<ResponseFormat>(() =>
    loadStoredResponseFormat(),
  );
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadChatSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const savedId = loadActiveSessionId();
    const loaded = loadChatSessions();
    if (savedId && loaded.some((s) => s.id === savedId)) {
      return savedId;
    }
    return null;
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(getInitialSidebarOpen);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [sendingSessionId, setSendingSessionId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestEpochRef = useRef<number>(0);

  const activeSession = activeSessionId
    ? sessions.find((s) => s.id === activeSessionId) ?? null
    : null;
  const messages: ChatMessage[] = activeSession ? activeSession.messages : [];
  const isWelcomeActive = messages.length === 0;
  const isSending = sendingSessionId !== null;

  const finalizeStreamingInSession = (targetId: string | null) => {
    if (!targetId) return;
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== targetId) return session;
        const hasStreaming = session.messages.some(
          (msg) => msg.role === 'bot' && msg.isStreaming,
        );
        if (!hasStreaming) return session;
        return {
          ...session,
          messages: session.messages.map((msg) =>
            msg.role === 'bot' && msg.isStreaming
              ? { ...msg, isStreaming: false }
              : msg,
          ),
          updatedAt: Date.now(),
        };
      }),
    );
  };

  const abortActiveRequest = () => {
    const targetId = sendingSessionId;
    requestEpochRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    finalizeStreamingInSession(targetId);
    setSendingSessionId(null);
  };

  const handleStopGenerating = () => {
    abortActiveRequest();
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.remove('high-contrast');
    document.documentElement.style.fontSize = '';
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isSending) {
      saveChatSessions(sessions);
    }
  }, [sessions, isSending]);

  useEffect(() => {
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId]);

  const handleLanguageChange = (nextLang: ChatLanguage) => {
    setLang(nextLang);
    saveStoredLanguage(nextLang);
    setAttachmentError(null);
  };

  const handleThemeChange = (nextTheme: ChatTheme) => {
    setTheme(nextTheme);
    saveStoredTheme(nextTheme);
  };

  const handleResponseLengthChange = (nextLength: ResponseLength) => {
    setResponseLength(nextLength);
    saveStoredResponseLength(nextLength);
  };

  const handleResponseFormatChange = (nextFormat: ResponseFormat) => {
    setResponseFormat(nextFormat);
    saveStoredResponseFormat(nextFormat);
  };

  const handleNewChat = () => {
    abortActiveRequest();
    setActiveSessionId(null);
    setInput('');
    setPendingAttachments([]);
    setAttachmentError(null);
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setIsSidebarOpen(false);
    }
  };

  const handleSelectSession = (sessionId: string) => {
    if (sessionId !== activeSessionId) {
      abortActiveRequest();
    }
    setActiveSessionId(sessionId);
    setInput('');
    setPendingAttachments([]);
    setAttachmentError(null);
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setIsSidebarOpen(false);
    }
  };

  const handleDownloadSession = (sessionId: string) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target) return;
    const { filename, content } = formatChatSessionForDownload(target);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDeleteSession = (sessionId: string) => {
    if (sendingSessionId === sessionId) {
      abortActiveRequest();
    }
    setSessions((prev) => deleteChatSession(prev, sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setInput('');
      setPendingAttachments([]);
      setAttachmentError(null);
    }
  };

  const handleClearAllHistory = () => {
    abortActiveRequest();
    clearAllStoredChatSessions();
    setSessions([]);
    setActiveSessionId(null);
    setInput('');
    setPendingAttachments([]);
    setAttachmentError(null);
  };

  const handleAddFiles = async (fileList: FileList) => {
    setAttachmentError(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const currentCount = pendingAttachments.length;
    if (currentCount >= MAX_ATTACHMENTS_PER_MESSAGE) {
      setAttachmentError(
        lang === 'hi'
          ? `एक संदेश में अधिकतम ${MAX_ATTACHMENTS_PER_MESSAGE} फ़ाइलें संलग्न की जा सकती हैं।`
          : `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`,
      );
      return;
    }

    const availableSlots = MAX_ATTACHMENTS_PER_MESSAGE - currentCount;
    const filesToProcess = incoming.slice(0, availableSlots);
    const nextItems: PendingAttachment[] = [];
    let errorMsg: string | null = null;

    if (incoming.length > availableSlots) {
      errorMsg =
        lang === 'hi'
          ? `एक संदेश में अधिकतम ${MAX_ATTACHMENTS_PER_MESSAGE} फ़ाइलें ही संलग्न की जा सकती हैं।`
          : `Only up to ${MAX_ATTACHMENTS_PER_MESSAGE} files can be attached per message.`;
    }

    for (const file of filesToProcess) {
      if (!isAllowedAttachmentMimeType(file.type)) {
        errorMsg =
          lang === 'hi'
            ? 'केवल PDF, PNG, JPG या WEBP फ़ाइलें समर्थित हैं।'
            : 'Only PDF, PNG, JPG, or WEBP files are supported.';
        continue;
      }
      if (file.size <= 0 || file.size > MAX_ATTACHMENT_SIZE_BYTES) {
        errorMsg =
          lang === 'hi'
            ? `"${file.name}" का आकार 8 MB से कम होना चाहिए।`
            : `"${file.name}" must be 8 MB or smaller.`;
        continue;
      }

      let previewUrl: string | undefined;
      if (file.type !== 'application/pdf') {
        try {
          const rawUrl = await readFileAsDataUrl(file);
          previewUrl = await createCompactImageThumbnail(rawUrl);
        } catch {
          previewUrl = undefined;
        }
      }

      nextItems.push({
        id: makeId('att'),
        name: file.name,
        mimeType: file.type,
        size: file.size,
        previewUrl,
        file,
      });
    }

    if (nextItems.length > 0) {
      setPendingAttachments((prev) => [...prev, ...nextItems]);
    }
    if (errorMsg) {
      setAttachmentError(errorMsg);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
    setAttachmentError(null);
  };

  const sendMessage = async (
    rawText: string,
    overrideAttachments?: readonly PendingAttachment[],
  ) => {
    if (isSending) return;

    const attachmentsToSend = overrideAttachments ?? pendingAttachments;
    const { valid: hasText, trimmed } = validateUserInput(rawText);
    if (!hasText && attachmentsToSend.length === 0) {
      return;
    }

    const activeLang = lang;
    const effectiveText = hasText ? trimmed : getDefaultAttachmentPrompt(activeLang);

    // Strictly scope history exclusively to the currently active session (empty [] for a fresh New chat)
    const isolatedSession = activeSessionId
      ? sessions.find((s) => s.id === activeSessionId) ?? null
      : null;
    const historyPayload = buildChatHistoryPayload(
      isolatedSession ? isolatedSession.messages : [],
    );

    // Read attachment base64 payloads upfront so they can be sent AND persisted in this session only
    const attachmentPayloads: ChatAttachmentPayload[] = [];
    const userAttachments: ChatAttachment[] = [];

    try {
      for (const att of attachmentsToSend) {
        const dataUrl = await readFileAsDataUrl(att.file);
        const base64Data = stripDataUrlPrefix(dataUrl);
        attachmentPayloads.push({
          name: att.name,
          mimeType: att.mimeType,
          data: base64Data,
        });
        userAttachments.push({
          id: att.id,
          name: att.name,
          mimeType: att.mimeType,
          size: att.size,
          ...(att.previewUrl ? { previewUrl: att.previewUrl } : {}),
          data: base64Data,
        });
      }
    } catch (readErr) {
      console.error('[ConsumerSaathi] Failed to read attached file:', readErr);
      setAttachmentError(
        activeLang === 'hi'
          ? 'संलग्न फ़ाइल पढ़ी नहीं जा सकी। कृपया पुनः प्रयास करें।'
          : 'Could not read the attached file. Please try again.',
      );
      return;
    }

    const userMessage = createUserMessage(
      effectiveText,
      makeId('user'),
      userAttachments.length > 0 ? userAttachments : undefined,
    );

    const now = Date.now();
    const targetSessionId = isolatedSession?.id ?? makeId('chat');
    const initialSession: ChatSession = isolatedSession
      ? {
          ...isolatedSession,
          lang: activeLang,
          messages: [...isolatedSession.messages, userMessage],
          updatedAt: now,
        }
      : {
          id: targetSessionId,
          title: generateChatTitle(effectiveText, userAttachments, activeLang),
          lang: activeLang,
          messages: [userMessage],
          createdAt: now,
          updatedAt: now,
        };

    requestEpochRef.current += 1;
    const requestEpoch = requestEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setSessions((prev) => upsertChatSession(prev, initialSession));
    setActiveSessionId(targetSessionId);
    setInput('');
    setPendingAttachments([]);
    setAttachmentError(null);
    setSendingSessionId(targetSessionId);

    const botMessageId = makeId('bot');
    const defaultDisclaimer =
      activeLang === 'hi' ? CONSUMERSAATHI_DISCLAIMER_HI : CONSUMERSAATHI_DISCLAIMER;

    const isStaleRequest = () =>
      requestEpochRef.current !== requestEpoch || controller.signal.aborted;

    const upsertBotMessageInSession = (botMsg: ChatMessage) => {
      if (isStaleRequest()) return;
      setSessions((prev) => {
        const existing = prev.find((s) => s.id === targetSessionId);
        if (!existing) return prev;
        const idx = existing.messages.findIndex((m) => m.id === botMsg.id);
        const nextMessages =
          idx >= 0
            ? existing.messages.map((m, i) => (i === idx ? botMsg : m))
            : [...existing.messages, botMsg];
        return upsertChatSession(prev, {
          ...existing,
          messages: nextMessages,
          updatedAt: Date.now(),
        });
      });
    };

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          message: effectiveText,
          lang: activeLang,
          responseLength,
          responseFormat,
          history: historyPayload,
          ...(attachmentPayloads.length > 0 ? { attachments: attachmentPayloads } : {}),
          stream: true,
        }),
      });

      if (isStaleRequest()) return;

      const contentType = response.headers.get('content-type') ?? '';

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        if (isStaleRequest()) return;
        const rawErr =
          payload &&
          typeof payload === 'object' &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : '';
        const errMessage = formatClientFacingApiError(rawErr, response.status, activeLang);
        console.error('[ConsumerSaathi] /api/chat failed:', response.status, errMessage);
        upsertBotMessageInSession(createErrorBotMessage(errMessage, botMessageId, activeLang));
        return;
      }

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulatedText = '';
        let finalized = false;

        const processEventLine = (rawBlock: string) => {
          const dataLines = rawBlock
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart());
          if (dataLines.length === 0) return;

          const jsonText = dataLines.join('\n');
          let eventData: Record<string, unknown>;
          try {
            eventData = JSON.parse(jsonText) as Record<string, unknown>;
          } catch {
            return;
          }

          if (eventData.type === 'chunk' && typeof eventData.delta === 'string') {
            accumulatedText += eventData.delta;
            upsertBotMessageInSession({
              id: botMessageId,
              role: 'bot',
              isStreaming: true,
              response: {
                type: 'answer',
                answer: accumulatedText,
                citations: [],
                procedure: [],
                disclaimer: defaultDisclaimer,
                lang: activeLang,
              },
            });
          } else if (eventData.type === 'done' && eventData.response) {
            const normalized = normalizeChatResponse(eventData.response);
            finalized = true;
            upsertBotMessageInSession(createBotMessage(normalized, botMessageId));
          } else if (eventData.type === 'error') {
            const rawStreamErr =
              typeof eventData.error === 'string' && eventData.error.trim()
                ? eventData.error
                : activeLang === 'hi'
                  ? 'उत्तर बनाते समय त्रुटि हुई।'
                  : 'An error occurred while generating a response.';
            const errMessage = formatClientFacingApiError(rawStreamErr, undefined, activeLang);
            console.error('[ConsumerSaathi] Stream error from /api/chat:', errMessage);
            finalized = true;
            upsertBotMessageInSession(createErrorBotMessage(errMessage, botMessageId, activeLang));
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done || isStaleRequest()) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (block.trim()) {
              processEventLine(block);
            }
          }
        }

        if (isStaleRequest()) return;

        if (buffer.trim()) {
          processEventLine(buffer);
        }

        if (!finalized) {
          if (accumulatedText.trim()) {
            upsertBotMessageInSession(
              createBotMessage(
                {
                  type: 'answer',
                  answer: accumulatedText.trim(),
                  citations: [],
                  procedure: [],
                  disclaimer: defaultDisclaimer,
                  lang: activeLang,
                },
                botMessageId,
              ),
            );
          } else {
            const emptyErr =
              activeLang === 'hi'
                ? 'सर्वर से कोई उत्तर प्राप्त नहीं हुआ। कृपया पुनः प्रयास करें।'
                : 'No response was received from the server. Please try again.';
            console.error('[ConsumerSaathi] Empty SSE stream received.');
            upsertBotMessageInSession(createErrorBotMessage(emptyErr, botMessageId, activeLang));
          }
        }
        return;
      }

      // Non-streaming JSON response fallback
      const payload: unknown = await response.json().catch(() => null);
      if (isStaleRequest()) return;
      const normalized = normalizeChatResponse(payload);
      upsertBotMessageInSession(createBotMessage(normalized, botMessageId));
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === 'AbortError') ||
        isStaleRequest()
      ) {
        return;
      }
      console.error('[ConsumerSaathi] Network or parsing error on /api/chat:', err);
      const errMessage =
        err instanceof Error && err.message
          ? activeLang === 'hi'
            ? `कनेक्शन त्रुटि: ${err.message}`
            : `Connection error: ${err.message}`
          : activeLang === 'hi'
            ? 'सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।'
            : 'Could not reach the server. Please try again.';
      upsertBotMessageInSession(createErrorBotMessage(errMessage, botMessageId, activeLang));
    } finally {
      if (requestEpochRef.current === requestEpoch) {
        abortControllerRef.current = null;
        setSendingSessionId(null);
      }
    }
  };

  return (
    <div className="chat-shell">
      <ChatHeader
        lang={lang}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onChangeLanguage={handleLanguageChange}
      />

      <div className="app-workspace">
        <ChatSidebar
          lang={lang}
          isOpen={isSidebarOpen}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          onDownloadSession={handleDownloadSession}
          onDeleteSession={handleDeleteSession}
          onOpenSettings={() => {
            if (typeof window !== 'undefined' && window.innerWidth <= 900) {
              setIsSidebarOpen(false);
            }
            setIsSettingsOpen(true);
          }}
          onCloseMobile={() => setIsSidebarOpen(false)}
        />

        <div className="chat-main-pane">
          {isWelcomeActive ? (
            <WelcomePanel
              lang={lang}
              isSending={isSending}
              onSelectStarter={(prompt) => {
                void sendMessage(prompt, []);
              }}
            />
          ) : (
            <ChatMessageList
              lang={lang}
              messages={messages}
              isSending={isSending}
              onSelectSuggestion={(suggestion) => {
                void sendMessage(suggestion, []);
              }}
            />
          )}
          <ChatComposer
            lang={lang}
            sessionKey={activeSessionId ?? 'new'}
            value={input}
            isSending={isSending}
            isWelcomeActive={isWelcomeActive}
            attachments={pendingAttachments}
            attachmentError={attachmentError}
            onChange={setInput}
            onAddFiles={(files) => {
              void handleAddFiles(files);
            }}
            onRemoveAttachment={handleRemoveAttachment}
            onSubmit={() => {
              void sendMessage(input);
            }}
            onStop={handleStopGenerating}
          />
        </div>
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        lang={lang}
        theme={theme}
        responseLength={responseLength}
        responseFormat={responseFormat}
        sessionCount={sessions.length}
        onChangeTheme={handleThemeChange}
        onChangeResponseLength={handleResponseLengthChange}
        onChangeResponseFormat={handleResponseFormatChange}
        onClearAllHistory={handleClearAllHistory}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
