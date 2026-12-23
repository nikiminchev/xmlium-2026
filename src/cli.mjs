#!/usr/bin/env node
// xmlium-2026 CLI: run scenario files against a driver.
// Usage: node src/cli.mjs examples/hello.yaml [--driver mock]
import { readFileSync } from 'node:fs';
import { parseYaml } from './yaml.mjs';
import { loadScenario, runScenario } from './interpreter.mjs';
import { getDriver, mockDriver } from './drivers.mjs';
import { mockDriver2 } from './drivers2.mjs';
import { runArm } from './arm.mjs';

function renderMarkdown(sc) {
  const lines = [`# ${sc.name}`, ''];
  if (sc.description) lines.push(sc.description, '');
  lines.push(`*Driver: \`${sc.driver}\`*`, '');
  sc.steps.forEach((s, i) => lines.push(`${i + 1}. **${s.step}** — ${JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'step')))}`));
  return lines.join('\n');
}

const [file, ...rest] = process.argv.slice(2);
if (!file) {
  console.error('usage: xmlium <scenario.yaml> [--driver mock] [--arm mock,mock2] [--markdown]');
  process.exit(2);
}
const driverName = rest.includes('--driver') ? rest[rest.indexOf('--driver') + 1] : null;
const doc = parseYaml(readFileSync(file, 'utf8'));
if (rest.includes('--arm')) {
  const names = rest[rest.indexOf('--arm') + 1].split(',');
  const factories = { mock: mockDriver, mock2: mockDriver2 };
  const chosen = names.map((n) => {
    const f = factories[n];
    if (!f) throw new Error(`unknown driver "${n}" (ARM registry: mock, mock2)`);
    return f;
  });
  const report = await runArm(doc, chosen);
  console.log(`ARM "${report.scenario}" — drivers: ${report.drivers.join(' vs ')}`);
  report.outcomes.forEach((o, i) => console.log(`  ${report.drivers[i]}: ${o}`));
  console.log(`  ${report.agree ? '✔' : '✘'} ${report.verdict}`);
  process.exit(report.ok ? 0 : 1);
}
const scenario = loadScenario(doc);

if (rest.includes('--markdown')) {
  console.log(renderMarkdown(scenario));
  process.exit(0);
}

const driver = await getDriver(driverName ?? scenario.driver);

// HUMAN GATE handler: pausess the scenario and asks the human at the
// terminal. The AI/automation hands control over; the human hands it back.
const gateHandler = async (args) => {
  if (args.mode === 'input') {
    process.stdout.write(`⏸ GATE [${args.name ?? scenario.name}]: ${args.message ?? 'input'}\n> `);
    const chunks = [];
    for await (const chunk of process.stdin) { chunks.push(chunk); break; }
    return Buffer.concat(chunks).toString('utf8').trim();
  }
  process.stdout.write(`⏸ GATE [${args.name ?? scenario.name}]: ${args.message ?? 'continue?'} [y/N] `);
  const chunks = [];
  for await (const chunk of process.stdin) { chunks.push(chunk); break; }
  const answer = Buffer.concat(chunks).toString('utf8').trim().toLowerCase();
  return answer === 'y' || answer === 'yes';
};

const t0 = performance.now();
try {
  const result = await runScenario(scenario, driver, undefined, gateHandler);
  const ms = (performance.now() - t0).toFixed(0);
  console.log(`✔ ${scenario.name} — ${result.steps.length} steps in ${ms} ms (driver: ${driver.name})`);
  for (const s of result.steps) console.log(`  ✔ ${s.step}`);
} catch (e) {
  console.error(`✘ ${e.message}`);
  process.exit(1);
}
