/*
  augustodamasceno.org JSON App

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* JSON check and format. */
(() => {
  const { $, s, fill, live } = App;
  // Reformats valid JSON from its own tokens, so long numbers and repeated keys stay as typed.
  const pretty = (source) => {
    const tokens = source.match(/"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g);
    let out = '';
    let depth = 0;
    const line = () => '\n' + '  '.repeat(depth);
    tokens.forEach((t, i) => {
      if (t === '{' || t === '[') {
        out += t;
        depth++;
        if (tokens[i + 1] !== '}' && tokens[i + 1] !== ']') out += line();
      } else if (t === '}' || t === ']') {
        depth--;
        if (tokens[i - 1] !== '{' && tokens[i - 1] !== '[') out += line();
        out += t;
      } else if (t === ',') out += t + line();
      else if (t === ':') out += ': ';
      else out += t;
    });
    return out;
  };
  live($('form'), (v) => {
    try {
      JSON.parse(v.source);
    } catch (e) {
      return v.source.trim() === '' ? s.empty : fill(s.invalid, { message: e.message });
    }
    $('pretty').textContent = pretty(v.source);
  });
})();
