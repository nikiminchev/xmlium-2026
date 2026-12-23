// xmlium-2026 — SECOND, independent implementation of the same mock step set.
// Deliberately written differently from drivers.mjs (object-graph vs Map,
// different internal model) to make the ARM comparison meaningful: two
// implementations that share no code must agree on the same scenarios.
// This is the "competing independent implementations" experiment, in miniature.

export function mockDriver2() {
  const root = { pages: {}, seq: 100 };
  return {
    name: 'mock2',
    async execute(step, args) {
      const page = args.page !== undefined ? root.pages[args.page] : undefined;
      switch (step) {
        case 'open': {
          const id = 'p' + root.seq++;
          root.pages[id] = { url: args.url, title: null, values: {} };
          return id;
        }
        case 'set_title':
          page.title = args.title;
          return true;
        case 'check_title':
          if (page.title !== args.expect) throw new Error(`title mismatch: expected "${args.expect}", got "${page.title}"`);
          return true;
        case 'store':
          page.values[args.key] = args.value;
          return true;
        case 'recall': {
          if (!(args.key in page.values)) throw new Error(`no value for key "${args.key}"`);
          return page.values[args.key];
        }
        case 'echo':
          return args.value;
        case 'fail':
          throw new Error(args.message ?? 'deliberate failure');
        default:
          throw new Error(`mock2 driver: unknown step "${step}"`);
      }
    },
  };
}
