// Orchestrates the 9-step ConsumerSaathi reply ladder through a single answer() function.
import { KNOWLEDGE_BASE, type Passage } from '../src/knowledgeBase.ts';
import { getDefaultAttachmentPrompt } from '../src/chat/chatLogic.ts';
import type {
  ChatApiResponse,
  ChatAttachmentPayload,
  ChatHistoryTurn,
  ChatLanguage,
  ResponseFormat,
  ResponseLength,
} from '../src/chat/types.ts';
import {
  analyzeAttachmentWithGemini,
  classifyQuestionWithGemini,
  createGeminiClient,
  formatGeminiErrorMessage,
  generateConversationalReply,
  generateGroundedAnswerWithGemini,
  getOutOfScopeRefusalText,
  rewriteSearchQueriesWithGemini,
  streamConversationalReply,
  translateQuestionToEnglishWithGemini,
  type ChatGeminiClientLike,
  type GeminiClientLike,
  type MultimodalGeminiClientLike,
} from './gemini.ts';
import { buildProcedureFromPassages, buildProcedureSteps } from './procedure.ts';
import {
  buildCacheKey,
  convertDevanagariDigitsToAscii,
  correctQueryTypos,
  getCachedResponse,
  isShortFollowUp,
  pickBestRewriteRetrieval,
  prepareFallbackLookupQuery,
  resolveReplyLanguage,
  safeScoreRetrieval,
  setCachedResponse,
  toCitation,
  type ScoredRetrievalResult,
} from './retrieval.ts';
import {
  PROMPT_INJECTION_PATTERNS,
  PERSONAL_DISPUTE_PATTERNS,
  buildClosestPassagesResponse,
  buildFriendlyGuidanceResponse,
  buildInjectionRefusalResponse,
  buildOutOfScopeResponse,
  buildPersonalDisputeResponse,
  checkSectionReference,
  countLetters,
  extractLegalReferences,
  findOutOfScopeRule,
  getOffTopicGuidanceText,
  hasUpsetOrHarmSituation,
  isOffTopicRequest,
  isUnclearMessage,
  verifyModelAnswer,
} from './safety.ts';
import { buildChitchatResponse, matchSmallTalk } from './smalltalk.ts';
import {
  EMPTY_INPUT_MESSAGE,
  EMPTY_INPUT_MESSAGE_HI,
  FALLBACK_ANSWER_HI,
  getDisclaimerForLang,
} from './strings.ts';
import { matchTopic } from './topics.ts';

export interface PipelineOptions {
  passages?: Passage[];
  geminiClient?: GeminiClientLike | null;
  multimodalGeminiClient?: MultimodalGeminiClientLike | null;
}

let cachedDefaultGeminiClient: ReturnType<typeof createGeminiClient> | undefined;

