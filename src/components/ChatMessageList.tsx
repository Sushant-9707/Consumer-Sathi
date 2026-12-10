import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  containsDevanagari,
  formatCitationLabel,
  formatFileSize,
  getAttachmentShortType,
} from '../chat/chatLogic';
import type { ChatLanguage, ChatMessage } from '../chat/types';
import { BalanceScaleIcon, ChevronIcon, FilePdfIcon } from './Icons';

interface ChatMessageListProps {
  lang: ChatLanguage;
  messages: ChatMessage[];
  isSending: boolean;
  onSelectSuggestion: (text: string) => void;
}

interface ReplyTagMeta {
  label: string;
  variant: 'teal' | 'amber' | 'grey';
}

function getReplyTag(
  type: string,
  isHindi: boolean,
  isClosestMatch?: boolean,
): ReplyTagMeta | null {
  if (type === 'refusal') {
    return {
      label: isHindi ? 'इस भाग में सहायता नहीं कर सकता' : "Can't help with that part",
      variant: 'amber',
    };
  }
  if (type === 'out_of_scope') {
    return {
      label: isHindi ? 'उपलब्ध दस्तावेज़ों से बाहर' : 'Outside my documents',
      variant: 'amber',
    };
  }
  if (type === 'not_found') {
    return {
      label: isHindi ? 'मार्गदर्शन' : 'Guidance',
      variant: 'grey',
    };
  }
  if (type === 'error') {
    return {
      label: isHindi ? 'त्रुटि' : 'Notice',
      variant: 'amber',
    };
  }
  if (type === 'chitchat') {
    return null;
  }
  if (isClosestMatch) {
    return {
      label: isHindi ? 'निकटतम मिलान' : 'Closest match',
      variant: 'amber',
    };
  }
  return {
    label: isHindi ? 'उत्तर' : 'Answer',
    variant: 'teal',
  };
}

function BotAvatar() {
  return (
    <div className="bot-avatar" aria-hidden="true">
      <BalanceScaleIcon size={16} />
    </div>
  );
}

