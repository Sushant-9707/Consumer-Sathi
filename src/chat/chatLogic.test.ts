import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOWLEDGE_BASE } from '../knowledgeBase.ts';
import {
  buildChatHistoryPayload,
  clearAllStoredChatSessions,
  containsDevanagari,
  createBotMessage,
  createErrorBotMessage,
  createUserMessage,
  DEFAULT_ATTACHMENT_PROMPT_EN,
  DEFAULT_ATTACHMENT_PROMPT_HI,
  deleteChatSession,
  formatChatSessionForDownload,
  formatCitationLabel,
  formatFileSize,
  generateChatTitle,
  getDefaultAttachmentPrompt,
  getPortalLinks,
  isAllowedAttachmentMimeType,
  loadActiveSessionId,
  loadChatSessions,
  loadFirstVisitAccepted,
  loadStoredFontSize,
  loadStoredHighContrast,
  loadStoredLanguage,
  loadStoredResponseFormat,
  loadStoredResponseLength,
  loadStoredTheme,
  normalizeChatResponse,
  saveActiveSessionId,
  saveChatSessions,
  saveFirstVisitAccepted,
  saveStoredFontSize,
  saveStoredHighContrast,
  saveStoredLanguage,
  saveStoredResponseFormat,
  saveStoredResponseLength,
  saveStoredTheme,
  upsertChatSession,
  validateUserInput,
} from './chatLogic.ts';
import {
  CONSUMERSAATHI_DISCLAIMER,
  CONSUMERSAATHI_DISCLAIMER_HI,
  type ChatAttachment,
  type ChatCitation,
  type ChatMessage,
  type ChatSession,
  type ProcedureStep,
} from './types.ts';

const SAMPLE_CITATION: ChatCitation = {
  document: 'Consumer Protection Act, 2019',
  section: 'Section 2(10)',
  authority: 'Ministry of Law and Justice',
  url: 'https://www.indiacode.nic.in/handle/123456789/15256',
  needsVerification: false,
  text: "Section 2(10): 'defect' means any fault...",
};

const SAMPLE_PROCEDURE: ProcedureStep[] = [
  {
    step: 'Raise an informal complaint with the National Consumer Helpline: call 1915 or register on consumerhelpline.gov.in.',
    authority: 'National Consumer Helpline',
  },
];

test('validateUserInput rejects blank strings and trims valid input', () => {
  assert.deepEqual(validateUserInput('   \n\t  '), { valid: false, trimmed: '' });
  assert.deepEqual(validateUserInput('  Consumer rights?  '), {
    valid: true,
    trimmed: 'Consumer rights?',
  });
});

test('normalizeChatResponse parses valid backend response with citations, procedure, and disclaimer', () => {
  const normalized = normalizeChatResponse({
    type: 'answer',
    answer: 'See Consumer Protection Act, 2019, Section 2(10) below.',
    citations: [SAMPLE_CITATION],
    procedure: SAMPLE_PROCEDURE,
    disclaimer: CONSUMERSAATHI_DISCLAIMER,
    suggestions: ['Consumer Rights', '  Defective Products  ', '', 123],
  });

  assert.equal(normalized.type, 'answer');
  assert.equal(normalized.answer, 'See Consumer Protection Act, 2019, Section 2(10) below.');
  assert.deepEqual(normalized.citations, [SAMPLE_CITATION]);
  assert.deepEqual(normalized.procedure, SAMPLE_PROCEDURE);
  assert.equal(normalized.disclaimer, CONSUMERSAATHI_DISCLAIMER);
  assert.deepEqual(normalized.suggestions, ['Consumer Rights', 'Defective Products']);
});

test('normalizeChatResponse falls back to canonical disclaimer if omitted', () => {
  const normalized = normalizeChatResponse({
    type: 'refusal',
    answer: 'General info.',
    citations: [SAMPLE_CITATION],
    procedure: SAMPLE_PROCEDURE,
  });

  assert.equal(normalized.disclaimer, CONSUMERSAATHI_DISCLAIMER);
  assert.equal(normalized.citations.length, 1);
  assert.deepEqual(normalized.procedure, SAMPLE_PROCEDURE);
});

test('normalizeChatResponse throws on invalid or empty response payload', () => {
  assert.throws(() => normalizeChatResponse(null), /Invalid response/);
  assert.throws(() => normalizeChatResponse({ type: 'answer', answer: '   ' }), /empty reply/);
});

