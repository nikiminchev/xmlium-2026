// xmlium-2026 — ARM runner: run the SAME scenario against multiple,
// independent driver implementations and compare the outcomes.
// The scenario is the specification; the drivers compete. Agreement is
// evidence; divergence is a finding, not a crash — it is reported per step.

import { loadScenario, runScenario } from './interpreter.mjs';

export async function runArm(scenarioDoc, driverFactories) {
  if (!Array.isArray(driverFactories) || driverFactories.length < 2) {
    throw new Error('ARM needs at least two driver implementations');
  }
  const scenario = loadScenario(scenarioDoc);
  const runs = [];
  for (const factory of driverFactories) {
    // each driver gets a FRESH scenario run with isolated variables
    const { VARIABLES } = await import('./interpreter.mjs');
    // fresh vars: build a local map instead of the shared one
    const vars = new Map();
    let result;
    try {
      const driver = typeof factory === 'function' ? factory() : factory;
      result = await runWithVars(scenario, driver, vars);
      runs.push({ driver: driver.name, ok: true, result });
    } catch (e) {
      runs.push({ driver: (typeof factory === 'function' ? (factory().name ?? 'driver') : factory.name) ?? 'driver', ok: false, error: e.message });
    }
  }

  // compare: all passed the same number of steps?
  const outcomes = runs.map((r) => (r.ok ? `pass(${r.result.steps.length})` : 'fail'));
  const agree = outcomes.every((o) => o === outcomes[0]);
  const ok = agree && runs.every((r) => r.ok); // AGREE on failure is still a failure for CI
  const report = {
    scenario: scenario.name,
    drivers: runs.map((r) => r.driver),
    outcomes,
    agree,
    ok,
    verdict: agree
      ? (ok
        ? 'AGREE — independent implementations produced the same successful outcome'
        : 'AGREE — implementations agree the scenario FAILS (a finding, not a crash)')
      : 'DIVERGE — implementations disagree; investigate before trusting either',
  };
  if (!agree) {
    report.details = runs.map((r) => ({
      driver: r.driver,
      ok: r.ok,
      stepsPassed: r.ok ? r.result.steps.filter((s) => s.ok).length : r.error?.match(/step (\d+)/)?.[1] ?? null,
      error: r.ok ? null : r.error,
    }));
  }
  return report;
}

// re-runs the scenario with a local variable map (avoids the shared VARIABLES)
async function runWithVars(scenario, driver, vars) {
  const { interpolate } = await import('./interpreter.mjs');
  // clone the runner logic but with local vars — small duplication, on purpose:
  // the ARM runner must not share state between competing runs.
  const results = [];
  for (let i = 0; i < scenario.steps.length; i++) {
    const { step: name, ...args } = scenario.steps[i];
    const resolved = {};
    for (const [k, v] of Object.entries(args)) resolved[k] = interpolate(v, vars);
    const out = await driver.execute(name, resolved);
    if (scenario.steps[i].as) vars.set(scenario.steps[i].as, out);
    results.push({ step: name, ok: true });
  }
  return { steps: results };
}
