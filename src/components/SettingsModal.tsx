import { useEffect, useState } from 'react';
import type {
  ChatLanguage,
  ChatTheme,
  ResponseFormat,
  ResponseLength,
} from '../chat/types';
import {
  CloseIcon,
  ExternalLinkIcon,
  MoonIcon,
  SunIcon,
  TrashIcon,
} from './Icons';

interface SettingsModalProps {
  isOpen: boolean;
  lang: ChatLanguage;
  theme: ChatTheme;
  responseLength: ResponseLength;
  responseFormat: ResponseFormat;
  sessionCount: number;
  onChangeTheme: (theme: ChatTheme) => void;
  onChangeResponseLength: (length: ResponseLength) => void;
  onChangeResponseFormat: (format: ResponseFormat) => void;
  onClearAllHistory: () => void;
  onClose: () => void;
}

const LENGTH_OPTIONS: ReadonlyArray<{
  value: ResponseLength;
  labelEn: string;
  labelHi: string;
}> = [
  { value: 'concise', labelEn: 'Concise', labelHi: 'संक्षिप्त' },
  { value: 'balanced', labelEn: 'Balanced', labelHi: 'संतुलित' },
  { value: 'detailed', labelEn: 'Detailed', labelHi: 'विस्तृत' },
];

const FORMAT_OPTIONS: ReadonlyArray<{
  value: ResponseFormat;
  labelEn: string;
  labelHi: string;
}> = [
  { value: 'auto', labelEn: 'Auto', labelHi: 'स्वतः' },
  { value: 'bullets', labelEn: 'Bullet Points', labelHi: 'बुलेट पॉइंट्स' },
  { value: 'paragraphs', labelEn: 'Paragraphs', labelHi: 'पैराग्राफ' },
];

