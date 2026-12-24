const NATIVE = 'Temporal' in globalThis;
const TIMEOUT = 8000;

/** Runs examples in a worker of their own. Rejects if they do not end. */
function run(engine, codes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
    const finish = (settle, value) => {
      clearTimeout(timer);
      worker.terminate();
      settle(value);
    };
    const timer = setTimeout(() => finish(reject, new Error(`It did not end in ${TIMEOUT / 1000} seconds`)), TIMEOUT);
    worker.onmessage = ({ data }) => finish(resolve, data);
    worker.onerror = (event) => finish(reject, new Error(event.message || 'The example could not run'));
    worker.postMessage({ engine, codes });
  });
}

/** Messages of errors are free, but not their class */
const same = (one, two) => one.lines.join('\n') === two.lines.join('\n') && one.error?.name === two.error?.name;

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function resultOf(engine, { lines, error }) {
  const text = [...lines, ...(error ? [`${error.name}: ${error.message}`] : [])].join('\n');
  return element('div', { className: 'result' },
    element('span', { className: 'engine', textContent: engine }),
    element('pre', { className: error ? 'error' : '', textContent: text || '(nothing to show)' }));
}

function note(text) {
  return element('div', { className: 'result' }, element('span', { className: 'engine', textContent: 'native' }),
    element('p', { textContent: text }));
}

async function compare(code) {
  const [ours, native] = await Promise.all([run('temporalito', [code]), NATIVE && run('native', [code])]);
  const nodes = [resultOf('temporalito', ours[0])];
  if (!native) return [...nodes, note('This browser has no native Temporal.')];
  // What Now gives changes between the two
  const isNow = /\bNow\b/.test(code);
  const equal = same(ours[0], native[0]);
  const verdict = element('span', { className: 'verdict', textContent: equal ? 'Same result' : isNow ? 'The current time changes' : 'Different result' });
  if (!equal && !isNow) verdict.dataset.differs = '';
  return [...nodes, resultOf('native', native[0]), element('div', { className: 'result' }, verdict)];
}

for (const form of document.querySelectorAll('.example')) {
  const [button, results, code] = ['button', '.results', 'textarea'].map((selector) => form.querySelector(selector));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      results.replaceChildren(...await compare(code.value));
    } catch (error) {
      results.replaceChildren(resultOf('temporalito', { lines: [], error }));
    } finally {
      button.disabled = false;
    }
  });
  code.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}

// Home: the pieces of the chosen class
const picker = document.querySelector('.picker');
if (picker) {
  const update = () => {
    const { value, dataset } = picker.querySelector('input:checked');
    const keeps = dataset.keeps.split(' ');
    for (const piece of picker.querySelectorAll('.piece')) piece.toggleAttribute('data-off', !keeps.includes(piece.classList[1]));
    for (const text of picker.querySelectorAll('.choice')) text.hidden = text.dataset.class !== value;
  };
  picker.addEventListener('change', update);
  update(); // The browser may remember another choice
}

// Playground
const scenario = document.querySelector('#scenario');
if (scenario) {
  const code = document.querySelector('.playground textarea');
  const results = document.querySelector('.playground .results');
  const put = (text) => {
    code.value = text;
    results.replaceChildren();
  };
  const shared = new URLSearchParams(location.hash.slice(1)).get('code');
  // Never run on its own: it was written by someone else
  if (shared) put(shared);
  else scenario.selectedIndex = 0;
  scenario.addEventListener('change', () => put(scenario.value));
  document.querySelector('#share').addEventListener('click', async () => {
    const status = document.querySelector('.share [role=status]');
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ code: code.value });
    history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Copied';
    } catch {
      status.textContent = 'The link is in the address bar';
    }
  });
}

// Browser check
const check = document.querySelector('#check');
if (check) {
  const status = document.querySelector('.check [role=status]');
  const differences = document.querySelector('#differences');
  check.addEventListener('click', async () => {
    check.disabled = true;
    status.textContent = 'Running';
    differences.replaceChildren();
    try {
      const examples = await (await fetch(new URL('examples.json', import.meta.url))).json();
      const codes = examples.map(({ code }) => code);
      const [ours, native] = await Promise.all([run('temporalito', codes), NATIVE && run('native', codes)]);
      const others = native || examples.map(({ expected }) => expected);
      const different = examples.map((item, i) => ({ ...item, ours: ours[i], other: others[i] })).filter((item) => !same(item.ours, item.other));
      const equal = examples.length - different.length;
      status.textContent = NATIVE
        ? `${equal} of ${examples.length} give the same result as native Temporal.`
        : `This browser has no native Temporal. ${equal} of ${examples.length} give the result that this site shows. The texts of toLocaleString() depend on the browser.`;
      for (const item of different) {
        differences.append(element('section', {}, element('h2', { textContent: item.id }),
          element('pre', { className: 'code', textContent: item.code }),
          resultOf('temporalito', item.ours), resultOf(NATIVE ? 'native' : 'expected', item.other)));
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      check.disabled = false;
    }
  });
}
