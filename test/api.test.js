import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createStore } from '../server/store.js';
import { createApp } from '../server/app.js';

async function startServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'todo-test-'));
  const dataFile = path.join(dir, 'todos.json');
  const store = createStore(dataFile);
  await store.load();
  const app = createApp({ store, distDir: path.join(dir, 'no-dist') });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    dataFile,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(dir, { recursive: true, force: true });
    }
  };
}

const json = (res) => res.json();

test('create, list, toggle, rename and delete a todo', async () => {
  const ctx = await startServer();
  try {
    const created = await fetch(`${ctx.base}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '  Buy   milk  ' })
    });
    assert.equal(created.status, 201);
    const { todo } = await json(created);
    assert.equal(todo.text, 'Buy milk');
    assert.equal(todo.done, false);

    const listed = await json(await fetch(`${ctx.base}/api/todos`));
    assert.equal(listed.todos.length, 1);

    const toggled = await fetch(`${ctx.base}/api/todos/${todo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: true })
    });
    assert.equal((await json(toggled)).todo.done, true);

    const renamed = await fetch(`${ctx.base}/api/todos/${todo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Buy oat milk' })
    });
    assert.equal((await json(renamed)).todo.text, 'Buy oat milk');

    const cleared = await json(
      await fetch(`${ctx.base}/api/todos/clear-completed`, { method: 'POST' })
    );
    assert.equal(cleared.removed, 1);
    assert.equal(cleared.todos.length, 0);

    const missing = await fetch(`${ctx.base}/api/todos/does-not-exist`, { method: 'DELETE' });
    assert.equal(missing.status, 404);
  } finally {
    await ctx.close();
  }
});

test('rejects empty task text', async () => {
  const ctx = await startServer();
  try {
    const res = await fetch(`${ctx.base}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' })
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test('todos survive a server restart', async () => {
  const ctx = await startServer();
  let reopened;
  try {
    await fetch(`${ctx.base}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Persisted task' })
    });
    await new Promise((r) => setTimeout(r, 50));

    const store = createStore(ctx.dataFile);
    await store.load();
    const todos = await store.list();
    assert.equal(todos.length, 1);
    assert.equal(todos[0].text, 'Persisted task');
    reopened = store;
  } finally {
    assert.ok(reopened);
    await ctx.close();
  }
});
