/** Runs an example with the global Temporal, and gives the lines that it shows. Used by the page and by the build. */

function show(value, depth = 0) {
  if (typeof value === 'string') return depth ? `'${value}'` : value;
  if (typeof value === 'bigint') return `${value}n`;
  if (typeof value === 'function') return `function ${value.name}`;
  if (value === null || typeof value !== 'object') return String(value);
  // All the classes of Temporal
  if (/^Temporal\./.test(value[Symbol.toStringTag])) return value.toString();
  if (depth > 3) return '…';
  if (Array.isArray(value)) return `[${value.map((item) => show(item, depth + 1)).join(', ')}]`;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  return `{ ${Object.entries(value).map(([key, item]) => `${key}: ${show(item, depth + 1)}`).join(', ')} }`;
}

/** @returns {{ lines: string[], error?: { name: string, message: string } }} */
export function evaluate(code) {
  const lines = [];
  const { log } = console;
  console.log = (...values) => void lines.push(values.map((value) => show(value)).join(' '));
  try {
    // Indirect, so that it only sees globals. It gives the value of the last expression.
    const value = (0, eval)(code);
    if (value !== undefined) lines.push(show(value));
    return { lines };
  } catch (error) {
    return { lines, error: { name: error?.name ?? 'Error', message: error?.message ?? String(error) } };
  } finally {
    console.log = log;
  }
}