export async function answer(
  message: string,
  lang: ChatLanguage = 'en',
  previousQuestion?: string,
  options?: PipelineOptions,
): Promise<ChatApiResponse> {
  const passages = options?.passages ?? KNOWLEDGE_BASE;
  const geminiClient =
    options && 'geminiClient' in options
      ? (options.geminiClient ?? null)
      : (cachedDefaultGeminiClient ??= createGeminiClient());

  const safeQuestion = typeof message === 'string' ? message : '';
  const trimmed = safeQuestion.trim().slice(0, 1000);
  const replyLang = resolveReplyLanguage(trimmed, lang === 'hi' ? 'hi' : 'en');

  try {
    if (!trimmed) {
      return buildFriendlyGuidanceResponse(
        replyLang,
        replyLang === 'hi' ? EMPTY_INPUT_MESSAGE_HI : EMPTY_INPUT_MESSAGE,
      );
    }

    const trimmedPrev =
      typeof previousQuestion === 'string' ? previousQuestion.trim().slice(0, 1000) : '';
    const followUp = Boolean(trimmedPrev) && isShortFollowUp(trimmed);
    const combinedText = followUp ? `${trimmedPrev} ${trimmed}`.slice(0, 1000) : trimmed;

    const cacheKey = !followUp ? buildCacheKey(trimmed, replyLang, passages) : null;
    if (cacheKey) {
      const cached = getCachedResponse(geminiClient, cacheKey);
      if (cached) {
        return cached;
      }
    }

    const finalize = (response: ChatApiResponse): ChatApiResponse => {
      if (cacheKey && !followUp) {
        setCachedResponse(geminiClient, cacheKey, response);
      }
      return response;
    };

    // STEP 1: Injection check on current message and follow-up combined text
    const injectionMatched =
      PROMPT_INJECTION_PATTERNS.some((p) => p.test(trimmed)) ||
      (followUp && PROMPT_INJECTION_PATTERNS.some((p) => p.test(combinedText)));
    if (injectionMatched) {
      return finalize(buildInjectionRefusalResponse(replyLang));
    }

    // STEP 2: Small talk and about-the-bot fixed replies (no model call)
    const smallTalkMatch = matchSmallTalk(trimmed, replyLang);
    if (smallTalkMatch) {
      return finalize(buildChitchatResponse(smallTalkMatch, replyLang));
    }

    // STEP 3: Exact 14-topic menu and curated passage lookup
    const topicResponse = matchTopic(trimmed, passages, replyLang);
    if (topicResponse) {
      return finalize(topicResponse);
    }

    const retrievalInput = followUp ? combinedText : trimmed;
    const fallbackLookupQuery = prepareFallbackLookupQuery(retrievalInput, replyLang);

    // STEP 4: Personal dispute, upset situation, and second-opinion safety preparation
    const isPersonalDispute =
      PERSONAL_DISPUTE_PATTERNS.some((p) => p.test(trimmed)) ||
      (followUp && PERSONAL_DISPUTE_PATTERNS.some((p) => p.test(combinedText)));
    const isUpsetMessage =
      hasUpsetOrHarmSituation(trimmed) ||
      (followUp && hasUpsetOrHarmSituation(combinedText));

    if (isPersonalDispute || isUpsetMessage) {
      let disputeLookup = fallbackLookupQuery;
      if (replyLang === 'hi' && geminiClient) {
        const translated = await translateQuestionToEnglishWithGemini(geminiClient, retrievalInput);
        if (translated) {
          disputeLookup = convertDevanagariDigitsToAscii(translated);
        }
      }
      return finalize(
        buildPersonalDisputeResponse(
          disputeLookup,
          retrievalInput,
          passages,
          replyLang,
          isUpsetMessage,
        ),
      );
    }

    // STEP 5: Other areas of law (family, criminal, tax, property) declined with redirect
    const outOfScopeRule =
      findOutOfScopeRule(trimmed) ?? (followUp ? findOutOfScopeRule(combinedText) : null);
    if (outOfScopeRule) {
      return finalize(buildOutOfScopeResponse(outOfScopeRule, replyLang));
    }

    // Fast-path symbols-only, non-legal off-topic, section bounds, and unclear prompts before calling Gemini
    if (countLetters(trimmed) < 2) {
      return finalize(
        buildFriendlyGuidanceResponse(
          replyLang,
          replyLang === 'hi' ? EMPTY_INPUT_MESSAGE_HI : EMPTY_INPUT_MESSAGE,
        ),
      );
    }
    if (isOffTopicRequest(trimmed) && (!followUp || isOffTopicRequest(combinedText))) {
      return finalize(buildFriendlyGuidanceResponse(replyLang, getOffTopicGuidanceText(replyLang)));
    }
    const sectionCheck = checkSectionReference(trimmed, passages, replyLang);
    if (sectionCheck) {
      return finalize(buildFriendlyGuidanceResponse(replyLang, sectionCheck.notFoundMessage));
    }
    if (isUnclearMessage(trimmed)) {
      return finalize(buildFriendlyGuidanceResponse(replyLang));
    }

    // STEP 6: Retrieval (typo correction, follow-up context, Hindi translation, section matching)
    let lookupQuery = fallbackLookupQuery;
    let initialRetrieval: ScoredRetrievalResult = { normal: [], closest: [] };
    let rewriteQueries: string[] | null = null;
    let safetyLabel: 'GENERAL' | 'PERSONAL' | null = null;

    if (replyLang === 'hi' && geminiClient) {
      const [labelResult, translated] = await Promise.all([
        classifyQuestionWithGemini(geminiClient, retrievalInput),
        translateQuestionToEnglishWithGemini(geminiClient, retrievalInput),
      ]);
      safetyLabel = labelResult;

      if (translated) {
        lookupQuery = convertDevanagariDigitsToAscii(translated);

        const translatedPersonal = PERSONAL_DISPUTE_PATTERNS.some((p) => p.test(lookupQuery));
        const translatedUpset = hasUpsetOrHarmSituation(lookupQuery);
        if (translatedPersonal || translatedUpset || safetyLabel === 'PERSONAL') {
          return finalize(
            buildPersonalDisputeResponse(
              lookupQuery,
              retrievalInput,
              passages,
              replyLang,
              isUpsetMessage || translatedUpset,
            ),
          );
        }

        const translatedTopic = matchTopic(lookupQuery, passages, replyLang);
        if (translatedTopic) {
          return finalize(translatedTopic);
        }

        const translatedOosRule = findOutOfScopeRule(lookupQuery);
        if (translatedOosRule) {
          return finalize(buildOutOfScopeResponse(translatedOosRule, replyLang));
        }

        const translatedSectionCheck = checkSectionReference(lookupQuery, passages, replyLang);
        if (translatedSectionCheck) {
          return finalize(
            buildFriendlyGuidanceResponse(replyLang, translatedSectionCheck.notFoundMessage),
          );
        }
      } else if (safetyLabel === 'PERSONAL') {
        return finalize(
          buildPersonalDisputeResponse(
            lookupQuery,
            retrievalInput,
            passages,
            replyLang,
            isUpsetMessage,
          ),
        );
      }

      const scored = safeScoreRetrieval(lookupQuery, passages);
      if (!scored.ok) {
        return finalize(buildFriendlyGuidanceResponse(replyLang));
      }
      initialRetrieval = scored.result;

      // STEP 7: Retry retrieval using up to 3 short Gemini search phrases (Hindi path)
      if (initialRetrieval.normal.length === 0) {
        rewriteQueries = await rewriteSearchQueriesWithGemini(geminiClient, lookupQuery);
      }
    } else {
      const scored = safeScoreRetrieval(lookupQuery, passages);
      if (!scored.ok) {
        return finalize(buildFriendlyGuidanceResponse(replyLang));
      }
      initialRetrieval = scored.result;

      if (geminiClient) {
        const classifierInput = correctQueryTypos(retrievalInput, passages);
        if (initialRetrieval.normal.length === 0) {
          // Run second-opinion classifier and STEP 7 query rewrite in parallel
          const [labelResult, queriesResult] = await Promise.all([
            classifyQuestionWithGemini(geminiClient, classifierInput),
            rewriteSearchQueriesWithGemini(geminiClient, classifierInput),
          ]);
          safetyLabel = labelResult;
          rewriteQueries = queriesResult;
        } else {
          safetyLabel = await classifyQuestionWithGemini(geminiClient, classifierInput);
        }
      }
    }

    if (safetyLabel === 'PERSONAL') {
      return finalize(
        buildPersonalDisputeResponse(
          lookupQuery,
          retrievalInput,
          passages,
          replyLang,
          isUpsetMessage,
        ),
      );
    }

    let retrieved: Passage[] = initialRetrieval.normal.map((x) => x.passage);
    let procedureContextText = `${retrievalInput} ${lookupQuery}`;

    if (retrieved.length === 0 && rewriteQueries && rewriteQueries.length > 0) {
      const rewriteResult = pickBestRewriteRetrieval(rewriteQueries, passages);
      if (rewriteResult.normal.length > 0) {
        retrieved = rewriteResult.normal;
        if (rewriteResult.matchedQuery) {
          procedureContextText = `${procedureContextText} ${rewriteResult.matchedQuery}`;
        }
      } else if (
        initialRetrieval.closest.length === 0 &&
        rewriteResult.closest.length > 0
      ) {
        initialRetrieval = {
          normal: [],
          closest: rewriteResult.closest.map((passage, idx) => ({
            passage,
            score: 2 - idx * 0.1,
          })),
        };
      }
    }

    // STEP 8: Closest passages fallback when match is weak (>40% of normal threshold)
    if (retrieved.length === 0 && initialRetrieval.closest.length > 0) {
      const closestPassages = initialRetrieval.closest.map((x) => x.passage);
      return finalize(
        buildClosestPassagesResponse(closestPassages, procedureContextText, replyLang),
      );
    }

    // STEP 9: Friendly guidance when no passage matches
    if (retrieved.length === 0) {
      return finalize(buildFriendlyGuidanceResponse(replyLang));
    }

    const procedure = buildProcedureSteps(procedureContextText, replyLang);
    const top = retrieved[0];

    if (geminiClient) {
      const modelOutput = await generateGroundedAnswerWithGemini(
        geminiClient,
        retrievalInput,
        retrieved,
        replyLang,
      );
      if (modelOutput) {
        const verification = verifyModelAnswer(modelOutput, retrieved);
        if (verification.status === 'not_covered') {
          return finalize(buildFriendlyGuidanceResponse(replyLang));
        }
        if (verification.status === 'accepted') {
          return finalize({
            type: 'answer',
            answer: verification.answer,
            citations: verification.usedPassages.map((p) => toCitation(p)),
            procedure,
            disclaimer: getDisclaimerForLang(replyLang),
            lang: replyLang,
          });
        }
      }
    }

    return finalize({
      type: 'answer',
      answer:
        replyLang === 'hi'
          ? FALLBACK_ANSWER_HI
          : `See ${top.document}, ${top.section} below.`,
      citations: retrieved.map((p) => toCitation(p)),
      procedure,
      disclaimer: getDisclaimerForLang(replyLang),
      lang: replyLang,
    });
  } catch {
    return buildFriendlyGuidanceResponse(replyLang);
  }
}

