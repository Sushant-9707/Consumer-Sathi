// Builds complaint-route procedure steps and authorities for English and Hindi replies.
import type { ChatLanguage, ProcedureStep } from '../src/chat/types.ts';
import type { Passage } from '../src/knowledgeBase.ts';
import { PROCEDURE_TEXT } from './strings.ts';

const ECOMMERCE_TRIGGER_PATTERN =
  /\b(?:online|website|app|e-commerce|ecommerce|platform|marketplace|delivery|booking)\b/i;

const ECOMMERCE_TRIGGER_PATTERN_HI =
  /(?:^|[^\p{L}])(?:ऑनलाइन|वेबसाइट|ऐप|ई-कॉमर्स|प्लेटफॉर्म|प्लेटफ़ॉर्म|मार्केटप्लेस|डिलीवरी|बुकिंग|ऑर्डर)(?=[^\p{L}]|$)/iu;

export function isOnlinePurchaseQuestion(question: string): boolean {
  return (
    ECOMMERCE_TRIGGER_PATTERN.test(question) ||
    ECOMMERCE_TRIGGER_PATTERN_HI.test(question)
  );
}

export function buildProcedureSteps(
  question: string,
  lang: ChatLanguage = 'en',
): ProcedureStep[] {
  const steps: ProcedureStep[] = [];
  const isOnline = isOnlinePurchaseQuestion(question);
  const copy = lang === 'hi' ? PROCEDURE_TEXT.hi : PROCEDURE_TEXT.en;

  if (isOnline) {
    steps.push({
      step: copy.grievanceStep,
      authority: copy.grievanceAuthority,
    });
  }

  steps.push({
    step: copy.nchStep,
    authority: copy.nchAuthority,
  });

  steps.push({
    step: copy.commissionStep,
    authority: copy.commissionAuthority,
  });

  return steps;
}

function getDedupeKey(stepText: string, authority: string): string {
  const lowerAuth = authority.toLowerCase();
  const lowerStep = stepText.toLowerCase();
  if (lowerStep.includes('grievance officer') || lowerStep.includes('शिकायत अधिकारी')) {
    return 'step:grievance-officer';
  }
  if (lowerStep.includes('ccpa') || lowerAuth.includes('central consumer protection authority')) {
    return 'step:ccpa';
  }
  if (
    lowerAuth.includes('manufacturer') ||
    lowerAuth.includes('service provider') ||
    lowerAuth.includes('निर्माता') ||
    lowerAuth.includes('सेवा प्रदाता')
  ) {
    return 'step:direct-notice';
  }
  if (lowerStep.includes('1915') || lowerStep.includes('consumerhelpline.gov.in')) {
    return 'step:nch-1915';
  }
  if (lowerStep.includes('condonation') || lowerStep.includes('विलंब माफी')) {
    return 'step:condonation';
  }
  if (lowerStep.includes('e-jagriti') || lowerStep.includes('e-daakhil') || lowerStep.includes('edaakhil')) {
    return 'step:commission-filing';
  }
  return `${lowerAuth}::${lowerStep.slice(0, 60)}`;
}

function getStepPriority(key: string): number {
  switch (key) {
    case 'step:grievance-officer':
      return 1;
    case 'step:ccpa':
      return 1;
    case 'step:direct-notice':
      return 2;
    case 'step:nch-1915':
      return 3;
    case 'step:commission-filing':
      return 5;
    case 'step:condonation':
      return 6;
    default:
      return 4;
  }
}

export function buildProcedureFromPassages(
  passages: readonly Passage[],
  question: string,
  lang: ChatLanguage = 'en',
  maxSteps = 5,
): ProcedureStep[] {
  if (passages.length === 0) {
    return buildProcedureSteps(question, lang).slice(0, maxSteps);
  }

  const isHi = lang === 'hi';
  const copy = isHi ? PROCEDURE_TEXT.hi : PROCEDURE_TEXT.en;
  const isEcommerceContext =
    isOnlinePurchaseQuestion(question) ||
    passages.some((p) => p.id.startsWith('ecom-rules-'));

  const seenKeys = new Set<string>();
  const ordered: Array<{ step: string; authority: string; priority: number }> = [];

  const pushStep = (step: string, authority: string) => {
    const key = getDedupeKey(step, authority);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    ordered.push({ step, authority, priority: getStepPriority(key) });
  };

  if (isEcommerceContext) {
    pushStep(copy.grievanceStep, copy.grievanceAuthority);
  }

  for (const passage of passages) {
    for (const item of passage.procedureSteps ?? []) {
      const stepText = isHi ? item.stepHi : item.step;
      const authText = isHi ? item.authorityHi : item.authority;
      if (stepText.trim() && authText.trim()) {
        pushStep(stepText.trim(), authText.trim());
      }
    }
  }

  if (ordered.length === 0) {
    return buildProcedureSteps(question, lang).slice(0, maxSteps);
  }

  ordered.sort((a, b) => a.priority - b.priority);
  return ordered.slice(0, Math.max(1, maxSteps)).map(({ step, authority }) => ({
    step,
    authority,
  }));
}
