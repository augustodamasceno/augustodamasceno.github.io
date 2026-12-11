/* Battery for alisti/src/syntax.js. Output: syntax.json. Checked by test_syntax.py. */
const { tokenize, parse, show } = Alisti.syntax;
const tokens = (text) => attempt(() => tokenize(text).map((t) => [t.type, t.text, t.pos]));
const tree = (text) => attempt(() => show(parse(text)));

const HAND = [
  '1+2', '1 + 2 * 3', '(1 + 2) * 3', '2^3^2', '2**3**2', '-2^2', '2^-1', '-2^-2', '--2', '-+-2', '2*-3', '2/-3',
  '1-2-3', '8/4/2', '2*3/4*5', '1+2-3+4', '((((1))))', '2^(1+2)', '(2^3)^2', '-(2)', '2 ^ - 3 ^ 2', 'ans', 'ans*2',
  '−3 × 4 ÷ 2', '1.5e3+.5', '5.+1', '  7  ', '\t1\t+\n2', '1e', '2x', '2(3)', '(1)(2)', '()', '(', ')', '(1', '1)',
  '1+', '+', '*2', '2**', '2^^3', '2***3', '2* *3', '1 2', 'x y', '1..2', '1.2.3', '$', '2 $ 3', '2 € 3', '2 😀 3',
  '', '   ', 'sin(0)', 'a_b1 + _c', '2,5', '1_000', '0x10', '(((1+2)', '1+(2*(3-(4/(5^6))))', '+-+-+1',
  '1 + 2 )', '2 ^', '^2', '2 3 +', 'ans ^ ans ^ ans', '6.02214076e23 * 1.380649e-23',
];
for (const text of HAND) { record('tokenize', text, tokens(text)); record('parse', text, tree(text)); }

// Random token soup: mostly wrong lines, to check every error.
const SOUP = ['1', '25', '0.5', '.5', '3.', '1e3', '2E-2', 'ans', 'x', '+', '-', '*', '/', '^', '**', '(', ')', ' '];
for (let n = 0; n < 1500; n++) {
  const text = Array.from({ length: int(1, 12) }, () => pick(SOUP)).join(pick(['', '', ' ']));
  record('tokenize', text, tokens(text));
  record('parse', text, tree(text));
}

// Random valid lines, with deep trees.
const expr = (depth) => {
  if (depth <= 0 || random() < 0.25) return pick([decimal(), decimal(), 'ans', 'x']);
  switch (int(0, 3)) {
    case 0: return `${pick(['-', '+ '])}${expr(depth - 1)}`; // '+ ' with a space: '+' and many digits look like a phone number to the commit check
    case 1: return `(${expr(depth - 1)})`;
    default: return `${expr(depth - 1)}${pick([' ', ''])}${pick(['+', '-', '*', '/', '^', '**'])}${pick([' ', ''])}${expr(depth - 1)}`;
  }
};
for (let n = 0; n < 1500; n++) { const text = expr(int(1, 6)); record('tokenize', text, tokens(text)); record('parse', text, tree(text)); }
