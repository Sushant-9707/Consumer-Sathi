import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { formatFileSize, getAttachmentShortType } from '../chat/chatLogic';
import type { ChatAttachment, ChatLanguage } from '../chat/types';
import {
  getNextPlaceholderIndex,
  PLACEHOLDER_CYCLE_MS,
  WELCOME_PLACEHOLDER_HI,
  WELCOME_PLACEHOLDERS,
} from '../chat/welcomeMotion';
import {
  CloseIcon,
  FilePdfIcon,
  MicIcon,
  PaperclipIcon,
  SendArrowIcon,
  StopSquareIcon,
} from './Icons';

export interface PendingAttachment extends ChatAttachment {
  file: File;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface ChatComposerProps {
  lang: ChatLanguage;
  sessionKey: string;
  value: string;
  isSending: boolean;
  isWelcomeActive: boolean;
  attachments: readonly PendingAttachment[];
  attachmentError: string | null;
  onChange: (nextValue: string) => void;
  onAddFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmit: () => void;
  onStop: () => void;
}

export function ChatComposer({
  lang,
  sessionKey,
  value,
  isSending,
  isWelcomeActive,
  attachments,
  attachmentError,
  onChange,
  onAddFiles,
  onRemoveAttachment,
  onSubmit,
  onStop,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const micRequestEpochRef = useRef<number>(0);
  const baseValueRef = useRef<string>('');
  const latestValueRef = useRef<string>(value);
  const [placeholderIndex, setPlaceholderIndex] = useState<number>(0);
  const [hasFocusedInput, setHasFocusedInput] = useState<boolean>(false);
  const [isSpeechSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [isRequestingPermission, setIsRequestingPermission] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const canSubmit = (value.trim().length > 0 || attachments.length > 0) && !isSending;

  latestValueRef.current = value;

  const stopListening = (abort = false) => {
    micRequestEpochRef.current += 1;
    setIsRequestingPermission(false);
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 140);
    el.style.height = `${nextHeight}px`;
  }, [value]);

  // Cycle placeholder every 4s only on welcome panel and before user focuses the input
  useEffect(() => {
    if (!isWelcomeActive || hasFocusedInput) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setPlaceholderIndex((prev) => getNextPlaceholderIndex(prev, WELCOME_PLACEHOLDERS.length));
    }, PLACEHOLDER_CYCLE_MS);

    return () => window.clearInterval(timer);
  }, [isWelcomeActive, hasFocusedInput]);

  // Stop active voice recognition if language or active session switches, or on unmount
  useEffect(() => {
    stopListening(true);
    setSpeechError(null);
    return () => {
      stopListening(true);
    };
  }, [lang, sessionKey]);

  const handleToggleVoiceInput = async () => {
    if (isSending) return;
    setSpeechError(null);

    if (isListening || isRequestingPermission) {
      stopListening(false);
      return;
    }

    const SpeechRecCtor = getSpeechRecognitionConstructor();
    if (!SpeechRecCtor) {
      return;
    }

    micRequestEpochRef.current += 1;
    const requestEpoch = micRequestEpochRef.current;

    // Actively trigger the browser's native microphone permission dialog first
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      setIsRequestingPermission(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
      } catch (permErr) {
        if (micRequestEpochRef.current !== requestEpoch) {
          return;
        }
        setIsRequestingPermission(false);
        const errName = permErr instanceof DOMException ? permErr.name : '';
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setSpeechError(
            lang === 'hi'
              ? 'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला।'
              : 'No microphone was detected on this device.',
          );
        } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
          setSpeechError(
            lang === 'hi'
              ? 'माइक्रोफ़ोन अनुमति अस्वीकृत है। कृपया ब्राउज़र प्रॉम्प्ट में माइक्रोफ़ोन की अनुमति दें।'
              : 'Microphone permission was denied. Please allow microphone access when prompted by your browser.',
          );
        } else {
          setSpeechError(
            lang === 'hi'
              ? 'माइक्रोफ़ोन एक्सेस प्राप्त नहीं हो सका। कृपया पुनः प्रयास करें।'
              : 'Could not access the microphone. Please check your browser permissions and try again.',
          );
        }
        return;
      }

      if (micRequestEpochRef.current !== requestEpoch) {
        return;
      }
      setIsRequestingPermission(false);
    }

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;

      baseValueRef.current = latestValueRef.current.trimEnd();
      let finalizedSegment = '';

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      recognition.onresult = (event) => {
        let interimSegment = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result?.[0]?.transcript ?? '';
          if (!transcript) continue;
          if (result?.isFinal) {
            finalizedSegment = `${finalizedSegment} ${transcript}`.trim();
          } else {
            interimSegment = `${interimSegment} ${transcript}`.trim();
          }
        }

        const dictated = [finalizedSegment, interimSegment].filter(Boolean).join(' ').trim();
        const combined = [baseValueRef.current, dictated].filter(Boolean).join(' ').slice(0, 1000);
        onChange(combined);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechError(
            lang === 'hi'
              ? 'माइक्रोफ़ोन अनुमति अस्वीकृत है। कृपया ब्राउज़र में माइक्रोफ़ोन की अनुमति दें।'
              : 'Microphone permission denied. Please allow microphone access in your browser.',
          );
        } else if (event.error === 'no-speech') {
          setSpeechError(
            lang === 'hi'
              ? 'कोई आवाज़ नहीं सुनाई दी। कृपया दोबारा बोलें।'
              : 'No speech detected. Please try again.',
          );
        } else if (event.error !== 'aborted') {
          setSpeechError(
            lang === 'hi'
              ? 'वॉइस इनपुट में समस्या आई। कृपया पुनः प्रयास करें।'
              : 'Voice input encountered an error. Please try again.',
          );
        }
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      textareaRef.current?.focus();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setSpeechError(
        lang === 'hi'
          ? 'इस ब्राउज़र में वॉइस इनपुट शुरू नहीं हो सका।'
          : 'Could not start voice input in this browser.',
      );
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isListening) {
      stopListening(true);
    }
    if (canSubmit) {
      onSubmit();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      if (isListening) {
        event.preventDefault();
        stopListening(true);
        return;
      }
      if (value.length > 0) {
        event.preventDefault();
        onChange('');
      } else {
        textareaRef.current?.blur();
      }
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (isListening) {
        stopListening(true);
      }
      if (canSubmit) {
        onSubmit();
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onAddFiles(event.target.files);
    }
    event.target.value = '';
  };

  const isHi = lang === 'hi';
  const activePlaceholder = isHi
    ? WELCOME_PLACEHOLDER_HI
    : isWelcomeActive
      ? WELCOME_PLACEHOLDERS[placeholderIndex]
      : WELCOME_PLACEHOLDERS[0];
  const activeError = attachmentError ?? speechError;

  return (
    <footer className="chat-composer-bar">
      <div className="chat-composer-stack">
        {activeError && (
          <p className="composer-attachment-error" role="alert">
            {activeError}
          </p>
        )}

        {isListening && (
          <div className="composer-listening-status" role="status" aria-live="polite">
            <span className="composer-listening-dot" aria-hidden="true" />
            <span>
              {isHi
                ? 'सुन रहा है (हिन्दी)... बोलें'
                : 'Listening (English - India)... speak now'}
            </span>
          </div>
        )}

        {attachments.length > 0 && (
          <div
            className="composer-attachments"
            role="list"
            aria-label={isHi ? 'संलग्न फ़ाइलें' : 'Attached files'}
          >
            {attachments.map((att) => (
              <div key={att.id} className="composer-attachment-chip" role="listitem">
                {att.mimeType === 'application/pdf' || !att.previewUrl ? (
                  <span className="composer-attachment-badge" aria-hidden="true">
                    <FilePdfIcon size={16} />
                  </span>
                ) : (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="composer-attachment-thumb"
                  />
                )}
                <div className="composer-attachment-info">
                  <span className="composer-attachment-name" title={att.name}>
                    {att.name}
                  </span>
                  <span className="composer-attachment-meta">
                    {getAttachmentShortType(att.mimeType)} · {formatFileSize(att.size)}
                  </span>
                </div>
                <button
                  type="button"
                  className="composer-attachment-remove"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={
                    isHi ? `${att.name} हटाएँ` : `Remove ${att.name}`
                  }
                  title={isHi ? 'फ़ाइल हटाएँ' : 'Remove file'}
                  disabled={isSending}
                >
                  <CloseIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form className="chat-composer-form" onSubmit={handleFormSubmit} noValidate>
          <input
            ref={fileInputRef}
            type="file"
            className="sr-only"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            multiple
            onChange={handleFileChange}
            disabled={isSending}
            aria-label={
              isHi
                ? 'PDF या छवि फ़ाइल चुनें'
                : 'Choose PDF or image files'
            }
          />
          <button
            type="button"
            className="chat-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSending}
            aria-label={
              isHi
                ? 'PDF या फ़ोटो संलग्न करें (PNG, JPG, WEBP)'
                : 'Attach PDF or image (PNG, JPG, WEBP)'
            }
            title={
              isHi
                ? 'PDF या फ़ोटो संलग्न करें (PNG, JPG, WEBP)'
                : 'Attach PDF or image (PNG, JPG, WEBP)'
            }
          >
            <PaperclipIcon />
          </button>

          <label htmlFor="chat-input" className="sr-only">
            {isHi
              ? WELCOME_PLACEHOLDER_HI
              : 'Ask ConsumerSaathi a general consumer law question'}
          </label>
          <textarea
            ref={textareaRef}
            id="chat-input"
            className="chat-input"
            rows={1}
            maxLength={1000}
            value={value}
            onFocus={() => setHasFocusedInput(true)}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={activePlaceholder}
            disabled={isSending}
          />
          {isSpeechSupported && (
            <button
              type="button"
              className={`chat-mic-btn${isListening ? ' chat-mic-btn-listening' : ''}`}
              onClick={() => {
                void handleToggleVoiceInput();
              }}
              disabled={isSending}
              aria-pressed={isListening}
              aria-label={
                isHi
                  ? isListening
                    ? 'वॉइस रिकॉर्डिंग रोकें'
                    : 'बोलकर प्रश्न लिखें (हिन्दी)'
                  : isListening
                    ? 'Stop voice input'
                    : 'Dictate question by voice (English - India)'
              }
              title={
                isHi
                  ? isListening
                    ? 'सुनना बंद करें'
                    : 'बोलकर लिखें (हिन्दी)'
                  : isListening
                    ? 'Stop dictation'
                    : 'Voice input (en-IN)'
              }
            >
              <MicIcon />
            </button>
          )}
          {isSending ? (
            <button
              type="button"
              className="chat-stop-btn"
              onClick={onStop}
              aria-label={isHi ? 'उत्तर रोकें' : 'Stop generating'}
              title={isHi ? 'उत्तर रोकें' : 'Stop generating'}
            >
              <StopSquareIcon />
            </button>
          ) : (
            <button
              type="submit"
              className="chat-send-btn"
              disabled={!canSubmit}
              aria-label={isHi ? 'संदेश भेजें' : 'Send message'}
            >
              <SendArrowIcon />
            </button>
          )}
        </form>
      </div>
    </footer>
  );
}
