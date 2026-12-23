// xmlium-2026 — scenario interpreter.
// A scenario is a declarative list of steps; the interpreter resolves each
// step against a Driver. The Driver interface is the ARM seam: competing
// implementations can be swapped without touching scenarios.

export class ScenarioError extends Error {
  constructor(scenario, stepIndex, cause) {
    const stepName = stepIndex >= 0 ? scenario.steps[stepIndex]?.step ?? '?' : '?';
    super(`scenario "${scenario.name}" failed at step ${stepIndex + 1} (${stepName}): ${cause.message ?? cause}`);
    this.scenario = scenario;
    this.stepIndex = stepIndex;
    this.cause = cause;
  }
}

export function loadScenario(yamlDoc) {
  if (!yamlDoc || typeof yamlDoc !== 'object') throw new Error('scenario must be a mapping');
  const { name, description, driver = 'mock', steps } = yamlDoc;
  if (!name) throw new Error('scenario: "name" is required');
  if (!Array.isArray(steps) || steps.length === 0) throw new Error('scenario: "steps" must be a non-empty list');
  steps.forEach((s, i) => {
    if (!s || !s.step) throw new Error(`step ${i + 1}: "step" is required`);
  });
  return { name, description: description ?? null, driver, steps };
}

const VARIABLES = new Map();

export function resetVars() { VARIABLES.clear(); }

export function interpolate(text, vars) {
  if (typeof text !== 'string') return text;
  return text.replace(/\$\{([^}]+)\}/g, (_, k) => {
    if (!vars.has(k)) throw new Error(`undefined variable "${k}"`);
    return String(vars.get(k));
  });
}

export async function runScenario(scenario, driver, vars = VARIABLES, gateHandler) {
  const results = [];
  for (let i = 0; i < scenario.steps.length; i++) {
    const step = scenario.steps[i];
    const { step: name, ...args } = step;
    try {
      const resolved = {};
      for (const [k, v] of Object.entries(args)) resolved[k] = interpolate(v, vars);
      let out;
      if (name === 'gate') {
        // HUMAN GATE: the scenario pauses and waits for a human decision.
        // mode: "confirm" — yes/no gate; "input" — free-text answer (stored via `as`).
        if (!gateHandler) throw new Error('gate step requires a gate handler (human-in-the-loop is unavailable)');
        out = await gateHandler(resolved);
        if (resolved.mode === 'confirm' && !out) throw new Error('gate rejected by human');
        if (resolved.mode === 'input' && out == null) throw new Error('gate: no input provided');
      } else {
        out = await driver.execute(name, resolved);
      }
      if (step.as) vars.set(step.as, out);
      results.push({ step: name, ok: true, ...(step.as ? { [step.as]: out } : {}) });
    } catch (cause) {
      results.push({ step: name, ok: false, error: cause.message ?? String(cause) });
      throw new ScenarioError(scenario, i, cause);
    }
  }
  return { name: scenario.name, steps: results, ok: true };
}
