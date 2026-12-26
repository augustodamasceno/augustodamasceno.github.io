/*
  Alisti Engine Tests

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/

/* Battery of short scripts whose results are written by hand in test_matlab.py, from what MATLAB R2026b gave for the
 * same lines. No reference computes them: a rule that engine.js and oracle.py share and MATLAB does not would pass
 * every other battery. Output: matlab.json. A script added here needs its row, in the same place, in test_matlab.py. */
const FORMS = [
  "a = magic(2);",
  "for k = 1:0\nend\ns = size(k);",
  "assert('a');\nok = 1;",
  "x = [true false];\nx(2) = 5;",
  "x = [];\nx(1) = 'a';\nc = class(x);",
  "y = true && disp(1);",
  "a = mat2str('abc');",
  "s = size(max(zeros(0,0), [], 1));",
  "s = size(diff([1 2 4; 3 7 15], 2));",
  "a = sprintf('a%db');",
  "a = [1 2]:5;",
  "a = conv([], [1 2]);",
  "a = bitand(uint8(7), 2.5);",
  "a = [gamma(-1), gamma(0), beta(0,0)];",
  "a = factor(0);\nb = factor(1);",
  "a = nchoosek(3, 5);",
  "s = size(regexp('abc', 'x'));\nm = regexp('abc', 'x', 'match', 'once');\nt = size(m);\nc = class(m);",
  "a = replace('abcd', {'ab', 'abc'}, {'X', 'Y'});",
  "[c, ia] = unique([3 1 3 1], 'stable', 'last');",
  "a = num2str([1.5 2.25; 3 4]);",
  "a = num2str(pi);\nb = num2str(0.1 + 0.2);\nc = num2str(123456789.123);\nd = num2str(-0);\ne = num2str([1 NaN Inf]);",
  "a = num2str(1+2i);\nb = num2str(single(0.1));",
  "a = sprintf('%d', 1.5);\nb = sprintf('%d %d|', 1);",
  "a = strcmp('', sprintf(''));",
  "a = 1 ./ cummax([-0 0]);",
  "a = eps(realmax);",
  "a = sort([3 NaN 1], 'descend');",
  "a = [int8(2.5), int8(-2.5), int8(200)];\nb = uint8(3) - uint8(5);\nc = int8(5) / int8(2);",
  "a = class(sum(int8([100 100])));\nb = class(single(1) + 1);",
  "a = isreal(fft([1 1]));",
  "a = [mod(5, 0), rem(5, 0), mod(-1, 3), mod(5, Inf), mod(-5, Inf)];",
  "a = [0^0, Inf^0, 0*Inf];",
  "a = numel(0:0.1:0.3);\nb = 2^3^2;",
  "a = sum([]);\nb = prod([]);\nc = mean([]);\nd = max([]);\ne = all([]);\nf = any([]);",
  "a = size(sum(zeros(0,3)));\nb = size(max(zeros(0,3)));\nc = size(cumsum(zeros(0,3)));\nd = size(max(zeros(3,0)));",
  "a = size(zeros(0,3) * zeros(3,2));",
  "A = [1 2; 3 4; 5 6];\nA(:, :) = [];\ns = size(A);",
  "a = rank([NaN 1; 0 1]);",
  "x = 5;\ns = size(x([1;1]));\nr = [1 2 3];\nt = size(r([1;2]));\nc = [1; 2; 3];\nu = size(c([1 2]));",
  "a = [round(2.5), round(-2.5), round(0.5)];",
  "a = int2str(2.5);\nb = round(single(2.5));",
  "a = linspace(1, 2, 1);",
  "a = [var(5), std(5), cov(5)];",
  "a = [any(NaN), all(NaN)];",
  "a = NaN^0;",
  "a = atan2(0, -0);",
  "a = hypot(Inf, NaN);",
  "a = str2double('1d3');\nb = str2double(5);",
  "a = strcat('a ', \"b\");\nb = strcat({'a '}, 'b ');",
  "a = isequal(@(x) x, @(x) x);\nb = isequal(\"a\", 1);",
  "a = size(unique([]));\nb = size(union([], [2 1]));",
  "a = mat2str(false(0,0));",
  "a = isnan(expm([NaN 1; 0 1]));",
  "a = quantile([1 2 Inf], 0.5);",
  "a = unwrap([0 NaN 7]);\nok = a(1) == 0 && isnan(a(2)) && abs(a(3) - 0.7168) < 5e-5;",
  "[x, fv, flag] = fminbnd(@(x) x.^2, 2, 1);",
  "a = int8(2) .^ -1;",
  "A = magic(3);\nA(1:3, 1:2) = [];",
  "a = class(tic);",
  "x = 'a';\ns = size(x([1;1]));\nt = true;\nu = size(t([1;1]));",
  "c = class(sort([true false]));",
  "a = trapz([]);",
];
for (const source of FORMS) record('form', source, () => runScript(source));
