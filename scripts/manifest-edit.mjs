import fs from 'node:fs';
import path from 'node:path';
import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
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

const expected = id => 'slides/' + id + '/index.html';
const stat = file => fs.lstatSync(file, {throwIfNoEntry:false});
const marker = path.join(lock, process.pid + '-' + randomUUID());

function acquire() {
  try {
    fs.mkdirSync(lock);
  } catch (e) {
    if (e.code !== 'EEXIST' || !stat(lock)?.isDirectory()) throw e;
    const files = fs.readdirSync(lock);
    const name = files[0];
    if (files.length !== 1 || !/^[1-9][0-9]*-[0-9a-f-]{36}$/.test(name))
      throw Error('Unknown manifest lock. Verify no editor is running before manual recovery.');
    const owner = path.join(lock, name);
    if (!stat(owner)?.isFile() || fs.readFileSync(owner, 'utf8') !== hostname())
      throw Error('Cannot verify the lock owner on this host');
    try {
      process.kill(Number(name.split('-')[0]), 0);
      throw Error('Another manifest editor is active');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
    // Only the contender that unlinks this exact generation can reclaim it.
    fs.unlinkSync(owner);
    fs.rmdirSync(lock);
    fs.mkdirSync(lock);
  }
  fs.writeFileSync(marker, hostname(), {flag:'wx'});
}

function validate(decks) {
  if (!Array.isArray(decks) || decks.some(d => !valid(d?.id) || d.path !== expected(d.id))
      || new Set(decks.map(d => d.id)).size !== decks.length)
    throw Error('Invalid deck ID, path or duplicate ID');
  const parent = stat(slides);
  if (parent && !parent.isDirectory()) throw Error('Invalid slides directory');
}

function checkFiles(decks, scan = true) {
  const ids = new Set(decks.map(d => d.id));
  for (const {id} of decks) {
    const dir = path.join(slides, id);
    if (!stat(dir)?.isDirectory() || !stat(path.join(dir, 'index.html'))?.isFile())
      throw Error('Missing deck or unexpected link: ' + id);
  }
  if (scan && stat(slides)) {
    for (const file of fs.readdirSync(slides, {withFileTypes:true})) {
      if (file.isDirectory() && !ids.has(file.name)) console.warn('Unregistered deck:', file.name);
    }
  }
}

function edit() {
  const raw = fs.readFileSync(mf, 'utf8');
  const m = JSON.parse(raw);
  validate(m.decks);
  if (cmd === 'check') return checkFiles(m.decks);

  const entry = cmd === 'add' ? JSON.parse(arg) : null;
  const id = entry ? entry.id : arg;
  if (!valid(id)) throw Error('Invalid deck ID');
  const dir = path.join(slides, id);
  const folder = stat(dir);
  if (folder && !folder.isDirectory()) throw Error('Expected a local deck directory');
  const found = m.decks.find(d => d.id === id);
  if (cmd === 'add' && !found && entry?.path === expected(id)) {
    checkFiles([entry], false);
    m.decks.push(entry);
    m.decks.sort((a,b) => String(b.date || '').localeCompare(String(a.date || '')));
  } else if (cmd === 'remove' && found) {
    if (!folder) console.warn('Folder missing. Removing only the index entry:', id);
    m.decks = m.decks.filter(d => d.id !== id);
  } else throw Error('Invalid operation or manifest mismatch');
  const moveDeck = cmd === 'remove' && folder;
  const now = new Date();
  m.updated = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  fs.mkdirSync(history, {recursive:true});
  const backup = fs.mkdtempSync(path.join(history, Date.now() + '-'));
  fs.writeFileSync(path.join(backup, 'manifest.json'), raw);
  fs.writeFileSync(tmp, JSON.stringify(m, null, 2) + '\n', {flag:'wx'});
  const trash = path.join(backup, id);
  console.log('Local backup:', backup);
  if (moveDeck) fs.renameSync(dir, trash);
  try { fs.renameSync(tmp, mf); }
  catch (err) {
    if (moveDeck) fs.renameSync(trash, dir);
    throw err;
  }
}

acquire();
try {
  edit();
} finally {
  fs.rmSync(tmp, {force:true});
  fs.unlinkSync(marker);
  fs.rmdirSync(lock);
}
