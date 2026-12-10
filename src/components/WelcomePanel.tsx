import { useEffect, useState } from 'react';
import {
  CONSUMERSAATHI_DISCLAIMER,
  CONSUMERSAATHI_DISCLAIMER_HI,
  type ChatLanguage,
} from '../chat/types';
import {
  HINDI_WELCOME_CHIPS,
  ROTATING_PHRASES,
  WELCOME_HEADING,
  WELCOME_STARTER_CARDS,
  WELCOME_SUBTITLE,
  WELCOME_SUBTITLE_HI,
} from '../chat/welcomeMotion';
import { BalanceScaleIcon, StarterCardIcon } from './Icons';

interface WelcomePanelProps {
  lang: ChatLanguage;
  isSending: boolean;
  onSelectStarter: (prompt: string) => void;
}

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function WelcomePanel({ lang, isSending, onSelectStarter }: WelcomePanelProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(
    getInitialReducedMotion,
  );
  const [phraseIndex, setPhraseIndex] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    return undefined;
  }, []);

  // Cycle complete phrases gently without ever slicing words mid-character
  useEffect(() => {
    if (prefersReducedMotion || lang === 'hi') {
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
    }, 3600);
    return () => window.clearInterval(intervalId);
  }, [prefersReducedMotion, lang]);

  if (lang === 'hi') {
    return (
      <main className="welcome-panel" aria-label="ConsumerSaathi में आपका स्वागत है">
        <div className="welcome-panel-inner">
          <div className="welcome-hero">
            <div className="welcome-avatar" aria-hidden="true">
              <BalanceScaleIcon size={26} />
            </div>
            <h1 className="welcome-heading">ConsumerSaathi</h1>
            <p className="welcome-subtitle welcome-subtitle-visible">{WELCOME_SUBTITLE_HI}</p>
          </div>

          <div className="welcome-hi-chips" role="group" aria-label="सुझाए गए विषय">
            {HINDI_WELCOME_CHIPS.map((topic) => (
              <button
                key={topic}
                type="button"
                className="suggestion-chip"
                onClick={() => onSelectStarter(topic)}
                disabled={isSending}
              >
                {topic}
              </button>
            ))}
          </div>

          <p className="welcome-disclaimer">{CONSUMERSAATHI_DISCLAIMER_HI}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="welcome-panel" aria-label="Welcome to ConsumerSaathi">
      <div className="welcome-panel-inner">
        <div className="welcome-hero">
          <div className="welcome-avatar" aria-hidden="true">
            <BalanceScaleIcon size={26} />
          </div>

          <h1 className="welcome-heading">{WELCOME_HEADING}</h1>

          <p className="welcome-rotating-line" key={phraseIndex}>
            {ROTATING_PHRASES[phraseIndex]}
          </p>

          <p className="welcome-subtitle welcome-subtitle-visible">{WELCOME_SUBTITLE}</p>
        </div>

        <div className="welcome-cards-grid" aria-label="Suggested questions">
          {WELCOME_STARTER_CARDS.map((card, index) => (
            <div
              key={card.question}
              className="welcome-card-slot welcome-card-slot-visible"
              style={
                !prefersReducedMotion
                  ? { animationDelay: `${index * 60}ms` }
                  : undefined
              }
            >
              <button
                type="button"
                className="welcome-card"
                onClick={() => onSelectStarter(card.question)}
                disabled={isSending}
              >
                <span className="welcome-card-icon" aria-hidden="true">
                  <StarterCardIcon kind={card.icon} />
                </span>
                <span className="welcome-card-text">{card.question}</span>
              </button>
            </div>
          ))}
        </div>

        <p className="welcome-disclaimer">{CONSUMERSAATHI_DISCLAIMER}</p>
      </div>
    </main>
  );
}
