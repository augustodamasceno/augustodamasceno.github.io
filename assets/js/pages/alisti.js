/* Alisti command line. Each line goes to alisti/src/engine.js. BSD-2-Clause. */
(() => {
  const { $, s, fill } = App;
  const { engine, literal, AlistiError } = Alisti;
  const box = document.querySelector('.alisti');
  const log = $('alisti-log');
  const form = $('alisti-form');
  const input = $('alisti-input');
  const names = { ans: 0 };
  const history = [];
  let back = 0;

  const say = (text, className) => {
    const p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    log.append(p);
  };
  const help = () => {
    const dl = document.createElement('dl');
    for (const item of s.help) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = item.name;
      dd.textContent = item.text;
      row.append(dt, dd);
      dl.append(row);
    }
    log.append(dl);
    say(s.help_note, 'alisti__note');
  };

  const run = (text) => {
    const command = text.trim().toLowerCase();
    if (command === 'clear') { log.replaceChildren(); return; }
    say(`› ${text}`, 'alisti__echo');
    if (command === 'help') { help(); return; }
    try {
      names.ans = engine.evaluate(text, names);
      say(`= ${literal.format(names.ans)}`, 'alisti__result');
    } catch (e) {
      if (!(e instanceof AlistiError)) throw e;
      say(fill(s.errors[e.code], { text: e.text, col: e.pos + 1 }), 'alisti__error');
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value;
    if (!text.trim()) return;
    if (history[history.length - 1] !== text) history.push(text);
    back = history.length;
    input.value = '';
    run(text);
    log.scrollTop = log.scrollHeight;
  });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step || !history.length) return;
    e.preventDefault();
    back = Math.max(0, Math.min(history.length, back + step));
    input.value = history[back] ?? '';
    input.setSelectionRange(input.value.length, input.value.length);
  });
  // A click on the console goes to the input, unless it selects text.
  box.addEventListener('click', () => { if (!String(window.getSelection())) input.focus({ preventScroll: true }); });
})();
