/**
 * tests/assets/test-asset-staging.mjs
 * Unit tests verifying self-hosted runtime asset staging.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { stageAssets } from '../../scripts/stage-webawesome-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tmpStageDir = path.resolve(__dirname, '../../_build/test-staging');

test('Stages Web Awesome dist-cdn, Font Awesome, and SoftCloud assets', () => {
  if (fs.existsSync(tmpStageDir)) {
    fs.rmSync(tmpStageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  const { destRoot, stagedCount, chunkStats } = stageAssets(tmpStageDir);
  assert.equal(destRoot, tmpStageDir);
  assert.equal(stagedCount, 15);
  assert.deepEqual(fs.readFileSync(path.join(destRoot, 'vendor/alpine/csp.mjs')),
    fs.readFileSync(path.resolve(__dirname, '../../node_modules/@alpinejs/csp/dist/module.esm.min.js')));
  assert.equal(chunkStats.initialCount, 396);
  assert.equal(chunkStats.finalCount, 135);
  assert.equal(chunkStats.eliminatedCount, 261);

  // Verify empty chunks and unused React wrapper directory were pruned
  assert.ok(!fs.existsSync(path.join(tmpStageDir, 'vendor/webawesome/react')));
  for (const emptyChunk of [
    'chunk.D5YFE5NT.js',
    'chunk.KBS6YHTA.js',
    'chunk.MEATLWHD.js',
    'chunk.N2TXQSKF.js',
  ]) {
    assert.ok(!fs.existsSync(path.join(tmpStageDir, 'vendor/webawesome/chunks', emptyChunk)));
  }

  // Verify merged target chunks exist
  for (const mergedChunk of [
    'chunk.JHZRD2LV.js', // bootstrap core
    'chunk.26QE47KB.js', // merged events
    'chunk.LBLI4KS5.js', // merged shared styles
    'chunk.QVJVDGCX.js', // merged core SSR components + styles
  ]) {
    assert.ok(fs.existsSync(path.join(tmpStageDir, 'vendor/webawesome/chunks', mergedChunk)));
  }

  const filesToCheck = [
    'vendor/webawesome/webawesome.ssr-loader.js',
    'vendor/webawesome/styles/webawesome.css',
    'vendor/fontawesome/css/all.min.css',
    'vendor/fontawesome/webfonts/fa-solid-900.woff2',
    'vendor/fontawesome/svgs/solid/rocket.svg',
    'vendor/fontawesome/svgs/brands/github.svg',
    'vendor/fontawesome/svgs/regular/circle-check.svg',
    'static/softcloud.css',
    'static/shell-tokens.css',
    'static/account.css',
    'static/calendar.css',
    'static/softcloud-account-config.json',
    'static/softcloud-theme.js',
    'static/softcloud-theme-init.js',
    'static/softcloud-webawesome.mjs',
  ];

  for (const rel of filesToCheck) {
    const p = path.join(tmpStageDir, rel);
    assert.ok(fs.existsSync(p), `Missing staged file: ${rel}`);
    assert.ok(fs.statSync(p).size > 0, `Staged file is empty: ${rel}`);
  }

  // Cleanup
  fs.rmSync(tmpStageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});
