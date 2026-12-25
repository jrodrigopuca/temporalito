/**
 * Builds the website in site/dist: the reference from src/types.ts and content.mjs, and the results of the examples
 * by running them with our implementation. Usage: npm run build && npm run site
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { Temporal } from '../dist/implementation.js';
import { CLASSES, PIECES, PROPERTIES, SCENARIOS } from './content.mjs';
import { parseClass, parseHelperTypes } from './parse-types.mjs';
import { evaluate } from './public/evaluate.js';

process.chdir(new URL('..', import.meta.url).pathname);
Object.defineProperty(globalThis, 'Temporal', { value: Temporal, writable: true, configurable: true });

const OUT = 'site/dist';
const REPOSITORY = 'https://github.com/jrodrigopuca/temporalito';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const types = readFileSync('src/types.ts', 'utf8');
const helperTypes = parseHelperTypes(types);
const classNames = Object.keys(CLASSES);

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Links the names of types in a piece of TypeScript. Only for pages inside reference/. */
function linkTypes(code) {
  return escape(code).replace(/\b[A-Z]\w+\b/g, (name) => {
    if (CLASSES[name] && name !== 'Now') return `<a href="${name}.html">${name}</a>`;
    return helperTypes.some((type) => type.name === name) ? `<a href="types.html#${name}">${name}</a>` : name;
  });
}

