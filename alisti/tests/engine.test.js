/* Battery for alisti/src/engine.js. Output: engine.json. Checked by test_engine.py. */
const { evaluate } = Alisti.engine;
const value = (text, ans) => attempt(() => enc(evaluate(text, { ans })));

const HAND = [
  ['1+2', 0], ['0.1+0.2', 0], ['1 + 2 * 3', 0], ['(1 + 2) * 3', 0], ['2^3^2', 0], ['-2^2', 0], ['2^-1', 0],
  ['2^0.5', 0], ['10/3', 0], ['1/0', 0], ['-1/0', 0], ['0/0', 0], ['1/-0', 0], ['-0', 0], ['0*-1', 0],
  ['1e308*10', 0], ['5e-324/2', 0], ['(-8)^(1/3)', 0], ['1^(0/0)', 0], ['(0/0)^0', 0], ['(-1)^(1/0)', 0],
  ['0^-1', 0], ['(-0)^-1', 0], ['(-0)^-2', 0], ['2^1024', 0], ['2^-1075', 0], ['ans', 42], ['ans*2', 21],
  ['ans^ans', 3], ['-ans', -0], ['x', 0], ['1+y', 0], ['', 0], ['1+', 0], ['(1', 0], ['2 $ 3', 0],
  ['−3 × 4 ÷ 2', 0], ['9007199254740992 + 1', 0], ['9007199254740992 + 2', 0], ['1 - 0.9', 0],
  ['6.02214076e23 * 1.380649e-23', 0], ['299792458^2 * 1.66053906660e-27', 0], ['(1 + 1e-15)^1e15', 0],
  ['3*0.1', 0], ['0.1*3', 0], ['1e16 + 1 - 1e16', 0], ['1e16 - 1e16 + 1', 0], ['-(-(-(1)))', 0],
];
for (const [text, ans] of HAND) record('evaluate', [text, enc(ans)], value(text, ans));

const expr = (depth) => {
  if (depth <= 0 || random() < 0.25) return random() < 0.1 ? 'ans' : decimal();
  switch (int(0, 3)) {
    case 0: return `-${expr(depth - 1)}`;
    case 1: return `(${expr(depth - 1)})`;
    default: return `${expr(depth - 1)} ${pick(['+', '-', '*', '/', '+', '-', '*', '/', '^'])} ${expr(depth - 1)}`;
  }
};
for (let n = 0; n < 2000; n++) {
  const text = expr(int(1, 5));
  const ans = random() < 0.5 ? Number(decimal()) : anyDouble();
  record('evaluate', [text, enc(ans)], value(text, ans));
}
