import { useEffect, useMemo, useRef, useState } from 'react';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' }
];

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

export default function App() {
  const [todos, setTodos] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const inputRef = useRef(null);
  const editRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    api('/api/todos')
      .then((data) => {
        if (cancelled) return;
        setTodos(data.todos || []);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (editingId && editRef.current) {
      editRef.current.focus();
      editRef.current.select();
    }
  }, [editingId]);

  const counts = useMemo(() => {
    const total = todos.length;
    const completed = todos.filter((t) => t.done).length;
    return { total, completed, active: total - completed };
  }, [todos]);

  const visible = useMemo(() => {
    if (filter === 'active') return todos.filter((t) => !t.done);
    if (filter === 'completed') return todos.filter((t) => t.done);
    return todos;
  }, [todos, filter]);

  async function addTodo(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/todos', {
        method: 'POST',
        body: JSON.stringify({ text })
      });
      setTodos((prev) => [data.todo, ...prev]);
      setDraft('');
      setFilter('all');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function toggleTodo(todo) {
    setError('');
    const nextDone = !todo.done;
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, done: nextDone } : t)));
    try {
      await api(`/api/todos/${todo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ done: nextDone })
      });
    } catch (err) {
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, done: todo.done } : t)));
      setError(err.message);
    }
  }

  function startEdit(todo) {
    setEditingId(todo.id);
    setEditDraft(todo.text);
  }

  async function commitEdit(todo) {
    const text = editDraft.trim();
    setEditingId(null);
    if (!text || text === todo.text) return;
    setError('');
    const previous = todo.text;
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, text } : t)));
    try {
      await api(`/api/todos/${todo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ text })
      });
    } catch (err) {
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, text: previous } : t)));
      setError(err.message);
    }
  }

  async function deleteTodo(todo) {
    setError('');
    setTodos((prev) => prev.filter((t) => t.id !== todo.id));
    try {
      await api(`/api/todos/${todo.id}`, { method: 'DELETE' });
    } catch (err) {
      setTodos((prev) => [todo, ...prev]);
      setError(err.message);
    }
  }

  async function clearCompleted() {
    setError('');
    const removed = todos.filter((t) => t.done);
    setTodos((prev) => prev.filter((t) => !t.done));
    try {
      await api('/api/todos/clear-completed', { method: 'POST' });
    } catch (err) {
      setTodos((prev) => [...prev, ...removed]);
      setError(err.message);
    }
  }

  return (
    <main className="shell">
      <section className="card">
        <header className="card-head">
          <div>
            <h1>My To-Do List</h1>
            <p className="subtitle">
              {status === 'loading'
                ? 'Loading your tasks…'
                : counts.total === 0
                  ? 'Nothing here yet — add your first task.'
                  : `${counts.active} active · ${counts.completed} done`}
            </p>
          </div>
          <span className="badge" aria-label={`${counts.active} tasks remaining`}>
            {counts.active}
          </span>
        </header>

        <form className="add-form" onSubmit={addTodo}>
          <label className="sr-only" htmlFor="new-todo">
            New task
          </label>
          <input
            id="new-todo"
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="What needs to be done?"
            maxLength={500}
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="btn-primary" disabled={busy || !draft.trim()}>
            Add
          </button>
        </form>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}

        <nav className="filters" aria-label="Filter tasks">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={filter === f.id ? 'chip active' : 'chip'}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </nav>

        <ul className="todo-list">
          {status === 'loading' ? (
            <li className="empty">Loading…</li>
          ) : visible.length === 0 ? (
            <li className="empty">
              {filter === 'completed'
                ? 'No completed tasks yet.'
                : filter === 'active'
                  ? 'No active tasks — nice work!'
                  : 'Your list is empty. Add a task above.'}
            </li>
          ) : (
            visible.map((todo) => (
              <li key={todo.id} className={todo.done ? 'todo done' : 'todo'}>
                <input
                  type="checkbox"
                  className="check"
                  checked={todo.done}
                  onChange={() => toggleTodo(todo)}
                  aria-label={todo.done ? `Mark "${todo.text}" as active` : `Complete "${todo.text}"`}
                />

                {editingId === todo.id ? (
                  <input
                    ref={editRef}
                    className="edit-input"
                    value={editDraft}
                    maxLength={500}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={() => commitEdit(todo)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitEdit(todo);
                      } else if (e.key === 'Escape') {
                        setEditingId(null);
                      }
                    }}
                    aria-label="Edit task"
                  />
                ) : (
                  <span
                    className="text"
                    onDoubleClick={() => startEdit(todo)}
                    title="Double-click to edit"
                  >
                    {todo.text}
                  </span>
                )}

                <div className="row-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => startEdit(todo)}
                    aria-label={`Edit "${todo.text}"`}
                    title="Edit"
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => deleteTodo(todo)}
                    aria-label={`Delete "${todo.text}"`}
                    title="Delete"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>

        <footer className="card-foot">
          <span>
            {counts.total} {counts.total === 1 ? 'task' : 'tasks'} total
          </span>
          <button
            type="button"
            className="link-btn"
            onClick={clearCompleted}
            disabled={counts.completed === 0}
          >
            Clear completed
          </button>
        </footer>
      </section>
      <p className="hint">Double-click a task to rename it. Everything is saved to the server.</p>
    </main>
  );
}
