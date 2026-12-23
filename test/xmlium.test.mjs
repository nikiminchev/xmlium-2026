import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../src/yaml.mjs';
import { loadScenario, runScenario, interpolate, resetVars } from '../src/interpreter.mjs';
import { mockDriver } from '../src/drivers.mjs';

test('yaml: mapping with nested list', () => {
  const doc = parseYaml(`
name: x
count: 3
flag: true
steps:
  - step: echo
    value: "hi"
  - step: echo
    value: plain
`);
  assert.equal(doc.name, 'x');
  assert.equal(doc.count, 3);
  assert.equal(doc.flag, true);
  assert.equal(doc.steps.length, 2);
  assert.equal(doc.steps[0].value, 'hi');
  assert.equal(doc.steps[1].value, 'plain');
});

test('yaml: comments and blank lines', () => {
  const doc = parseYaml(`
# comment
a: 1 # trailing
b: "has # hash"
`);
  assert.equal(doc.a, 1);
  assert.equal(doc.b, 'has # hash');
});

test('yaml: rejects mixed block', () => {
  assert.throws(() => parseYaml('a: 1\n- b\n'), /YAML line|cannot mix/);
});

test('scenario: validation', () => {
  assert.throws(() => loadScenario({}), /name/);
  assert.throws(() => loadScenario({ name: 'x', steps: [] }), /steps/);
});

test('interpreter: full mock scenario passes', async () => {
  resetVars();
  const doc = parseYaml(`
name: demo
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
  const sc = loadScenario(doc);
  const result = await runScenario(sc, mockDriver());
  assert.equal(result.ok, true);
  assert.equal(result.steps.length, 4);
});

test('interpreter: failure carries step index', async () => {
  resetVars();
  const doc = parseYaml(`
name: fails
driver: mock
steps:
  - step: echo
    value: a
  - step: fail
    message: "boom"
  - step: echo
    value: b
`);
  const sc = loadScenario(doc);
  await assert.rejects(
    () => runScenario(sc, mockDriver()),
    (e) => e.stepIndex === 1 && /boom/.test(e.message) && e.scenario.name === 'fails'
  );
});

test('interpolate: undefined variable throws', () => {
  const vars = new Map([['a', 'x']]);
  assert.equal(interpolate('${a}-${a}', vars), 'x-x');
  assert.throws(() => interpolate('${nope}', vars), /undefined variable/);
});
