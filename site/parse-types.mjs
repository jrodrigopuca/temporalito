/** Reads the signatures of src/types.ts. It only knows how that file is written, not TypeScript. */

/** Splits the inside of a block into its members, each with its text in one line */
function membersOf(block) {
  const members = [];
  let text = '';
  let depth = 0;
  for (const line of block.replace(/\/\*\*[\s\S]*?\*\/|\/\/.*$/gm, '').split('\n').map((part) => part.trim()).filter(Boolean)) {
    text += (text && !/[([]$/.test(text) && !/^[)\]]/.test(line) ? ' ' : '') + line;
    for (const c of line) depth += '({['.includes(c) ? 1 : ')}]'.includes(c) ? -1 : 0;
    if (depth === 0 && text.endsWith(';')) {
      members.push(text.slice(0, -1).replace(/,\)/g, ')'));
      text = '';
    }
  }
  if (text) throw new Error(`Cannot parse: ${text}`);
  return members;
}

/** The text between the braces that open at the end of the header */
function blockAfter(source, header) {
  const start = source.indexOf(header);
  if (start < 0) throw new Error(`Not in the types: ${header}`);
  let end = source.indexOf('{', start) + 1;
  const from = end;
  for (let depth = 1; depth > 0; end++) depth += source[end] === '{' ? 1 : source[end] === '}' ? -1 : 0;
  return source.slice(from, end - 1);
}

const HIDDEN = /^readonly (?:prototype|\[Symbol)/;

function describe(text) {
  const property = /^readonly (\w+): (.+)$/.exec(text);
  if (property) return { name: property[1], type: property[2] };
  return { name: /^(?:function )?(\w+)/.exec(text)[1], signature: text.replace(/^function /, '') };
}

/** Signatures with the same name go together */
function group(members, isStatic) {
  const byName = new Map();
  for (const { name, type, signature } of members.filter((text) => !HIDDEN.test(text)).map(describe)) {
    if (!byName.has(name)) byName.set(name, { name, isStatic, type, signatures: [] });
    if (signature) byName.get(name).signatures.push(signature);
  }
  return [...byName.values()];
}

export function parseClass(source, name) {
  if (name === 'Now') return group(membersOf(blockAfter(source, 'namespace Now ')), true);
  return [
    ...group(membersOf(blockAfter(source, `interface ${name}Constructor `)), true),
    ...group(membersOf(blockAfter(source, `interface ${name} `)), false),
  ];
}

/** The types that signatures mention, apart from the classes: their name and source */
export function parseHelperTypes(source) {
  const from = source.indexOf("  type DateUnit");
  const part = source.slice(from, source.indexOf('  // The classes'));
  const types = [];
  for (const match of part.matchAll(/^  (?:type|interface) (\w+)/gm)) {
    const rest = part.slice(match.index);
    const end = /^  type/.test(rest) ? rest.indexOf(';\n') + 1 : /\{\}\n|\n  \}\n/.exec(rest);
    const length = typeof end === 'number' ? end : end.index + end[0].length;
    types.push({ name: match[1], source: rest.slice(0, length).trimEnd().replace(/^  /gm, '') });
  }
  return types;
}
