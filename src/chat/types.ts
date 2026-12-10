export const CONSUMERSAATHI_DISCLAIMER =
  'ConsumerSaathi provides general legal information, not legal advice. For your own situation, consult an advocate or call the National Consumer Helpline at 1915.';

export const CONSUMERSAATHI_DISCLAIMER_HI =
  'ConsumerSaathi केवल सामान्य कानूनी जानकारी देता है, कानूनी सलाह नहीं। अपनी स्थिति के लिए कृपया किसी अधिवक्ता से परामर्श करें या राष्ट्रीय उपभोक्ता हेल्पलाइन 1915 पर कॉल करें।';

export type ChatLanguage = 'en' | 'hi';

export type ChatTheme = 'light' | 'dark';

export type ResponseLength = 'concise' | 'balanced' | 'detailed';

export type ResponseFormat = 'auto' | 'bullets' | 'paragraphs';

export type ChatFontSize = 14 | 16 | 20;

export type ChatReplyType = 'answer' | 'refusal' | 'out_of_scope' | 'not_found' | 'chitchat';

export type AllowedAttachmentMimeType =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp';

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: AllowedAttachmentMimeType;
  size: number;
  previewUrl?: string;
  data?: string;
}

export interface ChatAttachmentPayload {
  name: string;
  mimeType: AllowedAttachmentMimeType;
  data: string;
}

export interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
  attachments?: ChatAttachmentPayload[];
}

export interface ChatCitation {
  document: string;
  act?: string;
  section: string;
  authority: string;
  authorityName?: string;
  text: string;
  verbatimText?: string;
  url: string;
  officialUrl?: string;
  needsVerification: boolean;
  isClosestMatch?: boolean;
}

export interface ProcedureStep {
  step: string;
  authority: string;
}

export interface ChatApiResponse {
  type: ChatReplyType | string;
  answer: string;
  citations: ChatCitation[];
  procedure: ProcedureStep[];
  disclaimer: string;
  suggestions?: string[];
  lang?: ChatLanguage;
  isClosestMatch?: boolean;
}

export interface UserChatMessage {
  id: string;
  role: 'user';
  text: string;
  attachments?: ChatAttachment[];
}

export interface BotChatMessage {
  id: string;
  role: 'bot';
  response: ChatApiResponse;
  isError?: boolean;
  isStreaming?: boolean;
}

export type ChatMessage = UserChatMessage | BotChatMessage;

export interface ChatSession {
  id: string;
  title: string;
  lang: ChatLanguage;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}
