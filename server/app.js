import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

const MAX_TEXT = 500;

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

export function createApp({ store, distDir }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.get('/api/todos', async (req, res, next) => {
    try {
      res.json({ todos: await store.list() });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/todos', async (req, res, next) => {
    try {
      const text = cleanText(req.body?.text);
      if (!text) {
        return res.status(400).json({ error: 'Please enter a task.' });
      }
      const todo = await store.add(text);
      res.status(201).json({ todo });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/todos/:id', async (req, res, next) => {
    try {
      const patch = {};
      if (req.body?.text !== undefined) {
        const text = cleanText(req.body.text);
        if (!text) return res.status(400).json({ error: 'A task cannot be empty.' });
        patch.text = text;
      }
      if (req.body?.done !== undefined) {
        if (typeof req.body.done !== 'boolean') {
          return res.status(400).json({ error: 'Field "done" must be a boolean.' });
        }
        patch.done = req.body.done;
      }
      if (Object.keys(patch).length === 0) {
        return res.status(400).json({ error: 'Nothing to update.' });
      }
      const todo = await store.update(req.params.id, patch);
      if (!todo) return res.status(404).json({ error: 'Task not found.' });
      res.json({ todo });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/todos/:id', async (req, res, next) => {
    try {
      const removed = await store.remove(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Task not found.' });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/todos/clear-completed', async (req, res, next) => {
    try {
      const removed = await store.clearCompleted();
      res.json({ removed, todos: await store.list() });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
    console.error('[api] unhandled error:', err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
