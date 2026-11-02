import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { build as arturia } from '../addons/arturia/build.mjs';
import { build as lavinia } from '../addons/lavinia/build.mjs';
import { build as zumama } from '../addons/zumama/build.mjs';

const repo = path.resolve(import.meta.dirname, '..');
const shell = process.env.SP_POSIX_SHELL || (process.platform === 'win32' ? null : '/bin/sh');
const launcher = fs.readFileSync(path.join(repo, 'install-linux.sh'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Git Bash sometimes retains POSIX paths when an argument includes shell metacharacters.
const native = p => path.normalize(process.platform === 'win32'
  ? p.replace(/^\/([a-z])\//i, (_, drive) => drive.toUpperCase() + ':/') : p);
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
function fixture(t) {
  fs.mkdirSync(path.join(repo, '.cache'), { recursive: true });
  const temp = fs.mkdtempSync(path.join(repo, '.cache/linux-launcher-'));
  t.after(() => { assert.ok(path.resolve(temp).startsWith(path.join(repo, '.cache') + path.sep)); fs.rmSync(temp, { recursive: true, force: true }); });
  const game = path.join(temp, "game 游戏 ' $&"), bundle = path.join(temp, 'AI bundle 中文');
  for (const name of ['server/match/bot.js', 'shared/protocol.js', 'package.json']) write(path.join(game, name), '{}');
  write(path.join(bundle, 'install-linux.sh'), launcher);
  write(path.join(bundle, 'addon.json'), '{}');
  write(path.join(bundle, 'install.mjs'), `console.log(JSON.stringify({args:process.argv.slice(2),entry:process.argv[1]}));process.exit(Number(process.env.TEST_INSTALLER_EXIT||0));\n`);
  const run = (args = [], env = {}) => spawnSync(shell, [path.join(bundle, 'install-linux.sh'), ...args], {
    cwd: temp, encoding: 'utf8', env: { ...process.env, NODE_BIN: process.execPath, ...env },
  });
  return { temp, game, bundle, run };
}
function result(p) {
  assert.equal(p.status, 0, p.stderr || p.error?.message);
  return JSON.parse(p.stdout.trim().split(/\r?\n/).at(-1));
}

test('POSIX launcher preserves quoted paths and dispatches every mode from any working directory', { skip: !shell }, t => {
  const f = fixture(t);
  for (const mode of ['install', 'check', 'uninstall']) {
    const got = result(f.run(['--game', f.game, '--mode', mode]));
    assert.equal(got.args[0], mode); assert.equal(native(got.args[1]), f.game);
    assert.equal(native(got.entry), path.join(f.bundle, 'install.mjs'));
  }
  assert.equal(f.run(['--game', f.game], { TEST_INSTALLER_EXIT: '17' }).status, 17);
});

test('POSIX launcher finds adjacent app directories and rejects explicit invalid paths', { skip: !shell }, t => {
  const f = fixture(t), wrapper = path.join(f.temp, 'portable');
  fs.mkdirSync(wrapper);
  fs.renameSync(f.game, path.join(wrapper, 'app'));
  fs.renameSync(f.bundle, path.join(wrapper, 'AI bundle'));
  const run = args => spawnSync(shell, [path.join(wrapper, 'AI bundle/install-linux.sh'), ...args], {
    cwd: f.temp, encoding: 'utf8', env: { ...process.env, NODE_BIN: process.execPath },
  });
  for (const args of [[], ['--game', wrapper]]) {
    const got = result(run(args)); assert.equal(got.args[0], 'install');
    assert.equal(native(got.args[1]), path.join(wrapper, 'app'));
  }
  const invalid = run(['--game', path.join(f.temp, 'missing')]);
  assert.equal(invalid.status, 1); assert.match(invalid.stderr, /Game not found/);
});

test('POSIX launcher validates arguments and Node before invoking the installer', { skip: !shell }, t => {
  const f = fixture(t);
  for (const args of [['--mode', 'invalid'], ['--game'], ['--game', ''], ['--unknown'], ['--addon', 'other']]) {
    const p = f.run(args); assert.equal(p.status, 1); assert.doesNotMatch(p.stdout, /"args"/);
  }
  const invalidNode = f.run(['--game', f.game], { NODE_BIN: path.join(f.temp, 'missing node') });
  assert.equal(invalidNode.status, 1); assert.match(invalidNode.stderr, /Node.js 22/);
  const oldNode = path.join(f.temp, 'old-node'); write(oldNode, '#!/bin/sh\nexit 1\n'); fs.chmodSync(oldNode, 0o755);
  assert.equal(f.run(['--game', f.game], { NODE_BIN: oldNode }).status, 1);
  const help = f.run(['--help'], { NODE_BIN: 'missing' });
  assert.equal(help.status, 0); assert.match(help.stdout, /Usage:/);
});

test('POSIX source launcher selects each AI explicitly', { skip: !shell }, t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.bundle, 'addon.json'));
  write(path.join(f.bundle, 'catalog.json'), '{}');
  for (const id of ['arturia', 'lavinia', 'zumama']) {
    write(path.join(f.bundle, 'addons', id, 'install.mjs'), fs.readFileSync(path.join(f.bundle, 'install.mjs')));
    const got = result(f.run(['--addon', id, '--game', f.game]));
    assert.equal(native(got.entry), path.join(f.bundle, 'addons', id, 'install.mjs'));
  }
  assert.match(f.run(['--game', f.game]).stderr, /choose --addon/);
});

for (const [id, build] of Object.entries({ arturia, lavinia, zumama })) {
  test(`${id} includes the Linux launcher while preserving the previous published policy and bundle`, t => {
    const { temp } = fixture(t);
    const current = path.join(temp, 'current'), previous = path.join(temp, 'previous');
    const old = { arturia:'0.3.0', lavinia:'0.3.0', zumama:'0.2.0' }[id];
    build(current); build(previous, { version:old, manifest:`releases/${id}-v${old}.json` });
    const meta = JSON.parse(fs.readFileSync(path.join(current, 'addon.json')));
    const frozen = JSON.parse(fs.readFileSync(path.join(previous, 'addon.json')));
    assert.equal(meta.portableFiles['install-linux.sh'], sha(launcher));
    assert.deepEqual(fs.readFileSync(path.join(current, 'install-linux.sh')), launcher);
    assert.deepEqual(meta.files, frozen.files); assert.deepEqual(meta.sources, frozen.sources);
    assert.equal(meta.policy, frozen.policy);
    assert.deepEqual(meta.sharedRuntime, frozen.sharedRuntime); assert.deepEqual(meta.benchmark, frozen.benchmark);
    assert.equal(fs.existsSync(path.join(previous, 'install-linux.sh')), false);
    assert.deepEqual(frozen, JSON.parse(fs.readFileSync(path.join(repo, `releases/${id}-v${old}.json`))));
  });
}
