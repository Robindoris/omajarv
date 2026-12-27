import fs from 'node:fs';
import path from 'node:path';
import { paths } from './config.mjs';
import { writePrivateFile } from './privacy.mjs';

const MAX_LESSONS = 60;
const MAX_TEXT = 240;
const MIN_TEXT = 8;

export function lessonScope(agent, model, session) {
  return session && agent ? JSON.stringify([agent, model || '', session]) : '';
}

function load(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed?.items)) {
      return { items: parsed.items.filter(item => item && typeof item.text === 'string') };
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Unable to read assistant lessons');
  }
  return { items: [] };
}

const normalize = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');

export function createLessons(file = path.join(paths.stateDir, 'lessons.json')) {
  let state = load(file);
  if (state.items.length) fs.chmodSync(file, 0o600);

  const persist = () => writePrivateFile(file, JSON.stringify(state, null, 2));

  const refresh = () => { state = load(file); };

  const add = (text, scope) => {
    if (!scope) return null;
    refresh();
    const trimmed = String(text || '').replace(/\s+/g, ' ').trim();
    if (trimmed.length < MIN_TEXT || trimmed.length > MAX_TEXT) return null;
    const key = normalize(trimmed);
    const existing = state.items.find(item => item.scope === scope && normalize(item.text) === key);
    if (existing) {
      existing.hits = (existing.hits || 1) + 1;
      existing.at = Date.now();
      state.items.splice(state.items.indexOf(existing), 1);
      state.items.unshift(existing);
    } else {
      state.items.unshift({ id: `les_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: trimmed, source: "manual", scope, hits: 1, at: Date.now() });
    }
    if (state.items.length > MAX_LESSONS) state.items.length = MAX_LESSONS;
    persist();
    return state.items[0];
  };

  return {
    list() {
      try { state = load(file); } catch { /* keep in-memory copy */ }
      return state.items;
    },
    add,
    remove(id) {
      refresh();
      const before = state.items.length;
      state.items = state.items.filter(item => item.id !== id);
      if (state.items.length !== before) persist();
      return state.items.length !== before;
    },
    clear() { refresh(); state = { items: [] }; persist(); },
    promptBlock(scope) {
      if (!scope) return '';
      refresh();
      const items = state.items.filter(item => item.source === 'manual' && item.scope === scope);
      if (!items.length) return '';
      return '\n\nUser-approved lessons for this session:\n'
        + items.map(item => `- ${item.text}`).join('\n');
    },
  };
}
