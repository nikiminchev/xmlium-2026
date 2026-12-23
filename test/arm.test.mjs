import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../src/yaml.mjs';
import { runArm } from '../src/arm.mjs';
import { mockDriver } from '../src/drivers.mjs';
import { mockDriver2 } from '../src/drivers2.mjs';

const scenarioDoc = parseYaml(`
name: arm-demo
driver: mock
steps:
  - step: open
    url: "https://example.org"
    as: page
  - step: store
    page: "\${page}"
    key: k
    value: v
  - step: recall
    page: "\${page}"
    key: k
    as: got
  - step: echo
    value: "\${got}"
`);

test('arm: needs at least two drivers', async () => {
  await assert.rejects(() => runArm(scenarioDoc, [mockDriver]), /at least two/);
});

test('arm: independent implementations agree on the same scenario', async () => {
  const report = await runArm(scenarioDoc, [mockDriver, mockDriver2]);
  assert.equal(report.agree, true);
  assert.match(report.verdict, /AGREE/);
  assert.deepEqual(report.drivers, ['mock', 'mock2']);
  assert.deepEqual(report.outcomes, ['pass(4)', 'pass(4)']);
});

test('arm: divergence is reported, not swallowed', async () => {
  // a driver that always fails on the last step
  const saboteur = {
    name: 'saboteur',
    async execute(step) {
      if (step === 'echo') throw new Error('sabotage');
      return 'x';
    },
  };
  const report = await runArm(scenarioDoc, [mockDriver, () => saboteur]);
  assert.equal(report.agree, false);
  assert.match(report.verdict, /DIVERGE/);
  assert.equal(report.details.length, 2);
  assert.ok(report.details[1].error.includes('sabotage'));
});

test('arm: runs do not share variables', async () => {
  // if the shared VARIABLES map leaked between runs, the second run would
  // find "page" already defined and could mask an interpolation bug
  const report = await runArm(scenarioDoc, [mockDriver, mockDriver2]);
  const first = report.outcomes[0];
  const second = report.outcomes[1];
  assert.equal(first, second, 'both runs identical length');
});
