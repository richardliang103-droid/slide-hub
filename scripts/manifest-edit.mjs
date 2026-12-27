import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mf = path.join(root, 'manifest.json');
const slides = path.join(root, 'slides');
const [cmd, arg] = process.argv.slice(2);
const valid = id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id);
const lock = mf + '.lock';
const tmp = mf + '.' + process.pid + '.tmp';
const gitDir = path.join(root, '.git');
const store = fs.statSync(gitDir).isDirectory() ? gitDir :
  path.resolve(root, fs.readFileSync(gitDir, 'utf8').trim().replace(/^gitdir: /, ''));
const history = path.join(store, 'slide-history');

fs.mkdirSync(lock);
try {
  const raw = fs.readFileSync(mf, 'utf8');
  const m = JSON.parse(raw);
  if (!Array.isArray(m.decks) || m.decks.some(d => !valid(d.id)) ||
      new Set(m.decks.map(d => d.id)).size !== m.decks.length)
    throw Error('Invalid or duplicate deck IDs');
  const entry = cmd === 'add' ? JSON.parse(arg) : null;
  const id = entry ? entry.id : arg;
  if (!valid(id)) throw Error('Invalid deck ID');
  const dir = path.join(slides, id);
  if (!fs.lstatSync(slides).isDirectory() || !fs.lstatSync(dir).isDirectory())
    throw Error('Expected local directories');
  const found = m.decks.find(d => d.id === id);
  if (cmd === 'add' && !found && fs.existsSync(path.join(dir, 'index.html'))) {
    m.decks.push(entry);
    m.decks.sort((a,b) => String(b.date || '').localeCompare(String(a.date || '')));
  } else if (cmd === 'remove' && found && found.path === 'slides/' + id + '/index.html') {
    m.decks = m.decks.filter(d => d.id !== id);
  } else throw Error('Invalid operation or manifest mismatch');
  const now = new Date();
  m.updated = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  fs.mkdirSync(history, {recursive:true});
  const backup = fs.mkdtempSync(path.join(history, Date.now() + '-'));
  fs.writeFileSync(path.join(backup, 'manifest.json'), raw);
  fs.writeFileSync(tmp, JSON.stringify(m, null, 2) + '\n', {flag:'wx'});
  const trash = path.join(backup, id);
  console.log('Local backup:', backup);
  if (cmd === 'remove') fs.renameSync(dir, trash);
  try { fs.renameSync(tmp, mf); }
  catch (err) {
    if (cmd === 'remove') fs.renameSync(trash, dir);
    throw err;
  }
} finally {
  fs.rmSync(tmp, {force:true});
  fs.rmdirSync(lock);
}
