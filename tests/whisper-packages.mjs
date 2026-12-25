import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// Exercise the real package selection without invoking any package manager.
const installer = fs.readFileSync(new URL('../install.sh', import.meta.url), 'utf8');
const selection = installer.slice(installer.indexOf('  PKGS=('), installer.indexOf('  MISSING=()'));
for (const binary of ['', 'whisper-cli', 'whisper-server', 'whisper-cpp']) {
  for (const available of [false, true]) {
    const result = spawnSync('bash', ['-c', `
      set -euo pipefail
      have() { [[ "$1" == "$TEST_BINARY" ]]; }
      pacman() { [[ "$*" == '-Si whisper-cpp' ]] && [[ "$TEST_AVAILABLE" == true ]]; }
      warn() { echo "$*"; }
      uname() { echo aarch64; }
      ${selection}
      printf 'PACKAGES:%s\\n' "\${PKGS[*]}"
    `], { encoding: 'utf8', env: { ...process.env, TEST_BINARY: binary, TEST_AVAILABLE: String(available) } });
    assert.equal(result.status, 0, result.stderr);
    const packages = result.stdout.split('PACKAGES:')[1].trim().split(' ');
    assert.equal(packages.includes('whisper-cpp'), !binary && available);
    assert.ok(packages.includes('ffmpeg'));
    assert.equal(result.stdout.includes('unavailable in your configured repositories'), !binary && !available);
  }
}
console.log('PASS: Whisper package selection handles ARM repository gaps and existing executables.');
