/*
  Alisti Colors Battery

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* The palettes of the Colors menu (_data/alisti_colors.json, as COLORS) in the engine: with each one, the color map that
 * figure.colormap gives and what a script reads from its plots. Then figure.paint() alone, which goes back to the
 * colors of the site. test_colors.py checks each case against NumPy, and the palettes themselves. */
const F = Alisti.figure;
const SIZES = [1, 2, 3, 7, 64, 256];
// Each script sets v, a color from 0 to 1 or a map.
const READS = {
  lines: 'h = plot(1:3, 1:3, 1:3, 3:-1:1, 1:3, [2 2 2]); v = [h(1).Color; h(2).Color; h(3).Color];',
  dashed: 'h = plot(magic(4)); v = h(4).Color;',
  letters: "h = plot(1:3, 1:3, 'b', 1:3, 3:-1:1, 'g', 1:3, [2 2 2], 'r'); v = [h(1).Color; h(2).Color; h(3).Color];",
  sides: 'yyaxis left; a = plot(1:3); yyaxis right; b = plot(3:-1:1); v = [a.Color; b.Color];',
  title: "t = title('a'); v = t.Color;",
  cross: 'x = xline(2); v = x.Color;',
  mesh: 'm = mesh(magic(4)); v = m.FaceColor;',
  surf: 's = surf(magic(4)); v = s.EdgeColor;',
  contourf: '[C, h] = contourf(magic(4)); v = h.LineColor;',
  colormap: 'surf(magic(4)); v = colormap;',
  own: 'colormap(cool(5)); v = colormap;',
};
const all = (id) => {
  for (const m of SIZES) record('colormap', [id, m], F.colormap(m));
  for (const [name, source] of Object.entries(READS)) {
    const { vars, error } = runScript(source);
    if (error) throw new Error(`${name}: ${error.error}`);
    record('read', [id, name], vars.find(([n]) => n === 'v')[1]);
  }
};
for (const palette of COLORS) {
  F.paint(palette);
  all(palette.id);
}
// The colors of the site, which the engine starts with, are the first palette.
F.paint();
all('');