function page(path, { title, description, body, current }) {
  const root = path.includes('/') ? '../' : '';
  const nav = [['reference/index.html', 'Reference'], ['playground.html', 'Playground'], ['check.html', 'Browser check']]
    .map(([href, text]) => `<a href="${root}${href}"${current === text ? ' aria-current="page"' : ''}>${text}</a>`).join('\n        ');
  mkdirSync(dirname(join(OUT, path)), { recursive: true });
  writeFileSync(join(OUT, path), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}">
    <meta name="color-scheme" content="light dark">
    <link rel="icon" href="${root}icon.svg" type="image/svg+xml">
    <link rel="preload" href="${root}fonts/martian-mono.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="${root}style.css">
    <script type="module" src="${root}app.js"></script>
  </head>
  <body>
    <a class="skip" href="#main">Skip to content</a>
    <header class="top">
      <a class="brand" href="${root}index.html">temporalito</a>
      <nav aria-label="Main">
        ${nav}
      </nav>
      <a class="source" href="${REPOSITORY}">GitHub</a>
    </header>
    <main id="main">
${body}
    </main>
    <footer>
      <p>temporalito ${version}. MIT license.
        <a href="https://www.npmjs.com/package/temporalito">npm</a>
        <a href="${REPOSITORY}/blob/main/docs/comparison.md">Comparison with other polyfills</a>
        <a href="https://tc39.es/proposal-temporal/">The standard</a></p>
    </footer>
  </body>
</html>
`);
}

/** The text of a date, with the pieces that a class keeps */
function stamp(name, { label = true } = {}) {
  const { keeps, pieces = PIECES } = CLASSES[name];
  const spans = pieces.map(([piece, text]) =>
    `<span class="piece ${piece}"${keeps.includes(piece) ? '' : ' data-off'}>${text}</span>`).join('<wbr>');
  const kept = pieces.filter(([piece]) => keeps.includes(piece)).map(([, text]) => text).join('');
  return `<p class="stamp"${label ? ` role="img" aria-label="Keeps ${escape(kept)}"` : ' aria-hidden="true"'}>${spans}</p>`;
}

function result(engine, { lines, error }) {
  const text = [...lines, ...error ? [`${error.name}: ${error.message}`] : []].join('\n');
  return `<div class="result"><span class="engine">${engine}</span><pre${error ? ' class="error"' : ''}>${escape(text)}</pre></div>`;
}

const examples = [];

/** An example that can be edited and run. Its result is already there without JavaScript, unless it changes. */
function example(id, code, { changes = false } = {}) {
  let results = '';
  if (!changes) {
    const expected = evaluate(code);
    // Only valueOf shows an error on purpose
    if (expected.error && !id.endsWith('.valueOf')) throw new Error(`${id} fails: ${expected.error.message}`);
    if (!expected.error && expected.lines.length === 0) throw new Error(`${id} shows nothing`);
    examples.push({ id, code, expected });
    results = result('temporalito', expected);
  }
  return `<form class="example">
          <textarea aria-label="Example of ${id}" spellcheck="false" autocapitalize="off" autocomplete="off" rows="${code.split('\n').length}">${escape(code)}</textarea>
          <button>Run</button>
          <div class="results" aria-live="polite">${results}</div>
        </form>`;
}

function classPage(name) {
  const { is, use, members, setup = '', variable, changes } = CLASSES[name];
  const parsed = parseClass(types, name);
  const properties = parsed.filter((member) => member.type);
  const methods = parsed.filter((member) => !member.type);

  const missing = [
    ...methods.filter((member) => !members[member.name]).map((member) => member.name),
    ...properties.filter((member) => !PROPERTIES[member.name]).map((member) => member.name),
    ...Object.keys(members).filter((member) => !methods.some((method) => method.name === member)),
  ];
  if (missing.length) throw new Error(`${name}: the types and content.mjs do not match in ${missing.join(', ')}`);

  const withSetup = (code) => (variable && new RegExp(`\\b${variable}\\b`).test(code) ? `${setup}\n${code}` : code);
  const rows = properties.map((member) => {
    const { lines } = evaluate(`${setup}\n${variable}.${member.name}`);
    return `<tr id="${member.name}"><th scope="row"><code>${member.name}</code></th><td>${PROPERTIES[member.name]}</td><td><code>${escape(member.type)}</code></td><td><code>${escape(lines[0] ?? 'undefined')}</code></td></tr>`;
  });
  const title = (member) => (member.name === 'new' ? `new ${name}` : member.isStatic ? `${name}.${member.name}` : member.name);
  const articles = methods.map((member) => {
    const [text, code] = members[member.name];
    return `<article id="${member.name}">
        <h3><a href="#${member.name}">${title(member)}()</a></h3>
        <pre class="signature">${member.signatures.map(linkTypes).join('\n')}</pre>
        <p>${escape(text)}</p>
        ${example(`${name}.${member.name}`, withSetup(code), { changes })}
      </article>`;
  });

  page(`reference/${name}.html`, {
    title: `Temporal.${name} | temporalito`,
    description: is,
    current: 'Reference',
    body: `<div class="reference">
      <nav class="side" aria-label="Classes">
        <ul>
${classNames.map((other) => `          <li><a href="${other}.html"${other === name ? ' aria-current="page"' : ''}>${other}</a></li>`).join('\n')}
          <li><a href="types.html">Options and types</a></li>
        </ul>
      </nav>
      <div class="content">
      <h1>Temporal.<wbr>${name}</h1>
      <p class="lead">${is}</p>
      ${CLASSES[name].keeps.length ? stamp(name) : ''}
      <p>${use}</p>
      <p class="members">${methods.map((member) => `<a href="#${member.name}">${member.name}</a>`).join(' ')}</p>
      ${rows.length ? `<section>
        <h2 id="properties">Properties</h2>
        <p>With the values for <code>${escape(setup.split('\n').at(-1))}</code></p>
        <div class="scroll" tabindex="0" role="region" aria-labelledby="properties"><table>
          <thead><tr><th scope="col">Name</th><th scope="col">What it is</th><th scope="col">Type</th><th scope="col">Value</th></tr></thead>
          <tbody>
            ${rows.join('\n            ')}
          </tbody>
        </table></div>
      </section>` : ''}
      <section>
        <h2 id="methods">${name === 'Now' ? 'Functions' : 'Methods'}</h2>
      ${articles.join('\n      ')}
      </section>
      </div>
    </div>`,
  });
}

function referenceIndex() {
  page('reference/index.html', {
    title: 'Reference | temporalito',
    description: 'All the classes, properties and methods of the Temporal API, with examples to edit and run.',
    current: 'Reference',
    body: `<h1>Reference</h1>
      <p class="lead">Each class keeps some pieces of a date. Choose the one that keeps what you know, and nothing else.</p>
      <ul class="classes">
${classNames.map((name) => `        <li><h2><a href="${name}.html">${name}</a></h2>${CLASSES[name].keeps.length ? stamp(name) : ''}<p>${CLASSES[name].is}</p><p class="use">${CLASSES[name].use}</p></li>`).join('\n')}
      </ul>
      <p><a href="types.html">Options and types</a> that the methods take.</p>`,
  });
  page('reference/types.html', {
    title: 'Options and types | temporalito',
    description: 'The types of what the methods of Temporal take.',
    current: 'Reference',
    body: `<h1>Options and types</h1>
      <p class="lead">What the methods take, as the package declares it. In TypeScript they are inside <code>Temporal</code>, as in <code>Temporal.DurationLike</code>.</p>
${helperTypes.map((type) => `      <section class="type"><h2 id="${type.name}"><a href="#${type.name}">${type.name}</a></h2><pre class="signature">${linkTypes(type.source)}</pre></section>`).join('\n')}`,
  });
}

function home() {
  const choices = classNames.filter((name) => name.startsWith('Plain') || name === 'ZonedDateTime');
  const start = 'ZonedDateTime';
  page('index.html', {
    title: 'temporalito: the Temporal API in every JavaScript engine',
    description: 'A polyfill of the Temporal API for libraries: native where there is one, and a faithful implementation where there is not.',
    body: `<h1>The Temporal API in every JavaScript engine</h1>
      <p class="lead">Native <code>Temporal</code> where there is one, and an implementation faithful to the standard where there is not. It leaves your globals alone, unless your app asks for one.</p>
      <section class="picker" aria-labelledby="pick">
        <h2 id="pick">Which pieces do you know?</h2>
        ${stamp(start, { label: false })}
        <fieldset>
          <legend class="hidden">Class</legend>
${choices.map((name) => `          <label><input type="radio" name="class" value="${name}" data-keeps="${CLASSES[name].keeps.join(' ')}"${name === start ? ' checked' : ''}><span>${name}</span></label>`).join('\n')}
        </fieldset>
${choices.map((name) => `        <p class="choice" data-class="${name}"${name === start ? '' : ' hidden'}>${CLASSES[name].is} ${CLASSES[name].use} <a href="reference/${name}.html">${name} reference</a></p>`).join('\n')}
        <p>There are three more: <a href="reference/Instant.html">Instant</a> for exact moments, <a href="reference/Duration.html">Duration</a> for lengths of time, and <a href="reference/Now.html">Now</a> for the current time.</p>
      </section>
      <section>
        <h2>Try it</h2>
        <p>A meeting at 09:00, and the clocks change that night. Edit it and run it again.</p>
        ${example('home', `const meeting = Temporal.ZonedDateTime.from('2024-03-30T09:00[Europe/Madrid]')
console.log(meeting.add({ days: 1 }))
console.log(meeting.add({ hours: 24 }))`)}
        <p>There is more in the <a href="playground.html">playground</a>.</p>
      </section>
      <section>
        <h2>Install it</h2>
        <pre class="code">npm install temporalito</pre>
        <pre class="code">import { Temporal } from 'temporalito'</pre>
        <dl class="facts">
          <div><dt>For libraries</dt><dd>The package changes no globals by itself, and has no dependencies. It accepts the objects of any other Temporal, also in TypeScript.</dd></div>
          <div><dt>Complete</dt><dd>All the classes and the 16 calendars, checked with the official tests of the standard in Node, Chromium, Firefox and WebKit.</dd></div>
          <div><dt>Light, and then lighter</dt><dd>About 24 kB. An app that only targets engines with <code>Temporal</code> <a href="${REPOSITORY}#for-apps-drop-the-implementation">leaves it in 0.2 kB</a>, for all its dependencies at once.</dd></div>
        </dl>
      </section>`,
  });
}

function playground() {
  const [[, first]] = SCENARIOS;
  for (const [name, code] of SCENARIOS) {
    if (evaluate(code).error) throw new Error(`${name} fails`);
  }
  page('playground.html', {
    title: 'Playground | temporalito',
    description: 'Run code with temporalito and with the native Temporal of your browser, side by side.',
    current: 'Playground',
    body: `<h1>Playground</h1>
      <p class="lead">The same code with temporalito and with the native <code>Temporal</code> of your browser, if it has one. The value of the last line is shown, and what goes to <code>console.log</code>.</p>
      <div class="playground">
        <p><label for="scenario">Start from</label>
          <select id="scenario">
${SCENARIOS.map(([name, code]) => `            <option value="${escape(code)}">${escape(name)}</option>`).join('\n')}
          </select></p>
        ${example('playground', first)}
        <p class="share"><button type="button" id="share">Copy a link to this code</button> <span role="status"></span></p>
      </div>`,
  });
}

function check() {
  page('check.html', {
    title: 'Browser check | temporalito',
    description: 'Runs every example of the reference in your browser, with temporalito and with native Temporal.',
    current: 'Browser check',
    body: `<h1>Browser check</h1>
      <p class="lead">Runs the ${examples.length} examples of this site in your browser, with temporalito and with its native <code>Temporal</code>, and compares them.</p>
      <div class="check"><p><button type="button" id="check">Run ${examples.length} examples</button> <span role="status"></span></p><div id="differences"></div></div>
      <noscript><p>This page needs JavaScript.</p></noscript>`,
  });
}

rmSync(OUT, { recursive: true, force: true });
cpSync('site/public', OUT, { recursive: true });
const fontsOf = (name) => dirname(createRequire(import.meta.url).resolve(`@fontsource-variable/${name}/package.json`));
mkdirSync(`${OUT}/fonts`);
for (const [name, file] of [['martian-mono', 'wght'], ['atkinson-hyperlegible-next', 'wght']]) {
  cpSync(`${fontsOf(name)}/files/${name}-latin-${file}-normal.woff2`, `${OUT}/fonts/${name}.woff2`);
  cpSync(`${fontsOf(name)}/LICENSE`, `${OUT}/fonts/${name}-LICENSE.txt`);
}
await build({ entryPoints: ['dist/implementation.js'], bundle: true, minify: true, format: 'esm', outfile: `${OUT}/temporalito.js` });

for (const name of classNames) classPage(name);
referenceIndex();
home();
playground();
check();
writeFileSync(`${OUT}/examples.json`, JSON.stringify(examples));
console.log(`Website in ${OUT}: ${classNames.length} classes and ${examples.length} examples`);