test('message builders and citation formatter produce expected structures', () => {
  const userMsg = createUserMessage('Hello', 'u-1');
  assert.equal(userMsg.role, 'user');
  assert.equal(userMsg.text, 'Hello');

  const botMsg = createBotMessage(
    {
      type: 'answer',
      answer: 'Test',
      citations: [SAMPLE_CITATION],
      procedure: SAMPLE_PROCEDURE,
      disclaimer: CONSUMERSAATHI_DISCLAIMER,
    },
    'b-1',
  );
  assert.equal(botMsg.role, 'bot');
  assert.equal(botMsg.isError, undefined);

  const errMsg = createErrorBotMessage('Network unavailable', 'b-2');
  assert.equal(errMsg.isError, true);
  assert.equal(errMsg.response.disclaimer, CONSUMERSAATHI_DISCLAIMER);

  const errMsgHi = createErrorBotMessage('संपर्क विफल', 'b-3', 'hi');
  assert.equal(errMsgHi.response.lang, 'hi');
  assert.equal(errMsgHi.response.disclaimer, CONSUMERSAATHI_DISCLAIMER_HI);

  assert.equal(
    formatCitationLabel(SAMPLE_CITATION),
    'Consumer Protection Act, 2019 · Section 2(10) · Ministry of Law and Justice',
  );
});

test('Hindi helpers detect Devanagari, default Hindi disclaimer, and handle missing localStorage safely', () => {
  assert.equal(containsDevanagari('शिकायत की समय-सीमा'), true);
  assert.equal(containsDevanagari('Consumer rights'), false);

  // In Node environment without window, loadStoredLanguage / saveStoredLanguage must not throw
  assert.equal(loadStoredLanguage(), 'en');
  assert.doesNotThrow(() => saveStoredLanguage('hi'));

  const hiNormalized = normalizeChatResponse({
    type: 'answer',
    answer: 'नीचे अधिनियम का संबंधित अंश दिया गया है।',
    citations: [SAMPLE_CITATION],
    procedure: SAMPLE_PROCEDURE,
    lang: 'hi',
  });
  assert.equal(hiNormalized.lang, 'hi');
  assert.equal(hiNormalized.disclaimer, CONSUMERSAATHI_DISCLAIMER_HI);
});

test('normalizeChatResponse preserves isClosestMatch flag on response and citations', () => {
  const closestNormalized = normalizeChatResponse({
    type: 'answer',
    answer:
      "I don't have an exact passage for that, but these are the closest parts of the Act. They may not fully answer your question.",
    citations: [{ ...SAMPLE_CITATION, isClosestMatch: true }],
    procedure: SAMPLE_PROCEDURE,
    isClosestMatch: true,
  });

  assert.equal(closestNormalized.isClosestMatch, true);
  assert.equal(closestNormalized.citations[0].isClosestMatch, true);
});

test('portal preference storage helpers and getPortalLinks work safely without window', () => {
  assert.equal(loadStoredFontSize(), 16);
  assert.doesNotThrow(() => saveStoredFontSize(20));

  assert.equal(loadStoredHighContrast(), false);
  assert.doesNotThrow(() => saveStoredHighContrast(true));

  assert.equal(loadFirstVisitAccepted(), false);
  assert.doesNotThrow(() => saveFirstVisitAccepted());

  const links = getPortalLinks(KNOWLEDGE_BASE);
  assert.equal(links.length, 3);
  assert.equal(links[0].url, 'https://consumerhelpline.gov.in/');
  assert.equal(links[1].url, 'https://edaakhil.nic.in');
  assert.equal(
    links[2].url,
    'https://consumeraffairs.nic.in/acts-and-rules/consumer-protection',
  );
});

