// Express entry point serving the Vite/static SPA and the stateful multimodal /api/chat endpoint.
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ChatServiceError,
  runConversationalChat,
  streamConversationalChat,
} from './server/pipeline.ts';
import {
  isAllowedAttachmentMimeType,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_ATTACHMENT_SIZE_BYTES,
} from './src/chat/chatLogic.ts';
import type {
  ChatAttachmentPayload,
  ChatHistoryTurn,
  ChatLanguage,
  ResponseFormat,
  ResponseLength,
} from './src/chat/types.ts';
import { KNOWLEDGE_BASE } from './src/knowledgeBase.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const MAX_TOTAL_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function parseAttachments(
  rawAttachments: unknown,
  lang: ChatLanguage,
  maxItems = MAX_ATTACHMENTS_PER_MESSAGE,
): { ok: true; attachments: ChatAttachmentPayload[] } | { ok: false; error: string } {
  if (rawAttachments === undefined || rawAttachments === null) {
    return { ok: true, attachments: [] };
  }
  if (!Array.isArray(rawAttachments)) {
    return {
      ok: false,
      error:
        lang === 'hi'
          ? 'संलग्न फ़ाइलों का प्रारूप अमान्य है।'
          : 'Invalid attachments format.',
    };
  }
  if (rawAttachments.length > maxItems) {
    return {
      ok: false,
      error:
        lang === 'hi'
          ? `एक संदेश में अधिकतम ${maxItems} फ़ाइलें संलग्न की जा सकती हैं।`
          : `You can attach up to ${maxItems} files per message.`,
    };
  }

  const parsed: ChatAttachmentPayload[] = [];
  let totalBytes = 0;

  for (const item of rawAttachments) {
    if (!item || typeof item !== 'object') {
      return {
        ok: false,
        error: lang === 'hi' ? 'अमान्य फ़ाइल डेटा।' : 'Invalid attachment entry.',
      };
    }
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 255) : '';
    const mimeType = typeof rec.mimeType === 'string' ? rec.mimeType.trim() : '';
    let data = typeof rec.data === 'string' ? rec.data.trim() : '';

    if (!name || !isAllowedAttachmentMimeType(mimeType)) {
      return {
        ok: false,
        error:
          lang === 'hi'
            ? 'केवल PDF, PNG, JPG या WEBP फ़ाइलें समर्थित हैं।'
            : 'Only PDF, PNG, JPG, or WEBP files are supported.',
      };
    }

    const dataUrlPrefixMatch = data.match(/^data:[^;]+;base64,(.+)$/);
    if (dataUrlPrefixMatch) {
      data = dataUrlPrefixMatch[1].trim();
    }
    data = data.replace(/\s+/g, '');

    if (!data || !BASE64_PATTERN.test(data)) {
      return {
        ok: false,
        error: lang === 'hi' ? 'फ़ाइल डेटा पढ़ा नहीं जा सका।' : 'Could not read attachment data.',
      };
    }

    const decodedBytes = Buffer.from(data, 'base64').byteLength;
    if (decodedBytes <= 0 || decodedBytes > MAX_ATTACHMENT_SIZE_BYTES) {
      return {
        ok: false,
        error:
          lang === 'hi'
            ? 'प्रत्येक फ़ाइल का आकार 8 MB से कम होना चाहिए।'
            : 'Each attached file must be 8 MB or smaller.',
      };
    }

    totalBytes += decodedBytes;
    if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      return {
        ok: false,
        error:
          lang === 'hi'
            ? 'कुल संलग्न फ़ाइलों का आकार 15 MB से कम होना चाहिए।'
            : 'Total attachment size must be 15 MB or smaller.',
      };
    }

    parsed.push({ name, mimeType, data });
  }

  return { ok: true, attachments: parsed };
}

