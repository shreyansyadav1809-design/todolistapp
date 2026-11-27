import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Tiny JSON-file backed store for to-do items.
 * Keeps writes atomic (tmp file + rename) and serialized so concurrent
 * requests cannot interleave and corrupt the file.
 */
export function createStore(dataFile) {
  let todos = [];
  let queue = Promise.resolve();

  async function load() {
    try {
      const raw = await fsp.readFile(dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      todos = Array.isArray(parsed?.todos) ? parsed.todos : [];
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.error('[store] could not read todo data:', err.message);
      }
      todos = [];
    }
    return todos;
  }

  function persist() {
    const snapshot = JSON.stringify({ todos }, null, 2);
    queue = queue.then(async () => {
      await fsp.mkdir(path.dirname(dataFile), { recursive: true });
      const tmp = `${dataFile}.${process.pid}.tmp`;
      await fsp.writeFile(tmp, snapshot, 'utf8');
      await fsp.rename(tmp, dataFile);
    }).catch((err) => {
      console.error('[store] could not save todo data:', err.message);
    });
    return queue;
  }

  return {
    load,

    async list() {
      return todos.map((t) => ({ ...t }));
    },

    async add(text) {
      const now = new Date().toISOString();
      const todo = {
        id: crypto.randomUUID(),
        text,
        done: false,
        createdAt: now,
        updatedAt: now
      };
      todos.unshift(todo);
      await persist();
      return { ...todo };
    },

    async update(id, patch) {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return null;
      if (typeof patch.text === 'string') todo.text = patch.text;
      if (typeof patch.done === 'boolean') todo.done = patch.done;
      todo.updatedAt = new Date().toISOString();
      await persist();
      return { ...todo };
    },

    async remove(id) {
      const index = todos.findIndex((t) => t.id === id);
      if (index === -1) return false;
      todos.splice(index, 1);
      await persist();
      return true;
    },

    async clearCompleted() {
      const before = todos.length;
      todos = todos.filter((t) => !t.done);
      const removed = before - todos.length;
      if (removed > 0) await persist();
      return removed;
    }
  };
}