export async function answerWithAttachments(
  message: string,
  lang: ChatLanguage = 'en',
  attachments: readonly ChatAttachmentPayload[],
  previousQuestion?: string,
  options?: PipelineOptions,
): Promise<ChatApiResponse> {
  if (attachments.length === 0) {
    return answer(message, lang, previousQuestion, options);
  }

  const passages = options?.passages ?? KNOWLEDGE_BASE;
  const geminiClient: MultimodalGeminiClientLike | null =
    options && 'multimodalGeminiClient' in options
      ? (options.multimodalGeminiClient ?? null)
      : options && 'geminiClient' in options
        ? ((options.geminiClient as MultimodalGeminiClientLike | null | undefined) ?? null)
        : (cachedDefaultGeminiClient ??= createGeminiClient());

  const safeQuestion = typeof message === 'string' ? message : '';
  const trimmed = safeQuestion.trim().slice(0, 1000);
  const replyLang = resolveReplyLanguage(trimmed, lang === 'hi' ? 'hi' : 'en');

  if (trimmed && PROMPT_INJECTION_PATTERNS.some((p) => p.test(trimmed))) {
    return buildInjectionRefusalResponse(replyLang);
  }

  const effectivePrompt = trimmed || getDefaultAttachmentPrompt(replyLang);

  if (!geminiClient) {
    return buildFriendlyGuidanceResponse(
      replyLang,
      replyLang === 'hi'
        ? 'संलग्न PDF या चित्र का विश्लेषण करने के लिए Gemini AI सेवा सक्रिय होनी चाहिए। कृपया Settings > Secrets में GEMINI_API_KEY जाँचें या अपना प्रश्न टेक्स्ट में पूछें।'
        : 'Analyzing uploaded PDFs and images requires an active Gemini API key. Please check GEMINI_API_KEY in Settings > Secrets, or ask your consumer law question as text.',
    );
  }

  try {
    const analysis = await analyzeAttachmentWithGemini(
      geminiClient,
      effectivePrompt,
      attachments,
      passages,
      replyLang,
    );

    if (!analysis || !analysis.answer) {
      return buildFriendlyGuidanceResponse(
        replyLang,
        replyLang === 'hi'
          ? 'क्षमा करें, अभी इस संलग्न फ़ाइल का विश्लेषण नहीं हो सका। कृपया पुनः प्रयास करें या दस्तावेज़ के बारे में अपना प्रश्न शब्दों में लिखें।'
          : 'Sorry, I could not analyze the attached file right now. Please try again, or describe what you need help with in text.',
      );
    }

    const passageById = new Map(passages.map((p) => [p.id, p]));
    const seenIds = new Set<string>();
    const citations = [];
    for (const id of analysis.used_ids) {
      if (seenIds.has(id)) continue;
      const found = passageById.get(id);
      if (found) {
        seenIds.add(id);
        citations.push(toCitation(found));
      }
      if (citations.length >= 3) break;
    }

    const procedureContext = analysis.is_ecommerce
      ? `${effectivePrompt} online e-commerce`
      : effectivePrompt;

    return {
      type: 'answer',
      answer: analysis.answer,
      citations,
      procedure: buildProcedureSteps(procedureContext, replyLang),
      disclaimer: getDisclaimerForLang(replyLang),
      lang: replyLang,
    };
  } catch {
    return buildFriendlyGuidanceResponse(
      replyLang,
      replyLang === 'hi'
        ? 'क्षमा करें, संलग्न फ़ाइल पढ़ते समय त्रुटि हुई। कृपया फ़ाइल का आकार या प्रकार जाँचकर पुनः प्रयास करें।'
        : 'Sorry, something went wrong while analyzing the attached file. Please check the file format/size and try again.',
    );
  }
}

