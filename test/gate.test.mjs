import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../src/yaml.mjs';
import { loadScenario, runScenario } from '../src/interpreter.mjs';
import { mockDriver } from '../src/drivers.mjs';

const doc = parseYaml(`
name: gated
driver: mock
steps:
  - step: open
    url: "https://example.org"
    as: page
  - step: gate
    mode: confirm
    message: "Deploy to production?"
  - step: echo
    value: "deployed"
`);

test('gate: confirm approved -> scenario continues', async () => {
  const sc = loadScenario(doc);
  const result = await runScenario(sc, mockDriver(), new Map(), async () => true);
  assert.equal(result.ok, true);
  assert.equal(result.steps.length, 3);
});

test('gate: confirm rejected -> scenario fails at the gate', async () => {
  const sc = loadScenario(doc);
  await assert.rejects(
    () => runScenario(sc, mockDriver(), new Map(), async () => false),
    (e) => e.stepIndex === 1 && /rejected by human/.test(e.message)
  );
});

test('gate: without handler it fails explicitly (no silent skip)', async () => {
  const sc = loadScenario(doc);
  await assert.rejects(
    () => runScenario(sc, mockDriver(), new Map()),
    /gate step requires a gate handler/
  );
});

test('gate: input mode stores the human answer as a variable', async () => {
  const doc2 = parseYaml(`
name: gated-input
driver: mock
steps:
  - step: gate
    mode: input
    message: "Environment?"
    as: env
  - step: echo
    value: "env=\${env}"
`);
  const sc = loadScenario(doc2);
  const vars = new Map();
  const result = await runScenario(sc, mockDriver(), vars, async () => 'staging');
  assert.equal(vars.get('env'), 'staging');
  assert.equal(result.steps[1].ok, true);
});
