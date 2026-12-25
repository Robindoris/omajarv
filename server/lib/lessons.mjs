// Self-improvement loop: durable lessons the assistant learns about this
// household, injected into every agent prompt. Two teachers:
//   1. Corrections spotted in user messages ("no, use X", "never do Y").
//   2. Failures observed after agent runs, so the same mistake is not repeated.
// Lessons live in the private state directory and are editable via the API.
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './config.mjs';
import { writePrivateFile } from './privacy.mjs';

const MAX_LESSONS = 60;
const MAX_TEXT = 240;
const MIN_TEXT = 8;

const CORRECTION = /\b(no[,!.]|nope|don'?t|do not|never|actually|instead|not that|wrong|you should|you must|you always|from now on|next time|i prefer|stop doing|use [a-z0-9-]+ instead)\b/i;
const VOICE_CHECK = /^\s*(test(ing)?|can you hear me|hello\??|jarvis\??|are you (there|listening))\s*$/i;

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

export function createLessons() {
  const file = path.join(paths.stateDir, 'lessons.json');
  let state = load(file);
  if (state.items.length) fs.chmodSync(file, 0o600);

  const persist = () => writePrivateFile(file, JSON.stringify(state, null, 2));

  // Mirror the personality module: agents and seeded files may update the
  // private state file out-of-band, so reload before mutating.
  const refresh = () => { state = load(file); };
  fs.watchFile(file, { interval: 2000 }, () => { try { refresh(); } catch { /* keep last good state */ } });

  const add = (text, source) => {
    refresh();
    const trimmed = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    if (trimmed.length < MIN_TEXT) return null;
    const key = normalize(trimmed);
    const existing = state.items.find(item => normalize(item.text) === key);
    if (existing) {
      existing.hits = (existing.hits || 1) + 1;
      existing.at = Date.now();
      state.items.splice(state.items.indexOf(existing), 1);
      state.items.unshift(existing);
    } else {
      state.items.unshift({ id: `les_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: trimmed, source, hits: 1, at: Date.now() });
    }
    if (state.items.length > MAX_LESSONS) state.items.length = MAX_LESSONS;
    persist();
    return state.items[0];
  };

  const sentences = text => String(text || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map(part => part.trim())
    .filter(Boolean);

  return {
    list() {
      try { state = load(file); } catch { /* keep in-memory copy */ }
      return state.items;
    },
    add,
    remove(id) {
      refresh();      const before = state.items.length;
      state.items = state.items.filter(item => item.id !== id);
      if (state.items.length !== before) persist();
      return state.items.length !== before;
    },
    clear() { refresh(); state = { items: [] }; persist(); },
    // Tier 3: capture corrections from ordinary conversation. Only sentences
    // that actually carry a correction cue are kept; questions are ignored.
    learnFromUserText(text) {
      const learned = [];
      for (const sentence of sentences(text)) {
        if (sentence.endsWith('?') || VOICE_CHECK.test(sentence)) continue;
        if (!CORRECTION.test(sentence)) continue;
        const lesson = add(`User correction: ${sentence}`, 'correction');
        if (lesson) learned.push(lesson);
      }
      return learned;
    },
    // Tier 2: remember how requests failed, so the next attempt knows.
    learnFailure(message) {
      return add(`Failure lesson: when a request fails with "${String(message || '').slice(0, 120)}", check that cause before retrying the same approach.`, 'failure');
    },
    promptBlock() {
      const items = this.list();
      if (!items.length) return '';
      return '\n\nLearned lessons from previous interactions (apply these; never repeat a listed mistake):\n'
        + items.map(item => `- ${item.text}`).join('\n');
    },
  };
}