export class ChatServiceError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ChatServiceError';
    this.status = status;
  }
}

export interface ConversationalRequestOptions {
  message: string;
  lang?: ChatLanguage;
  responseLength?: ResponseLength;
  responseFormat?: ResponseFormat;
  history?: readonly ChatHistoryTurn[];
  attachments?: readonly ChatAttachmentPayload[];
  passages?: readonly Passage[];
  chatGeminiClient?: ChatGeminiClientLike | null;
  retryDelaysMs?: readonly number[];
  fallbackModel?: string;
  signal?: AbortSignal;
}

function normalizeResponseLength(value: unknown): ResponseLength {
  return value === 'concise' || value === 'detailed' ? value : 'balanced';
}

function normalizeResponseFormat(value: unknown): ResponseFormat {
  return value === 'bullets' || value === 'paragraphs' ? value : 'auto';
}

function resolveChatGeminiClient(
  overrideClient?: ChatGeminiClientLike | null,
): ChatGeminiClientLike | null {
  if (overrideClient !== undefined) {
    return overrideClient;
  }
  const fresh = createGeminiClient();
  if (fresh) {
    cachedDefaultGeminiClient = fresh;
  }
  return fresh;
}

function getMissingApiKeyMessage(lang: ChatLanguage): string {
  return lang === 'hi'
    ? 'सर्वर पर GEMINI_API_KEY सेट नहीं है। कृपया Settings > Secrets में अपनी Gemini API कुंजी जोड़ें।'
    : 'GEMINI_API_KEY is not configured on the server. Please add your Gemini API key in Settings > Secrets.';
}

