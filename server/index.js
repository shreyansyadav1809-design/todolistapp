import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const dataFile = process.env.DATA_FILE || path.join(rootDir, 'data', 'todos.json');
const port = Number(process.env.PORT) || 3000;

const store = createStore(dataFile);
await store.load();

const app = createApp({ store, distDir });
app.listen(port, '0.0.0.0', () => {
  console.log(`To-do app listening on http://0.0.0.0:${port}`);
  console.log(`Data file: ${dataFile}`);
});
