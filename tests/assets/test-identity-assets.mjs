/**
 * tests/assets/test-identity-assets.mjs
 * Verifies versioned rc.4 identity asset staging and safe DOM construction in identity-lab.mjs.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { stageAssets } from '../../scripts/stage-webawesome-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const tmpStageDir = path.resolve(rootDir, '_build/test-identity-staging');

test('Stages rc.4 identity assets cleanly under /static/identity/rc.4/', () => {
  if (fs.existsSync(tmpStageDir)) {
    fs.rmSync(tmpStageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }

  stageAssets(tmpStageDir);

  const requiredStaged = [
    'static/identity/rc.4/manifest.json',
    'static/identity/rc.4/checksums.sha256',
    'static/identity/rc.4/canonical-geometry.json',
    'static/identity/rc.4/grammar.json',
    'static/identity/rc.4/tokens.json',
    'static/identity/rc.4/typography.json',
    'static/identity/rc.4/brand-map.json',
    'static/identity/rc.4/identity-system.css',
    'static/identity/rc.4/typography.css',
    'static/identity/rc.4/svg/pinwheel.svg',
    'static/identity/rc.4/svg/asterisk.svg',
    'static/identity/rc.4/svg/triskelion.svg',
    'static/identity/rc.4/svg/path.svg',
    'static/identity/rc.4/svg/junction.svg',
    'static/identity/rc.4/svg/junction-hc.svg',
    'static/identity/rc.4/svg/cross.svg',
    'static/identity/rc.4/graphics/dark/junction/pattern/architecture.svg',
    'static/identity/rc.4/graphics/light/pinwheel/pattern/lattice.svg',
    'static/identity/rc.4/docs/grammar-specimen.html',
  ];

  for (const rel of requiredStaged) {
    const p = path.join(tmpStageDir, rel);
    assert.ok(fs.existsSync(p), `Missing staged identity asset: ${rel}`);
    assert.ok(fs.statSync(p).size > 0, `Empty staged identity asset: ${rel}`);
  }

  fs.rmSync(tmpStageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

test('identity-lab and identity-showcase widgets use safe DOM/SVG constructors without innerHTML or external links', () => {
  for (const widgetFile of ['widgets/identity-lab.mjs', 'widgets/identity-showcase.mjs']) {
    const src = fs.readFileSync(path.join(rootDir, widgetFile), 'utf8');
    assert.ok(!src.includes('innerHTML'), `${widgetFile} must not use innerHTML`);
    assert.ok(!src.includes('outerHTML'), `${widgetFile} must not use outerHTML`);
    assert.ok(!/https?:\/\//i.test(src.replace('http://www.w3.org/2000/svg', '')), `${widgetFile} has external URLs`);
  }
  const labSrc = fs.readFileSync(path.join(rootDir, 'widgets/identity-lab.mjs'), 'utf8');
  assert.ok(labSrc.includes('createElementNS(SVG_NS'), 'uses SVG namespace constructors');
  assert.ok(labSrc.includes('Experimental Derivative'), 'distinguishes experimental derivatives');
});
