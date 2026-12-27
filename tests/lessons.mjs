import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLessons, lessonScope } from '../server/lib/lessons.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-'));
try {
  const file = path.join(dir, 'lessons.json');
  fs.writeFileSync(file, JSON.stringify({items:[{text:'Legacy correction', source:'correction'}]}));
  const lessons = createLessons(file);
  const scope = lessonScope('opencode', 'provider/model', 'one');
  assert.equal(lessons.promptBlock(scope), '');
  assert.equal(lessons.add('No active session', lessonScope('codex', '', '')), null);
  const saved = lessons.add('Use short answers', scope);
  assert.match(createLessons(file).promptBlock(scope), /Use short answers/);
  assert.doesNotMatch(lessons.promptBlock(scope), /Legacy/);
  for (const other of ['', lessonScope('opencode', 'provider/model', 'two'),
    lessonScope('opencode', 'other/model', 'one'), lessonScope('codex', 'provider/model', 'one')]) {
    assert.equal(lessons.promptBlock(other), '');
  }
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.ok(lessons.remove(saved.id));
  assert.equal(lessons.promptBlock(scope), '');
} finally {
  fs.rmSync(dir, {recursive:true, force:true});
}