export function ChatMessageList({
  lang,
  messages,
  isSending,
  onSelectSuggestion,
}: ChatMessageListProps) {
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const lastMessage = messages[messages.length - 1];
  const lastStreamingText =
    lastMessage && lastMessage.role === 'bot' && lastMessage.isStreaming
      ? lastMessage.response.answer
      : '';
  const showWaitingTypingDots =
    isSending && !(lastMessage?.role === 'bot' && lastMessage.isStreaming && lastStreamingText.length > 0);

  useEffect(() => {
    if (messages.length === 0 && !isSending) {
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    bottomAnchorRef.current?.scrollIntoView({
      behavior: prefersReducedMotion || lastStreamingText.length > 0 ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, isSending, lastStreamingText]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (messageId: string, text: string) => {
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.left = '-9999px';
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedId(messageId);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  return (
    <main
      className="chat-thread"
      aria-label={lang === 'hi' ? 'चैट संदेश' : 'Chat messages'}
      aria-live="polite"
    >
      <div className="chat-thread-inner">
        {messages.map((message) => {
          if (message.role === 'user') {
            return (
              <div key={message.id} className="message-row message-row-user">
                <div className="user-bubble">
                  {message.attachments && message.attachments.length > 0 && (
                    <div className="user-attachments">
                      {message.attachments.map((att) =>
                        att.mimeType !== 'application/pdf' && att.previewUrl ? (
                          <div key={att.id} className="user-attachment-image-card">
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="user-attachment-thumb"
                            />
                            <span className="user-attachment-caption">{att.name}</span>
                          </div>
                        ) : (
                          <div key={att.id} className="user-attachment-file-card">
                            <span className="user-attachment-file-icon" aria-hidden="true">
                              <FilePdfIcon size={16} />
                            </span>
                            <span className="user-attachment-file-meta">
                              <span className="user-attachment-name">{att.name}</span>
                              <span className="user-attachment-size">
                                {getAttachmentShortType(att.mimeType)} · {formatFileSize(att.size)}
                              </span>
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  )}
                  {message.text && <div className="user-bubble-text">{message.text}</div>}
                </div>
              </div>
            );
          }

          const { response, isError, isStreaming } = message;
          const isHindiReply =
            response.lang === 'hi' ||
            (!response.lang && (lang === 'hi' || containsDevanagari(response.answer)));
          const isChitchat = !isError && response.type === 'chitchat';
          const hideAccordions =
            isError ||
            isChitchat ||
            response.type === 'out_of_scope' ||
            response.type === 'not_found';
          const tag = isChitchat
            ? null
            : getReplyTag(isError ? 'error' : response.type, isHindiReply, response.isClosestMatch);
          const suggestions = !isError ? response.suggestions ?? [] : [];
          const isCopied = copiedId === message.id;

          return (
            <div key={message.id} className="message-row message-row-bot">
              <BotAvatar />
              <div className="bot-message-col">
                <article
                  className={`bot-bubble${isError ? ' bot-bubble-error' : ''}`}
                  aria-label={isHindiReply ? 'ConsumerSaathi उत्तर' : 'ConsumerSaathi reply'}
                >
                  <div className="bot-tag-row">
                    <div className="bot-tag-slot">
                      {tag && (
                        <span className={`bot-tag bot-tag-${tag.variant}`}>{tag.label}</span>
                      )}
                    </div>
                    {!isStreaming && (
                      <button
                        type="button"
                        className="bot-copy-btn"
                        onClick={() => {
                          void handleCopy(message.id, response.answer);
                        }}
                        aria-label={
                          isHindiReply
                            ? isCopied
                              ? 'उत्तर कॉपी हो गया'
                              : 'उत्तर कॉपी करें'
                            : isCopied
                              ? 'Copied answer'
                              : 'Copy answer'
                        }
                      >
                        {isHindiReply
                          ? isCopied
                            ? 'कॉपी हो गया'
                            : 'कॉपी करें'
                          : isCopied
                            ? 'Copied'
                            : 'Copy'}
                      </button>
                    )}
                  </div>

                  <div className="bot-answer markdown-body">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: ({ href, children, ...props }) => {
                          const safeHref =
                            href && /^(https?:\/\/|mailto:|tel:)/i.test(href)
                              ? href
                              : undefined;
                          if (!safeHref) {
                            return <span>{children}</span>;
                          }
                          return (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              {...props}
                            >
                              {children}
                            </a>
                          );
                        },
                        table: ({ children, ...props }) => (
                          <div className="markdown-table-wrap">
                            <table {...props}>{children}</table>
                          </div>
                        ),
                      }}
                    >
                      {response.answer}
                    </ReactMarkdown>
                    {isStreaming && <span className="streaming-caret" aria-hidden="true" />}
                  </div>

                  {!hideAccordions && response.citations.length > 0 && (
                    <details className="bot-collapsible">
                      <summary className="bot-collapsible-summary">
                        <span>{isHindiReply ? 'स्रोत' : 'Sources'}</span>
                        <ChevronIcon />
                      </summary>
                      <div className="bot-collapsible-body">
                        <ul className="citation-list">
                          {response.citations.map((citation, index) => {
                            const officialHref = citation.officialUrl || citation.url;
                            const verbatimClause = citation.verbatimText || citation.text;
                            return (
                              <li
                                key={`${citation.document}-${citation.section}-${index}`}
                                className="citation-item"
                              >
                                <div className="citation-meta">
                                  <span>{formatCitationLabel(citation)}</span>
                                  {officialHref && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <a
                                        href={officialHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="citation-link"
                                      >
                                        {isHindiReply ? 'आधिकारिक स्रोत' : 'Official source'}
                                      </a>
                                    </>
                                  )}
                                </div>
                                <p className="citation-text">{verbatimClause}</p>
                                {(citation.isClosestMatch || response.isClosestMatch) && (
                                  <p className="citation-verify-note">
                                    {isHindiReply
                                      ? 'निकटतम मिलान — यह आपके प्रश्न का पूरा उत्तर नहीं भी दे सकता है।'
                                      : 'Closest match — may not fully answer your question.'}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </details>
                  )}

                  {!hideAccordions && response.procedure.length > 0 && (
                    <details className="bot-collapsible">
                      <summary className="bot-collapsible-summary">
                        <span>
                          {isHindiReply ? 'प्रक्रिया और प्राधिकारी' : 'Procedure and authority'}
                        </span>
                        <ChevronIcon />
                      </summary>
                      <div className="bot-collapsible-body">
                        <ol className="procedure-list">
                          {response.procedure.map((item, index) => (
                            <li key={index} className="procedure-item">
                              <p className="procedure-step">{item.step}</p>
                              <p className="procedure-authority">
                                {isHindiReply ? 'प्राधिकारी' : 'Authority'}: {item.authority}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </details>
                  )}

                  <p className="bot-disclaimer" data-testid="reply-disclaimer">
                    {response.disclaimer}
                  </p>
                </article>

                {suggestions.length > 0 && (
                  <div
                    className="bot-suggestions"
                    role="group"
                    aria-label={isHindiReply ? 'सुझाए गए विषय' : 'Suggested topics'}
                  >
                    {suggestions.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        className="suggestion-chip"
                        disabled={isSending}
                        onClick={() => onSelectSuggestion(topic)}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {showWaitingTypingDots && (
          <div className="message-row message-row-bot">
            <BotAvatar />
            <div className="bot-bubble bot-typing-bubble">
              <div
                className="typing-dots"
                role="status"
                aria-label={lang === 'hi' ? 'ConsumerSaathi लिख रहा है' : 'ConsumerSaathi is typing'}
              >
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomAnchorRef} className="chat-scroll-anchor" />
      </div>
    </main>
  );
}
