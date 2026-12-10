import { useEffect, useRef, useState } from 'react';
import type { ChatLanguage, ChatSession } from '../chat/types';
import {
  ChatBubbleIcon,
  DownloadIcon,
  MoreVerticalIcon,
  PlusIcon,
  SettingsGearIcon,
  TrashIcon,
} from './Icons';

interface ChatSidebarProps {
  lang: ChatLanguage;
  isOpen: boolean;
  sessions: readonly ChatSession[];
  activeSessionId: string | null;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onDownloadSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenSettings: () => void;
  onCloseMobile: () => void;
}

export function ChatSidebar({
  lang,
  isOpen,
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onDownloadSession,
  onDeleteSession,
  onOpenSettings,
  onCloseMobile,
}: ChatSidebarProps) {
  const [openMenuSessionId, setOpenMenuSessionId] = useState<string | null>(null);
  const openMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const isHi = lang === 'hi';

  useEffect(() => {
    if (!isOpen) {
      setOpenMenuSessionId(null);
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (openMenuSessionId) {
          setOpenMenuSessionId(null);
          return;
        }
        if (window.innerWidth <= 900) {
          onCloseMobile();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, openMenuSessionId, onCloseMobile]);

  useEffect(() => {
    if (!openMenuSessionId) return undefined;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        openMenuContainerRef.current &&
        !openMenuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuSessionId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [openMenuSessionId]);

  return (
    <>
      <div
        className={`chat-sidebar-backdrop${isOpen ? ' chat-sidebar-backdrop-open' : ''}`}
        onClick={isOpen ? onCloseMobile : undefined}
        aria-hidden="true"
      />
      <aside
        id="chat-history-sidebar"
        className={`chat-sidebar${isOpen ? ' chat-sidebar-open' : ' chat-sidebar-collapsed'}`}
        aria-label={isHi ? 'चैट इतिहास' : 'Chat history'}
        aria-hidden={!isOpen}
      >
        <div className="chat-sidebar-inner">
          <div className="chat-sidebar-top">
            <button
              type="button"
              className="chat-sidebar-new-btn"
              onClick={onNewChat}
              tabIndex={isOpen ? 0 : -1}
            >
              <PlusIcon />
              <span>{isHi ? 'नई चैट' : 'New chat'}</span>
            </button>
          </div>

          <div className="chat-sidebar-section">
            <h2 className="chat-sidebar-heading">
              {isHi ? 'पिछली चैट' : 'Previous chats'}
            </h2>

            {sessions.length === 0 ? (
              <p className="chat-sidebar-empty">
                {isHi
                  ? 'आपकी पिछली चैट यहाँ दिखाई देंगी।'
                  : 'Your previous chats will appear here.'}
              </p>
            ) : (
              <ul className="chat-sidebar-list">
                {sessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  const isMenuOpen = openMenuSessionId === session.id;
                  return (
                    <li
                      key={session.id}
                      className={`chat-sidebar-item${isActive ? ' chat-sidebar-item-active' : ''}${isMenuOpen ? ' chat-sidebar-item-menu-open' : ''}`}
                    >
                      <button
                        type="button"
                        className="chat-sidebar-item-btn"
                        onClick={() => {
                          setOpenMenuSessionId(null);
                          onSelectSession(session.id);
                        }}
                        title={session.title}
                        aria-current={isActive ? 'page' : undefined}
                        tabIndex={isOpen ? 0 : -1}
                      >
                        <span className="chat-sidebar-item-icon" aria-hidden="true">
                          <ChatBubbleIcon />
                        </span>
                        <span className="chat-sidebar-item-title">{session.title}</span>
                      </button>

                      <div
                        className="chat-sidebar-menu-wrap"
                        ref={isMenuOpen ? openMenuContainerRef : null}
                      >
                        <button
                          type="button"
                          className="chat-sidebar-more-btn"
                          onClick={(event) => {
                            event.stopPropagation();
                            setOpenMenuSessionId((prev) =>
                              prev === session.id ? null : session.id,
                            );
                          }}
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          aria-label={
                            isHi ? `चैट विकल्प: ${session.title}` : `Chat options: ${session.title}`
                          }
                          title={isHi ? 'अधिक विकल्प' : 'More options'}
                          tabIndex={isOpen ? 0 : -1}
                        >
                          <MoreVerticalIcon />
                        </button>

                        {isMenuOpen && (
                          <div
                            className="chat-sidebar-menu"
                            role="menu"
                            aria-label={
                              isHi ? 'चैट क्रियाएँ' : 'Chat actions'
                            }
                          >
                            <button
                              type="button"
                              role="menuitem"
                              className="chat-sidebar-menu-item"
                              onClick={() => {
                                setOpenMenuSessionId(null);
                                onDownloadSession(session.id);
                              }}
                            >
                              <DownloadIcon />
                              <span>{isHi ? 'चैट डाउनलोड करें' : 'Download chat'}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="chat-sidebar-menu-item chat-sidebar-menu-item-danger"
                              onClick={() => {
                                setOpenMenuSessionId(null);
                                onDeleteSession(session.id);
                              }}
                            >
                              <TrashIcon />
                              <span>{isHi ? 'चैट हटाएँ' : 'Delete chat'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="chat-sidebar-footer">
            <button
              type="button"
              className="chat-sidebar-settings-btn"
              onClick={() => {
                setOpenMenuSessionId(null);
                onOpenSettings();
              }}
              tabIndex={isOpen ? 0 : -1}
              aria-label={isHi ? 'सेटिंग्स खोलें' : 'Open settings'}
            >
              <SettingsGearIcon />
              <span>{isHi ? 'सेटिंग्स' : 'Settings'}</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