test('chat session helpers generate titles, upsert, delete, and handle missing storage safely', () => {
  const sampleAttachment: ChatAttachment = {
    id: 'att-1',
    name: 'amazon_invoice_2026.pdf',
    mimeType: 'application/pdf',
    size: 245760,
  };

  assert.equal(generateChatTitle('What is the deadline to file a complaint?'), 'What is the deadline to file a complaint?');
  assert.equal(
    generateChatTitle(
      'Can an e-commerce company charge arbitrary cancellation fees when the seller cancels the order?',
    ),
    'Can an e-commerce company charge arbitrary…',
  );
  assert.equal(
    generateChatTitle(DEFAULT_ATTACHMENT_PROMPT_EN, [sampleAttachment], 'en'),
    'amazon_invoice_2026.pdf',
  );
  assert.equal(
    generateChatTitle(DEFAULT_ATTACHMENT_PROMPT_HI, [sampleAttachment], 'hi'),
    'amazon_invoice_2026.pdf',
  );
  assert.equal(generateChatTitle('', [], 'hi'), 'नई बातचीत');

  const userWithAtt = createUserMessage('Check this bill', 'u-att', [sampleAttachment]);
  assert.equal(userWithAtt.attachments?.length, 1);
  assert.equal(userWithAtt.attachments?.[0].name, 'amazon_invoice_2026.pdf');

  const s1: ChatSession = {
    id: 'chat-1',
    title: 'First chat',
    lang: 'en',
    messages: [userWithAtt],
    createdAt: 100,
    updatedAt: 100,
  };
  const s2: ChatSession = {
    id: 'chat-2',
    title: 'Second chat',
    lang: 'hi',
    messages: [createUserMessage('रिफंड नियम', 'u-2')],
    createdAt: 200,
    updatedAt: 200,
  };

  let list = upsertChatSession([], s1);
  list = upsertChatSession(list, s2);
  assert.deepEqual(
    list.map((s) => s.id),
    ['chat-2', 'chat-1'],
  );

  list = upsertChatSession(list, { ...s1, updatedAt: 300 });
  assert.deepEqual(
    list.map((s) => s.id),
    ['chat-1', 'chat-2'],
  );

  list = deleteChatSession(list, 'chat-1');
  assert.deepEqual(
    list.map((s) => s.id),
    ['chat-2'],
  );

  assert.deepEqual(loadChatSessions(), []);
  assert.equal(loadActiveSessionId(), null);
  assert.doesNotThrow(() => saveChatSessions(list));
  assert.doesNotThrow(() => saveActiveSessionId('chat-2'));
});

test('attachment mime type, size formatting, and bilingual default prompt helpers work', () => {
  assert.equal(isAllowedAttachmentMimeType('application/pdf'), true);
  assert.equal(isAllowedAttachmentMimeType('image/png'), true);
  assert.equal(isAllowedAttachmentMimeType('image/jpeg'), true);
  assert.equal(isAllowedAttachmentMimeType('image/webp'), true);
  assert.equal(isAllowedAttachmentMimeType('text/plain'), false);
  assert.equal(isAllowedAttachmentMimeType('application/zip'), false);

  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(1572864), '1.5 MB');

  assert.equal(getDefaultAttachmentPrompt('en'), DEFAULT_ATTACHMENT_PROMPT_EN);
  assert.equal(getDefaultAttachmentPrompt('hi'), DEFAULT_ATTACHMENT_PROMPT_HI);
});

test('buildChatHistoryPayload preserves attachments, skips errors, and maintains alternating user/model turns', () => {
  const messages: ChatMessage[] = [
    createUserMessage('Here is my invoice', 'u-1', [
      {
        id: 'a-1',
        name: 'invoice.pdf',
        mimeType: 'application/pdf',
        size: 1024,
        data: 'JVBERi0xLjQ=',
      },
    ]),
    createBotMessage(
      {
        type: 'answer',
        answer: 'I see your invoice shows a ₹199 cancellation fee.',
        citations: [],
        procedure: [],
        disclaimer: CONSUMERSAATHI_DISCLAIMER,
      },
      'b-1',
    ),
    createUserMessage('What if the binary data was stripped after refresh?', 'u-2', [
      {
        id: 'a-2',
        name: 'receipt.png',
        mimeType: 'image/png',
        size: 2048,
      },
    ]),
    createErrorBotMessage('Network failed', 'b-err', 'en'),
  ];

  // u-2 followed only by an error bot message should be popped so history ends with b-1 ('model')
  const history = buildChatHistoryPayload(messages);
  assert.equal(history.length, 2);
  assert.equal(history[0].role, 'user');
  assert.equal(history[0].attachments?.[0].data, 'JVBERi0xLjQ=');
  assert.equal(history[1].role, 'model');
  assert.equal(history[1].text, 'I see your invoice shows a ₹199 cancellation fee.');

  // When a valid model reply follows u-2, u-2 includes the attachment filename fallback note
  const withValidReply: ChatMessage[] = [
    ...messages,
    createBotMessage(
      {
        type: 'answer',
        answer: 'I still remember receipt.png.',
        citations: [],
        procedure: [],
        disclaimer: CONSUMERSAATHI_DISCLAIMER,
      },
      'b-2',
    ),
  ];
  const fullHistory = buildChatHistoryPayload(withValidReply);
  assert.equal(fullHistory.length, 4);
  assert.match(fullHistory[2].text, /receipt\.png \(image\/png\)/);
  assert.equal(fullHistory[2].attachments, undefined);
  assert.equal(fullHistory[3].role, 'model');
});

