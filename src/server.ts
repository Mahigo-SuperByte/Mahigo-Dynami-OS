import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import {
  closeBrowserSession,
  createBrowserSession,
  getBrowserFrame,
  inspectElementAt,
  performBrowserAction,
  runPlaywrightAutomation,
  subscribeBrowserAudio,
  validatePublicUrl,
} from './server/playwright-manager';
import {readVaultFile, sanitizeServerFileId, saveBufferToVault} from './server/file-vault';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({limit: '12mb'}));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ok: true, os: 'Mahigo Dynami OS', engine: 'playwright-chromium'});
});

// Playwright Browser Session Endpoints
app.post('/api/browser/session', async (req, res) => {
  try {
    const {url, appName} = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({error: 'A valid target URL is required.'});
    }
    const checked = validatePublicUrl(url);
    if (!checked.ok) {
      return res.status(400).json({error: checked.reason});
    }
    const view = await createBrowserSession(checked.url, typeof appName === 'string' ? appName.slice(0, 80) : 'Playwright Browser');
    return res.json(view);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to start Playwright session';
    return res.status(500).json({error: msg});
  }
});

app.get('/api/browser/session/:id/frame', async (req, res) => {
  try {
    const view = await getBrowserFrame(req.params.id);
    return res.json(view);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Session error';
    return res.status(404).json({error: msg});
  }
});

app.post('/api/browser/session/:id/action', async (req, res) => {
  try {
    const out = await performBrowserAction(req.params.id, req.body ?? {});
    return res.json(out);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Action failed';
    return res.status(400).json({error: msg});
  }
});

app.post('/api/browser/session/:id/inspect', async (req, res) => {
  try {
    const x = Number(req.body?.x) || 0;
    const y = Number(req.body?.y) || 0;
    const inspected = await inspectElementAt(req.params.id, x, y);
    return res.json(inspected);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Inspect failed';
    return res.status(400).json({error: msg});
  }
});

app.post('/api/browser/session/:id/automate', async (req, res) => {
  try {
    const {code, appName} = req.body ?? {};
    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({error: 'Automation script code is required.'});
    }
    const result = await runPlaywrightAutomation(
      req.params.id,
      code.slice(0, 30000),
      typeof appName === 'string' ? appName.slice(0, 80) : 'Playwright Automation',
    );
    return res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Automation execution failed';
    return res.status(400).json({error: msg});
  }
});

app.get('/api/browser/session/:id/audio-stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(
    `event: ready\ndata: ${JSON.stringify({format: 'OpenAL 1.1 · Dolby Atmos 7.1.4 Surround'})}\n\n`,
  );

  const unsubscribe = subscribeBrowserAudio(req.params.id, (chunk) => {
    res.write(`event: pcm\ndata: ${JSON.stringify(chunk)}\n\n`);
  });

  if (!unsubscribe) {
    res.write(`event: ended\ndata: ${JSON.stringify({error: 'Session not found'})}\n\n`);
    res.end();
    return;
  }

  const heartbeat = setInterval(() => {
    res.write(`: ping\n\n`);
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

app.delete('/api/browser/session/:id', async (req, res) => {
  await closeBrowserSession(req.params.id);
  return res.json({closed: true});
});

// File Manager Vault Endpoints (Import from System / Export to System / Browser Captures)
app.post('/api/files/import', (req, res) => {
  try {
    const {name, mimeType, folder, base64Content, textContent, sourceApp} = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({error: 'Filename is required.'});
    }
    const allowedFolders = new Set(['Downloads', 'Documents', 'Scripts', 'Media', 'Browser Captures', 'Imported']);
    const safeFolder = typeof folder === 'string' && allowedFolders.has(folder) ? folder : 'Imported';

    let buffer: Buffer;
    if (typeof base64Content === 'string' && base64Content.length > 0) {
      buffer = Buffer.from(base64Content, 'base64');
    } else {
      buffer = Buffer.from(typeof textContent === 'string' ? textContent : '', 'utf8');
    }

    const record = saveBufferToVault({
      name,
      mimeType: typeof mimeType === 'string' ? mimeType : 'application/octet-stream',
      folder: safeFolder,
      sourceApp: typeof sourceApp === 'string' ? sourceApp.slice(0, 80) : 'System Import',
      buffer,
    });
    return res.json(record);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Import failed';
    return res.status(500).json({error: msg});
  }
});

app.get('/api/files/download/:serverFileId', (req, res) => {
  const safeId = sanitizeServerFileId(req.params.serverFileId);
  if (!safeId) {
    return res.status(400).json({error: 'Invalid file identifier'});
  }
  const found = readVaultFile(safeId);
  if (!found) {
    return res.status(404).json({error: 'File not found'});
  }
  res.setHeader('Content-Type', found.meta.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${found.meta.name.replace(/"/g, '')}"`);
  return res.send(found.buffer);
});

// Gemini API endpoint (for AI script synthesis / OS helper if requested)
app.post('/api/gemini', async (req, res) => {
  try {
    const {prompt, systemInstruction} = req.body ?? {};
    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey) {
      return res.status(500).json({error: 'GEMINI_API_KEY is not configured on the server.'});
    }
    const {GoogleGenAI} = await import('@google/genai');
    const ai = new GoogleGenAI({apiKey});
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: String(prompt || ''),
      config: systemInstruction ? {systemInstruction: String(systemInstruction)} : undefined,
    });
    return res.json({text: response.text});
  } catch (err: unknown) {
    console.error('Gemini API error:', err);
    const msg = err instanceof Error ? err.message : 'Internal server error';
    return res.status(500).json({error: msg});
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