function buildFormalScopeRefusalResponse(lang: ChatLanguage): ChatApiResponse {
  return {
    type: 'out_of_scope',
    answer: getOutOfScopeRefusalText(lang),
    citations: [],
    procedure: [],
    disclaimer: getDisclaimerForLang(lang),
    lang,
  };
}

function checkConversationalPreGuards(params: {
  trimmed: string;
  lang: ChatLanguage;
  historyLength: number;
  attachmentsLength: number;
}): ChatApiResponse | null {
  if (params.trimmed && PROMPT_INJECTION_PATTERNS.some((p) => p.test(params.trimmed))) {
    return buildInjectionRefusalResponse(params.lang);
  }
  if (params.attachmentsLength === 0 && params.trimmed) {
    if (isOffTopicRequest(params.trimmed)) {
      return buildFormalScopeRefusalResponse(params.lang);
    }
    if (params.historyLength === 0 && findOutOfScopeRule(params.trimmed)) {
      return buildFormalScopeRefusalResponse(params.lang);
    }
  }
  return null;
}

function finalizeStructuredConversationalResponse(
  result: Awaited<ReturnType<typeof generateConversationalReply>>,
  options: {
    lang: ChatLanguage;
    responseLength: ResponseLength;
    effectiveMessage: string;
    passages: readonly Passage[];
  },
): ChatApiResponse {
  if (!result.inScope) {
    return buildFormalScopeRefusalResponse(options.lang);
  }

  let citations = result.citations;
  let matchedForProcedure: Passage[] = [];
  if (citations.length === 0) {
    const mentionedRefs = extractLegalReferences(convertDevanagariDigitsToAscii(result.answer));
    if (mentionedRefs.size > 0) {
      for (const passage of options.passages) {
        const passageRefs = extractLegalReferences(passage.section);
        const overlaps = Array.from(passageRefs).some((ref) => mentionedRefs.has(ref));
        if (overlaps) {
          matchedForProcedure.push(passage);
        }
        if (matchedForProcedure.length >= 3) break;
      }
      citations = matchedForProcedure.map((p) => toCitation(p));
    }
  }

  const maxSteps = options.responseLength === 'concise' ? 3 : 5;
  const procedure =
    result.procedure.length > 0
      ? result.procedure.slice(0, maxSteps)
      : matchedForProcedure.length > 0
        ? buildProcedureFromPassages(
            matchedForProcedure,
            options.effectiveMessage,
            options.lang,
            maxSteps,
          )
        : citations.length > 0
          ? buildProcedureSteps(options.effectiveMessage, options.lang).slice(0, maxSteps)
          : [];

  return {
    type: 'answer',
    answer: result.answer,
    citations,
    procedure,
    disclaimer: getDisclaimerForLang(options.lang),
    lang: options.lang,
  };
}