test('theme helpers, clearAllStoredChatSessions, and empty New chat isolation work safely', () => {
  assert.equal(loadStoredTheme(), 'light');
  assert.doesNotThrow(() => saveStoredTheme('dark'));
  assert.doesNotThrow(() => clearAllStoredChatSessions());

  // Fresh New chat (empty messages) strictly produces empty history without leaking from other sessions
  assert.deepEqual(buildChatHistoryPayload([]), []);

  const sessionBHistory = buildChatHistoryPayload([
    createUserMessage('Laptop warranty question', 'u-b1'),
    createBotMessage(
      {
        type: 'answer',
        answer: 'Warranty claims apply under Section 2(10).',
        citations: [],
        procedure: [],
        disclaimer: CONSUMERSAATHI_DISCLAIMER,
      },
      'b-b1',
    ),
  ]);
  assert.equal(sessionBHistory.length, 2);
  assert.equal(sessionBHistory[0].text, 'Laptop warranty question');
  assert.equal(sessionBHistory[0].attachments, undefined);
});

test('response preference storage helpers and formatChatSessionForDownload produce clean Markdown transcripts', () => {
  assert.equal(loadStoredResponseLength(), 'balanced');
  assert.doesNotThrow(() => saveStoredResponseLength('concise'));
  assert.equal(loadStoredResponseFormat(), 'auto');
  assert.doesNotThrow(() => saveStoredResponseFormat('bullets'));

  const session: ChatSession = {
    id: 'chat-export-1',
    title: 'E-Commerce Refund Delay?',
    lang: 'en',
    createdAt: 1700000000000,
    updatedAt: 1700000005000,
    messages: [
      createUserMessage('Here is my invoice', 'u-1', [
        {
          id: 'att-1',
          name: 'order_receipt.pdf',
          mimeType: 'application/pdf',
          size: 12000,
        },
      ]),
      createBotMessage(
        {
          type: 'answer',
          answer: 'Under the E-Commerce Rules, 2020, platforms must process refunds promptly.',
          citations: [],
          procedure: [],
          disclaimer: CONSUMERSAATHI_DISCLAIMER,
        },
        'b-1',
      ),
    ],
  };

  const downloaded = formatChatSessionForDownload(session);
  assert.equal(downloaded.filename, 'e-commerce-refund-delay.md');
  assert.match(downloaded.content, /^# E-Commerce Refund Delay\?/);
  assert.match(downloaded.content, /### You/);
  assert.match(downloaded.content, /\*\*Attachments:\*\* order_receipt\.pdf \(PDF\)/);
  assert.match(downloaded.content, /### ConsumerSaathi/);
  assert.match(downloaded.content, /E-Commerce Rules, 2020/);
  assert.match(downloaded.content, /National Consumer Helpline at 1915/);
});

test('normalizeChatResponse and formatCitationLabel preserve structured act, authorityName, officialUrl, and verbatimText', () => {
  const structuredCitation: ChatCitation = {
    document: 'Consumer Protection (E-Commerce) Rules, 2020',
    act: 'Consumer Protection (E-Commerce) Rules, 2020',
    section: 'Rule 6 & 7',
    authority: 'Ministry of Consumer Affairs, Food and Public Distribution',
    authorityName: 'Ministry of Consumer Affairs, Food and Public Distribution',
    url: 'https://consumeraffairs.nic.in/acts-and-rules/consumer-protection',
    officialUrl: 'https://consumeraffairs.nic.in/acts-and-rules/consumer-protection',
    needsVerification: true,
    text: 'Rule 6 & 7: Cancellation charges and refund rules...',
    verbatimText: 'Rule 6 & 7: Cancellation charges and refund rules...',
  };

  const normalized = normalizeChatResponse({
    type: 'answer',
    answer: 'Unilateral cancellation charges are prohibited.',
    citations: [structuredCitation],
    procedure: SAMPLE_PROCEDURE,
  });

  assert.equal(normalized.citations[0].act, structuredCitation.act);
  assert.equal(normalized.citations[0].authorityName, structuredCitation.authorityName);
  assert.equal(normalized.citations[0].officialUrl, structuredCitation.officialUrl);
  assert.equal(normalized.citations[0].verbatimText, structuredCitation.verbatimText);
  assert.equal(
    formatCitationLabel(normalized.citations[0]),
    'Consumer Protection (E-Commerce) Rules, 2020 · Rule 6 & 7 · Ministry of Consumer Affairs, Food and Public Distribution',
  );
});
