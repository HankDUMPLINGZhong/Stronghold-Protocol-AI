import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { build as arturia } from '../../addons/arturia/build.mjs';
import { build as lavinia } from '../../addons/lavinia/build.mjs';
import { build as zumama } from '../../addons/zumama/build.mjs';

const repo = path.resolve(import.meta.dirname, '../..');
const source = process.env.SP_GAME_REPO;
const shell = process.env.SP_POSIX_SHELL || (process.platform === 'win32' ? null : '/bin/sh');
const ref = process.env.ARTURIA_TEST_REF || 'f07b8965061bbc311ad7aa815879b09264a1e47d';
const builders = { arturia, lavinia, zumama };
const json = p => JSON.parse(fs.readFileSync(p));
const sha = b => createHash('sha256').update(b).digest('hex');
test('Linux launcher independently upgrades all three previous releases with peers and restores the host', {
  skip: !source || !shell, timeout: 900000,
}, t => {
  fs.mkdirSync(path.join(repo, '.cache'), { recursive: true });
  const temp = fs.mkdtempSync(path.join(repo, '.cache/linux-host-'));
  t.after(() => { assert.ok(path.resolve(temp).startsWith(path.join(repo, '.cache') + path.sep)); fs.rmSync(temp, { recursive: true, force: true }); });
  const game = path.join(temp, 'portable 游戏/app'); fs.mkdirSync(game, { recursive: true });
  const archive = path.join(temp, 'host.tar');
  execFileSync('git', ['archive', '--output', archive, ref], { cwd: source });
  execFileSync('tar', ['-xf', archive, '-C', game]);
  const bundles = {}, originals = new Map();
  function bundle(id, release, name = id) {
    const folder = path.join(temp, 'AI ' + name); builders[id](folder, release);
    fs.copyFileSync(path.join(repo, 'install-linux.sh'), path.join(folder, 'install-linux.sh'));
    bundles[name] = folder;
  }
  for (const id of Object.keys(builders)) bundle(id);
  const previous = { arturia:'0.3.0', lavinia:'0.3.0', zumama:'0.2.0' };
  for (const [id, version] of Object.entries(previous))
    bundle(id, { version, manifest:`releases/${id}-v${version}.json` }, 'previous-' + id);
  const run = (id, mode) => {
    const p = spawnSync(shell, [path.join(bundles[id], 'install-linux.sh'), '--game', path.dirname(game), '--mode', mode], {
      cwd: temp, encoding: 'utf8', env: { ...process.env, NODE_BIN: process.execPath }, timeout: 300000,
    });
    assert.equal(p.status, 0, p.stdout + '\n' + (p.stderr || p.error?.message));
    t.diagnostic(`${id}: ${mode} completed`);
    return JSON.parse(p.stdout.slice(p.stdout.indexOf('{')));
  };
  const statePath = path.join(game, '.ai-addons/install.json');
  const remember = () => { for (const [p, value] of Object.entries(json(statePath).base)) {
    if (!originals.has(p)) originals.set(p, value);
  } };
  assert.equal(run('previous-arturia', 'check').compatible, true);
  assert.equal(fs.existsSync(statePath), false);
  for (const id of Object.keys(previous)) { run('previous-' + id, 'install'); remember(); }
  for (const id of ['arturia', 'zumama', 'lavinia']) {
    const before = json(statePath);
    const peerPaths = Object.keys(before.files).filter(p => Object.keys(previous).filter(peer => peer !== id).some(peer =>
      p.startsWith(before.plugins['ai-' + peer].meta.bridgeMount || 'server/match/aiAddons/' + peer)));
    const peers = Object.fromEntries(peerPaths.map(p => [p, sha(fs.readFileSync(path.join(game, p)))]));
    assert.equal(run(id, 'install').upgradedFrom, previous[id]); remember();
    for (const [p, hash] of Object.entries(peers)) assert.equal(sha(fs.readFileSync(path.join(game, p))), hash, p);
    assert.ok(fs.existsSync(path.join(game, 'addons', id, 'install-linux.sh')));
  }
  const state = fs.readFileSync(statePath);
  assert.equal(run('arturia', 'check').compatible, true);
  assert.deepEqual(fs.readFileSync(statePath), state);
  assert.equal(run('arturia', 'install').alreadyInstalled, true);
  for (const id of ['lavinia', 'arturia', 'zumama']) run(id, 'uninstall');
  assert.equal(fs.existsSync(statePath), false);
  for (const [p, value] of originals) {
    const target = path.join(game, p);
    if (value == null) assert.equal(fs.existsSync(target), false, p);
    else assert.deepEqual(fs.readFileSync(target), Buffer.from(value, 'base64'), p);
  }
});