export function SettingsModal({
  isOpen,
  lang,
  theme,
  responseLength,
  responseFormat,
  sessionCount,
  onChangeTheme,
  onChangeResponseLength,
  onChangeResponseFormat,
  onClearAllHistory,
  onClose,
}: SettingsModalProps) {
  const [confirmingClear, setConfirmingClear] = useState(false);
  const isHi = lang === 'hi';

  useEffect(() => {
    if (!isOpen) {
      setConfirmingClear(false);
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="settings-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
      >
        <div className="settings-modal-header">
          <h2 id="settings-modal-title" className="settings-modal-title">
            {isHi ? 'सेटिंग्स' : 'Settings'}
          </h2>
          <button
            type="button"
            className="settings-modal-close"
            onClick={onClose}
            aria-label={isHi ? 'सेटिंग्स बंद करें' : 'Close settings'}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="settings-modal-body">
          <section className="settings-section" aria-labelledby="settings-appearance-label">
            <div className="settings-row">
              <div className="settings-row-text">
                <h3 id="settings-appearance-label" className="settings-row-title">
                  {isHi ? 'दिखावट (थीम)' : 'Appearance'}
                </h3>
                <p className="settings-row-desc">
                  {isHi
                    ? 'आरामदायक पठन के लिए लाइट या डार्क मोड चुनें।'
                    : 'Choose between Light mode and muted Dark mode.'}
                </p>
              </div>
              <div
                className="settings-theme-toggle"
                role="group"
                aria-label={isHi ? 'थीम चुनें' : 'Select theme'}
              >
                <button
                  type="button"
                  className={`settings-theme-btn${theme === 'light' ? ' settings-theme-btn-active' : ''}`}
                  aria-pressed={theme === 'light'}
                  onClick={() => onChangeTheme('light')}
                >
                  <SunIcon />
                  <span>{isHi ? 'लाइट' : 'Light'}</span>
                </button>
                <button
                  type="button"
                  className={`settings-theme-btn${theme === 'dark' ? ' settings-theme-btn-active' : ''}`}
                  aria-pressed={theme === 'dark'}
                  onClick={() => onChangeTheme('dark')}
                >
                  <MoonIcon />
                  <span>{isHi ? 'डार्क' : 'Dark'}</span>
                </button>
              </div>
            </div>
          </section>

          <section className="settings-section" aria-labelledby="settings-response-style-label">
            <div className="settings-section-head">
              <h3 id="settings-response-style-label" className="settings-row-title">
                {isHi ? 'उत्तर शैली' : 'Response Preferences'}
              </h3>
              <p className="settings-row-desc">
                {isHi
                  ? 'उत्तर की लंबाई और प्रस्तुति प्रारूप चुनें।'
                  : 'Customize answer depth and formatting structure.'}
              </p>
            </div>

            <div className="settings-pref-stack">
              <div className="settings-pref-block">
                <span className="settings-pref-label" id="settings-length-label">
                  {isHi ? 'उत्तर की लंबाई' : 'Response Length'}
                </span>
                <div
                  className="settings-segmented-group"
                  role="group"
                  aria-labelledby="settings-length-label"
                >
                  {LENGTH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`settings-segmented-btn${responseLength === opt.value ? ' settings-segmented-btn-active' : ''}`}
                      aria-pressed={responseLength === opt.value}
                      onClick={() => onChangeResponseLength(opt.value)}
                    >
                      {isHi ? opt.labelHi : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-pref-block">
                <span className="settings-pref-label" id="settings-format-label">
                  {isHi ? 'आउटपुट प्रारूप' : 'Output Format'}
                </span>
                <div
                  className="settings-segmented-group"
                  role="group"
                  aria-labelledby="settings-format-label"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`settings-segmented-btn${responseFormat === opt.value ? ' settings-segmented-btn-active' : ''}`}
                      aria-pressed={responseFormat === opt.value}
                      onClick={() => onChangeResponseFormat(opt.value)}
                    >
                      {isHi ? opt.labelHi : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="settings-section" aria-labelledby="settings-privacy-label">
            <div className="settings-section-head">
              <h3 id="settings-privacy-label" className="settings-row-title">
                {isHi ? 'गोपनीयता और इतिहास' : 'Privacy & History'}
              </h3>
              <p className="settings-row-desc">
                {isHi
                  ? 'सहेजी गई चैट केवल आपके इस ब्राउज़र में रहती हैं।'
                  : 'Saved conversations are stored locally in this browser only.'}
              </p>
            </div>

            {!confirmingClear ? (
              <div className="settings-clear-row">
                <button
                  type="button"
                  className="settings-clear-btn"
                  disabled={sessionCount === 0}
                  onClick={() => setConfirmingClear(true)}
                >
                  <TrashIcon />
                  <span>
                    {isHi ? 'सभी चैट इतिहास मिटाएँ' : 'Clear all chat history'}
                  </span>
                </button>
                {sessionCount === 0 && (
                  <span className="settings-empty-note">
                    {isHi ? 'कोई सहेजी गई चैट नहीं है।' : 'No saved chats.'}
                  </span>
                )}
              </div>
            ) : (
              <div className="settings-confirm-box" role="alert">
                <p className="settings-confirm-text">
                  {isHi
                    ? `क्या आप वाकई सभी ${sessionCount} सहेजी गई चैट हटाना चाहते हैं? इसे वापस नहीं लाया जा सकता।`
                    : `Delete all ${sessionCount} saved ${sessionCount === 1 ? 'chat' : 'chats'} from this browser? This cannot be undone.`}
                </p>
                <div className="settings-confirm-actions">
                  <button
                    type="button"
                    className="settings-confirm-cancel"
                    onClick={() => setConfirmingClear(false)}
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    className="settings-confirm-danger"
                    onClick={() => {
                      onClearAllHistory();
                      setConfirmingClear(false);
                      onClose();
                    }}
                  >
                    {isHi ? 'हाँ, सब मिटाएँ' : 'Delete all'}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="settings-section" aria-labelledby="settings-portals-label">
            <div className="settings-section-head">
              <h3 id="settings-portals-label" className="settings-row-title">
                {isHi ? 'अधिकारिक शिकायत पोर्टल' : 'Official Grievance Portals'}
              </h3>
              <p className="settings-row-desc">
                {isHi
                  ? 'औपचारिक उपभोक्ता शिकायत दर्ज करने के लिए सरकारी लिंक।'
                  : 'Direct links to file or track official consumer grievances.'}
              </p>
            </div>

            <div className="settings-portals-list">
              <a
                href="https://consumerhelpline.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="settings-portal-link"
              >
                <div className="settings-portal-text">
                  <span className="settings-portal-name">
                    {isHi
                      ? 'राष्ट्रीय उपभोक्ता हेल्पलाइन (NCH)'
                      : 'National Consumer Helpline (NCH)'}
                  </span>
                  <span className="settings-portal-meta">
                    {isHi ? 'टोल-फ्री: 1915 · consumerhelpline.gov.in' : 'Toll-Free: 1915 · consumerhelpline.gov.in'}
                  </span>
                </div>
                <span className="settings-portal-icon" aria-hidden="true">
                  <ExternalLinkIcon />
                </span>
              </a>

              <a
                href="https://e-jagriti.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="settings-portal-link"
              >
                <div className="settings-portal-text">
                  <span className="settings-portal-name">
                    {isHi
                      ? 'ई-जागृति (ऑनलाइन उपभोक्ता आयोग)'
                      : 'e-Jagriti (Online Consumer Commission Filing)'}
                  </span>
                  <span className="settings-portal-meta">e-jagriti.gov.in</span>
                </div>
                <span className="settings-portal-icon" aria-hidden="true">
                  <ExternalLinkIcon />
                </span>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
