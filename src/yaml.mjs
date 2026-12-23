// xmlium-2026 — minimal YAML subset parser (block mappings, block sequences,
// scalars, quoted strings, comments). No dependencies.
// Deliberately NOT a full YAML implementation: xmlium scenarios need a
// small, fully testable grammar. Unknown syntax throws with line number.

export class YamlSyntaxError extends Error {
  constructor(line, msg) {
    super(`YAML line ${line}: ${msg}`);
  }
}

const RX_SCALAR = /^[-+]?(\d+(\.\d+)?|true|false|null)$/;
const RX_INT = /^[-+]?\d+$/;
const RX_FLOAT = /^[-+]?\d+\.\d+$/;
const RX_PLAIN = /^[^:#[\]{}&*!|>'"`]+$/;

function stripComment(s) {
  // remove trailing comment outside quotes
  let inS = false, inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (c === '#' && !inS && !inD && (i === 0 || s[i - 1] === ' ')) {
      return s.slice(0, i).trimEnd();
    }
  }
  return s;
}

function parseScalar(raw, line) {
  const s = raw.trim();
  if (s === '') return null;
  if (RX_INT.test(s)) return parseInt(s, 10);
  if (RX_FLOAT.test(s)) return parseFloat(s);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (s.startsWith('"') && s.endsWith('"')) return JSON.parse(s);
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  if (!RX_PLAIN.test(s)) throw new YamlSyntaxError(line, `unsupported scalar syntax: "${raw}"`);
  return s;
}

export function parseYaml(text) {
  const lines = text.split(/\r?\n/);
  return parseBlock(lines, 0, -1).value;
}

function parseBlock(lines, start, minIndent) {
  // returns { value, next }
  let i = start;
  const items = [];       // sequence
  const map = new Map();  // mapping
  let isSeq = null, isMap = null;

  const firstContent = () => {
    while (i < lines.length) {
      const raw = stripComment(lines[i]);
      if (raw.trim() === '') { i++; continue; }
      const ind = raw.length - raw.trimStart().length;
      if (ind <= minIndent) return null;
      return { raw, ind };
    }
    return null;
  };

  const fc = firstContent();
  if (!fc) return { value: null, next: i };
  const baseIndent = fc.ind;
  i = start;
  // walk
  while (i < lines.length) {
    const raw = stripComment(lines[i]);
    const trimmed = raw.trim();
    if (trimmed === '') { i++; continue; }
    const ind = raw.length - raw.trimStart().length;
    if (ind < baseIndent) break;
    if (ind > baseIndent) throw new YamlSyntaxError(i + 1, 'unexpected extra indentation');
    if (trimmed.startsWith('- ') || trimmed === '-') {
      if (isMap) throw new YamlSyntaxError(i + 1, 'cannot mix sequence and mapping');
      isSeq = true;
      const rest = trimmed === '-' ? '' : trimmed.slice(2);
      if (rest === '') {
        const sub = parseBlock(lines, i + 1, baseIndent);
        items.push(sub.value);
        i = sub.next;
      } else {
        // inline entry: could be "key: value" (map item) or scalar
        const kv = matchKV(rest, i + 1);
        if (kv) {
          // "- key: value" -> single-entry mapping, possibly more keys below at deeper indent
          const sub = parseInlineMap(lines, i, rest, baseIndent + 2);
          items.push(sub.value);
          i = sub.next;
        } else {
          items.push(parseScalar(rest, i + 1));
          i++;
        }
      }
    } else {
      if (isSeq) throw new YamlSyntaxError(i + 1, 'cannot mix sequence and mapping');
      isMap = true;
      const kv = matchKV(trimmed, i + 1);
      if (!kv) throw new YamlSyntaxError(i + 1, `expected "key: value", got: "${trimmed}"`);
      const { key, rest } = kv;
      if (rest === '') {
        const sub = parseBlock(lines, i + 1, baseIndent);
        map.set(key, sub.value);
        i = sub.next;
      } else {
        map.set(key, parseScalar(rest, i + 1));
        i++;
      }
    }
  }
  if (isSeq) return { value: items, next: i };
  return { value: mapFrom(map), next: i };
}

function mapFrom(m) {
  const o = {};
  for (const [k, v] of m) o[k] = v;
  return o;
}

function matchKV(s, line) {
  let inS = false, inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (c === ':' && !inS && !inD && (i === s.length - 1 || s[i + 1] === ' ')) {
      return { key: parseScalar(s.slice(0, i), line), rest: s.slice(i + 1).trim() };
    }
  }
  return null;
}

function parseInlineMap(lines, start, firstEntry, indent) {
  // handles "- key: value" plus following sibling keys
  const map = new Map();
  let i = start;
  const kv = matchKV(firstEntry, i + 1);
  map.set(kv.key, kv.rest === '' ? null : parseScalar(kv.rest, i + 1));
  i++;
  while (i < lines.length) {
    const raw = stripComment(lines[i]);
    const trimmed = raw.trim();
    if (trimmed === '') { i++; continue; }
    const ind = raw.length - raw.trimStart().length;
    if (ind < indent) break;
    if (ind > indent) throw new YamlSyntaxError(i + 1, 'unexpected indentation in sequence item');
    const kv2 = matchKV(trimmed, i + 1);
    if (!kv2) throw new YamlSyntaxError(i + 1, `expected "key: value" in sequence item, got: "${trimmed}"`);
    if (kv2.rest === '') {
      const sub = parseBlock(lines, i + 1, ind);
      map.set(kv2.key, sub.value);
      i = sub.next;
    } else {
      map.set(kv2.key, parseScalar(kv2.rest, i + 1));
      i++;
    }
  }
  return { value: mapFrom(map), next: i };
}