function parseHistory(rawHistory: unknown, lang: ChatLanguage): ChatHistoryTurn[] {
  if (!Array.isArray(rawHistory)) {
    return [];
  }

  const turns: ChatHistoryTurn[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (rec.role !== 'user' && rec.role !== 'model') continue;
    const text = typeof rec.text === 'string' ? rec.text : '';

    if (rec.role === 'user') {
      const attResult = parseAttachments(rec.attachments, lang, 10);
      const validAtts = attResult.ok ? attResult.attachments : [];
      if (!text.trim() && validAtts.length === 0) continue;
      turns.push({
        role: 'user',
        text,
        ...(validAtts.length > 0 ? { attachments: validAtts } : {}),
      });
    } else {
      if (!text.trim()) continue;
      turns.push({ role: 'model', text });
    }
  }
  return turns;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '50mb' }));

  app.get('/api/kb-count', (_req, res) => {
    res.json({ count: KNOWLEDGE_BASE.length });
  });

  app.post('/api/chat', async (req, res) => {
    const body =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const lang: ChatLanguage = body.lang === 'hi' ? 'hi' : 'en';
    const responseLength: ResponseLength =
      body.responseLength === 'concise' || body.responseLength === 'detailed'
        ? body.responseLength
        : 'balanced';
    const responseFormat: ResponseFormat =
      body.responseFormat === 'bullets' || body.responseFormat === 'paragraphs'
        ? body.responseFormat
        : 'auto';
    const message = typeof body.message === 'string' ? body.message : '';
    const wantsStream =
      body.stream === true ||
      req.headers.accept?.includes('text/event-stream') === true;

    const attachmentCheck = parseAttachments(body.attachments, lang);
    if (!attachmentCheck.ok) {
      console.error('[ConsumerSaathi] Invalid attachment upload:', attachmentCheck.error);
      res.status(400).json({ error: attachmentCheck.error });
      return;
    }

    const history = parseHistory(body.history, lang);

    const abortController = new AbortController();
    const handleResponseClose = () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    };
    res.on('close', handleResponseClose);

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (payload: Record<string, unknown>) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      try {
        const finalResponse = await streamConversationalChat({
          message,
          lang,
          responseLength,
          responseFormat,
          history,
          attachments: attachmentCheck.attachments,
          signal: abortController.signal,
          onChunk: (delta) => {
            writeEvent({ type: 'chunk', delta });
          },
        });
        writeEvent({ type: 'done', response: finalResponse });
        res.end();
      } catch (err) {
        if (abortController.signal.aborted) {
          if (!res.writableEnded) {
            res.end();
          }
          return;
        }
        const errorMsg =
          err instanceof ChatServiceError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Failed to generate a response from Gemini.';
        console.error('[ConsumerSaathi] /api/chat stream error:', err);
        writeEvent({ type: 'error', error: errorMsg });
        res.end();
      } finally {
        res.off('close', handleResponseClose);
      }
      return;
    }

    try {
      const reply = await runConversationalChat({
        message,
        lang,
        responseLength,
        responseFormat,
        history,
        attachments: attachmentCheck.attachments,
        signal: abortController.signal,
      });
      res.status(200).json(reply);
    } catch (err) {
      if (abortController.signal.aborted) {
        return;
      }
      if (err instanceof ChatServiceError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('[ConsumerSaathi] /api/chat unexpected error:', err);
      res.status(500).json({
        error:
          lang === 'hi'
            ? 'सर्वर त्रुटि हुई। कृपया पुनः प्रयास करें।'
            : 'Unexpected server error. Please try again.',
      });
    } finally {
      res.off('close', handleResponseClose);
    }
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err && req.path === '/api/chat') {
        console.error('[ConsumerSaathi] Express middleware error on /api/chat:', err);
        const status =
          typeof (err as { status?: unknown }).status === 'number'
            ? (err as { status: number }).status
            : 500;
        if (status === 413) {
          res.status(413).json({
            error: 'Attached files are too large. Please keep each file under 8 MB.',
          });
          return;
        }
        res.status(status).json({
          error:
            err instanceof Error ? err.message : 'Request failed on /api/chat.',
        });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ConsumerSaathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