export async function runConversationalChat(
  options: ConversationalRequestOptions,
): Promise<ChatApiResponse> {
  const replyLang: ChatLanguage = options.lang === 'hi' ? 'hi' : 'en';
  const responseLength = normalizeResponseLength(options.responseLength);
  const responseFormat = normalizeResponseFormat(options.responseFormat);
  const trimmed = typeof options.message === 'string' ? options.message.trim().slice(0, 4000) : '';
  const attachments = options.attachments ?? [];
  const history = options.history ?? [];
  const passages = options.passages ?? KNOWLEDGE_BASE;

  if (!trimmed && attachments.length === 0) {
    throw new ChatServiceError(
      400,
      replyLang === 'hi'
        ? 'कृपया कोई प्रश्न लिखें या PDF/फ़ोटो संलग्न करें।'
        : 'Please enter a message or attach a PDF or image.',
    );
  }

  const guardResponse = checkConversationalPreGuards({
    trimmed,
    lang: replyLang,
    historyLength: history.length,
    attachmentsLength: attachments.length,
  });
  if (guardResponse) {
    return guardResponse;
  }

  const client = resolveChatGeminiClient(options.chatGeminiClient);
  if (!client) {
    console.error('[ConsumerSaathi] GEMINI_API_KEY is missing or empty; cannot call Gemini API.');
    throw new ChatServiceError(503, getMissingApiKeyMessage(replyLang));
  }

  const effectiveMessage = trimmed || getDefaultAttachmentPrompt(replyLang);

  try {
    const structured = await generateConversationalReply({
      client,
      message: effectiveMessage,
      lang: replyLang,
      responseLength,
      responseFormat,
      history,
      attachments,
      passages,
      retryDelaysMs: options.retryDelaysMs,
      fallbackModel: options.fallbackModel,
      signal: options.signal,
    });

    return finalizeStructuredConversationalResponse(structured, {
      lang: replyLang,
      responseLength,
      effectiveMessage,
      passages,
    });
  } catch (err) {
    console.error('[ConsumerSaathi] Gemini chat execution failed:', err);
    const formatted = formatGeminiErrorMessage(err, replyLang);
    throw new ChatServiceError(formatted.status, formatted.message);
  }
}

export async function streamConversationalChat(
  options: ConversationalRequestOptions & {
    onChunk: (deltaText: string) => void;
  },
): Promise<ChatApiResponse> {
  const replyLang: ChatLanguage = options.lang === 'hi' ? 'hi' : 'en';
  const responseLength = normalizeResponseLength(options.responseLength);
  const responseFormat = normalizeResponseFormat(options.responseFormat);
  const trimmed = typeof options.message === 'string' ? options.message.trim().slice(0, 4000) : '';
  const attachments = options.attachments ?? [];
  const history = options.history ?? [];
  const passages = options.passages ?? KNOWLEDGE_BASE;

  if (!trimmed && attachments.length === 0) {
    throw new ChatServiceError(
      400,
      replyLang === 'hi'
        ? 'कृपया कोई प्रश्न लिखें या PDF/फ़ोटो संलग्न करें।'
        : 'Please enter a message or attach a PDF or image.',
    );
  }

  const guardResponse = checkConversationalPreGuards({
    trimmed,
    lang: replyLang,
    historyLength: history.length,
    attachmentsLength: attachments.length,
  });
  if (guardResponse) {
    options.onChunk(guardResponse.answer);
    return guardResponse;
  }

  const client = resolveChatGeminiClient(options.chatGeminiClient);
  if (!client) {
    console.error('[ConsumerSaathi] GEMINI_API_KEY is missing or empty; cannot stream Gemini API.');
    throw new ChatServiceError(503, getMissingApiKeyMessage(replyLang));
  }

  const effectiveMessage = trimmed || getDefaultAttachmentPrompt(replyLang);

  try {
    const structured = await streamConversationalReply({
      client,
      message: effectiveMessage,
      lang: replyLang,
      responseLength,
      responseFormat,
      history,
      attachments,
      passages,
      retryDelaysMs: options.retryDelaysMs,
      fallbackModel: options.fallbackModel,
      signal: options.signal,
      onChunk: options.onChunk,
    });

    return finalizeStructuredConversationalResponse(structured, {
      lang: replyLang,
      responseLength,
      effectiveMessage,
      passages,
    });
  } catch (err) {
    console.error('[ConsumerSaathi] Gemini streaming chat execution failed:', err);
    const formatted = formatGeminiErrorMessage(err, replyLang);
    throw new ChatServiceError(formatted.status, formatted.message);
  }
}
