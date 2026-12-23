#!/usr/bin/env node
// xmlium-2026 CLI: run scenario files against a driver.
// Usage: node src/cli.mjs examples/hello.yaml [--driver mock]
import { readFileSync } from 'node:fs';
import { parseYaml } from './yaml.mjs';
import { loadScenario, runScenario } from './interpreter.mjs';
import { getDriver } from './drivers.mjs';

function renderMarkdown(sc) {
  const lines = [`# ${sc.name}`, ''];
  if (sc.description) lines.push(sc.description, '');
  lines.push(`*Driver: \`${sc.driver}\`*`, '');
  sc.steps.forEach((s, i) => lines.push(`${i + 1}. **${s.step}** — ${JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'step')))}`));
  return lines.join('\n');
}

const [file, ...rest] = process.argv.slice(2);
if (!file) {
  console.error('usage: xmlium <scenario.yaml> [--driver mock] [--markdown]');
  process.exit(2);
}
const driverName = rest.includes('--driver') ? rest[rest.indexOf('--driver') + 1] : null;
const doc = parseYaml(readFileSync(file, 'utf8'));
const scenario = loadScenario(doc);

if (rest.includes('--markdown')) {
  console.log(renderMarkdown(scenario));
  process.exit(0);
}

const driver = await getDriver(driverName ?? scenario.driver);
const t0 = performance.now();
try {
  const result = await runScenario(scenario, driver);
  const ms = (performance.now() - t0).toFixed(0);
  console.log(`✔ ${scenario.name} — ${result.steps.length} steps in ${ms} ms (driver: ${driver.name})`);
  for (const s of result.steps) console.log(`  ✔ ${s.step}`);
} catch (e) {
  console.error(`✘ ${e.message}`);
  process.exit(1);
}
