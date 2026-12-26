/*
  Alisti Fuzzy

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Fuzzy logic: membership functions (trimf, gaussmf, pimf...), probor, defuzz, and Mamdani and Sugeno systems (mamfis,
 * sugfis, addInput, addOutput, addMF, addRule, evalfis, showrule, plotmf, gensurf). Names, call forms, defaults and
 * formulas are those of the documentation of MATLAB's Fuzzy Logic Toolbox (https://www.mathworks.com/help/fuzzy/).
 * Needs matrix.js, data.js, text.js, figure.js and cell.js. engine.js checks the number of values and calls these.
 * A system is a struct with the field names of MATLAB's mamfis: fis.Inputs(1).MembershipFunctions(2).Name. A Sugeno
 * system is one whose DefuzzificationMethod is wtaver or wtsum.
 * Tests: alisti/tests/fuzzy.test.js and test_fuzzy.py, with the reference in fuzzy_ref.py. */
(function (A) {
  'use strict';
  const M = () => A.matrix;
  // [fewest, most] values of each function.
  const FUNCTIONS = {
    trimf: [2, 2], trapmf: [2, 2], gaussmf: [2, 2], gauss2mf: [2, 2], gbellmf: [2, 2], sigmf: [2, 2], dsigmf: [2, 2],
    psigmf: [2, 2], smf: [2, 2], zmf: [2, 2], pimf: [2, 2], probor: [1, 1], defuzz: [3, 3], mamfis: [0, Infinity],
    sugfis: [0, Infinity], addInput: [1, 4], addOutput: [1, 4], addMF: [2, 8], addRule: [2, 2], evalfis: [2, 2],
    showrule: [1, 3], plotmf: [3, 4], gensurf: [1, 1],
  };
  // How many outputs a call can give.
  const OUTPUTS = { evalfis: 5, plotmf: 2, gensurf: 3 };

  // Membership functions of one value x with parameters p.
  const gauss = (x, s, c) => {
    const d = x - c;
    return Math.exp(-(d * d) / (2 * (s * s)));
  };
  const sig = (x, a, c) => 1 / (1 + Math.exp(-a * (x - c)));
  const rise = (x, a, b) => {
    if (Number.isNaN(x)) return 0;
    if (a === b) return x >= a ? 1 : 0;
    if (x <= a) return 0;
    if (x >= b) return 1;
    const [t, u] = [(x - a) / (b - a), (x - b) / (b - a)];
    return x <= (a + b) / 2 ? 2 * (t * t) : 1 - 2 * (u * u);
  };
  const fall = (x, a, b) => {
    if (Number.isNaN(x)) return 0;
    if (a === b) return x <= a ? 1 : 0;
    if (x <= a) return 1;
    if (x >= b) return 0;
    const [t, u] = [(x - a) / (b - a), (x - b) / (b - a)];
    return x <= (a + b) / 2 ? 1 - 2 * (t * t) : 2 * (u * u);
  };
  const MF = {
    // A foot on its peak (a = b or b = c) gives a straight side.
    trimf: (x, [a, b, c]) => (x === b ? 1 : x > a && x < b ? (x - a) / (b - a) : x > b && x < c ? (c - x) / (c - b) : 0),
    trapmf: (x, [a, b, c, d]) => {
      const up = x >= b ? 1 : x > a ? (x - a) / (b - a) : 0;
      const down = x <= c ? 1 : x < d ? (d - x) / (d - c) : 0;
      return Math.min(up, down);
    },
    gaussmf: (x, [s, c]) => gauss(x, s, c),
    // Each Gaussian gives one side: 1 past its center.
    gauss2mf: (x, [s1, c1, s2, c2]) => (x >= c1 ? 1 : gauss(x, s1, c1)) * (x <= c2 ? 1 : gauss(x, s2, c2)),
    gbellmf: (x, [a, b, c]) => 1 / (1 + A.arithmetic.pow(Math.abs((x - c) / a), 2 * b)),
    sigmf: (x, [a, c]) => sig(x, a, c),
    dsigmf: (x, [a1, c1, a2, c2]) => Math.abs(sig(x, a1, c1) - sig(x, a2, c2)),
    psigmf: (x, [a1, c1, a2, c2]) => sig(x, a1, c1) * sig(x, a2, c2),
    smf: (x, [a, b]) => rise(x, a, b),
    zmf: (x, [a, b]) => fall(x, a, b),
    pimf: (x, [a, b, c, d]) => rise(x, a, b) * fall(x, c, d),
  };
  const COUNT = { trimf: 3, trapmf: 4, gaussmf: 2, gauss2mf: 4, gbellmf: 3, sigmf: 2, dsigmf: 4, psigmf: 4, smf: 2, zmf: 2, pimf: 4 };
  // Whether the parameters make sense: the right number, all finite, feet in order, widths not 0.
  const fits = (type, p) => {
    if (p.length !== COUNT[type] || !p.every(Number.isFinite)) return false;
    switch (type) {
      case 'trimf': return p[0] <= p[1] && p[1] <= p[2];
      case 'trapmf': case 'pimf': return p[0] <= p[1] && p[2] <= p[3];
      case 'smf': case 'zmf': return p[0] <= p[1];
      case 'gaussmf': case 'gbellmf': return p[0] !== 0;
      case 'gauss2mf': return p[0] !== 0 && p[2] !== 0;
      default: return true;
    }
  };

  // The real numbers of v, row by row, or an error of the engine for what is not one.
  const numbers = (v, bad) => {
    const mm = M();
    if (mm.isFn(v)) bad('fnop');
    if (mm.isCell(v)) bad('cellop');
    if (mm.isStruct(v)) bad('structop');
    if (mm.isStr(v)) bad('strop');
    if (mm.isChar(v)) bad('text');
    if (mm.isComplex(v)) bad('complex');
    return Array.from(mm.values(v));
  };
  const shaped = (v, data) => {
    const mm = M();
    const [r, c] = mm.shape(v);
    return mm.tidy(new mm.Mat(r, c, Float64Array.from(data)));
  };
  const table = (rows, cols, at) => M().tidy(new (M().Mat)(rows, cols, Float64Array.from({ length: rows * cols }, (_, k) => at(Math.floor(k / cols), k % cols))));
  const list = (values) => (values.length ? M().row(Float64Array.from(values)) : M().empty());
  const sum = (values) => A.data.pairwise(Float64Array.from(values), 0, values.length, 1);

  // The ways to combine degrees. probor is the probabilistic OR, a + b - ab.
  const or2 = (a, b) => a + b - a * b;
  const COMBINE = {
    min: (v) => v.reduce((a, b) => Math.min(a, b)), max: (v) => v.reduce((a, b) => Math.max(a, b)),
    prod: (v) => v.reduce((a, b) => a * b), probor: (v) => v.reduce(or2), sum: (v) => v.reduce((a, b) => a + b),
  };

  // One value for the set whose degree at x[k] is mf[k], or null when every degree is 0.
  const DEFUZZ = ['centroid', 'bisector', 'mom', 'som', 'lom'];
  const defuzz = (x, mf, method) => {
    const area = sum(mf);
    if (!(area > 0)) return null;
    if (method === 'centroid') return sum(mf.map((y, k) => y * x[k])) / area;
    if (method === 'bisector') {
      // The first point where the area so far reaches half of it.
      let run = 0;
      const at = mf.findIndex((y) => { run += y; return run >= area / 2; });
      return x[at < 0 ? x.length - 1 : at];
    }
    const top = mf.reduce((a, b) => Math.max(a, b));
    const peak = x.filter((_, k) => mf[k] === top);
    if (method === 'som') return peak.reduce((a, b) => Math.min(a, b));
    if (method === 'lom') return peak.reduce((a, b) => Math.max(a, b));
    return sum(peak) / peak.length;
  };

  // The methods a system takes, by field.
  const METHODS = {
    AndMethod: ['min', 'prod'], OrMethod: ['max', 'probor'], ImplicationMethod: ['min', 'prod'],
    AggregationMethod: ['max', 'probor', 'sum'], DefuzzificationMethod: DEFUZZ,
  };
  const SUGENO = { AndMethod: ['min', 'prod'], OrMethod: ['max', 'probor'], ImplicationMethod: ['prod'], AggregationMethod: ['sum'],
    DefuzzificationMethod: ['wtaver', 'wtsum'] };
  const isSugeno = (fis) => SUGENO.DefuzzificationMethod.includes(fis.methods.DefuzzificationMethod);
  const NAME = /^\w+$/;
  const wordOf = (v) => A.cell.wordOf(v);

  // A system as a plain object, read from its struct: { name, methods, inputs, outputs, rules }. Its fields may have
  // been set by hand, so each one is checked.
  const read = (v, bad) => {
    const mm = M();
    if (mm.isFn(v) || !mm.isStruct(v) || v.list.length !== 1) bad('fisarg');
    const records = (s, names) => {
      if (mm.isMat(s) && !mm.isChar(s) && !mm.numel(s)) return [];
      if (!mm.isStruct(s) || !names.every((n) => s.fields.includes(n))) bad('fisarg');
      return mm.listF(s).map((rec) => Object.fromEntries(names.map((n) => [n, rec[s.fields.indexOf(n)]])));
    };
    const word = (x) => {
      const w = wordOf(x);
      if (w === null) bad('fisarg');
      return w;
    };
    const real = (x, count = null) => {
      if (mm.isFn(x) || mm.isBox(x) || mm.isChar(x) || mm.isComplex(x)) bad('fisarg');
      const d = Array.from(mm.values(x));
      if (!d.every(Number.isFinite) || (count !== null && d.length !== count)) bad('fisarg');
      return d;
    };
    const [top] = records(v, ['Name', ...Object.keys(METHODS), 'Inputs', 'Outputs', 'Rules']);
    const fis = { name: word(top.Name), methods: Object.fromEntries(Object.keys(METHODS).map((k) => [k, word(top[k])])) };
    const allowed = isSugeno(fis) ? SUGENO : METHODS;
    for (const k of Object.keys(METHODS)) if (!allowed[k].includes(fis.methods[k])) bad('fisarg');
    const vars = (s) => records(s, ['Name', 'Range', 'MembershipFunctions']).map((r) => {
      const range = real(r.Range, 2);
      if (!(range[0] < range[1])) bad('fisarg');
      const mfs = records(r.MembershipFunctions, ['Name', 'Type', 'Parameters']).map((m) => ({ name: word(m.Name), type: word(m.Type), params: real(m.Parameters) }));
      return { name: word(r.Name), range, mfs };
    });
    fis.inputs = vars(top.Inputs);
    fis.outputs = vars(top.Outputs);
    for (const x of fis.inputs) for (const m of x.mfs) if (!M_OK(fis, m, false)) bad('fisarg');
    for (const x of fis.outputs) for (const m of x.mfs) if (!M_OK(fis, m, true)) bad('fisarg');
    fis.rules = records(top.Rules, ['Antecedent', 'Consequent', 'Weight', 'Connection']).map((r) => ({
      ant: real(r.Antecedent, fis.inputs.length), con: real(r.Consequent, fis.outputs.length), weight: real(r.Weight, 1)[0], conn: real(r.Connection, 1)[0],
    }));
    if (!fis.rules.every((r) => ruleFits(fis, r))) bad('fisarg');
    return fis;
  };
  // Whether a membership function works where it is: outputs of a Sugeno system take constant, or linear with one
  // number for each input and the constant last.
  const M_OK = (fis, m, output) => {
    if (output && isSugeno(fis)) return m.params.length === (m.type === 'constant' ? 1 : m.type === 'linear' ? fis.inputs.length + 1 : -1) && m.params.every(Number.isFinite);
    return Object.hasOwn(MF, m.type) && fits(m.type, m.params);
  };
  const ruleFits = (fis, r) => {
    const good = (index, vars) => index.every((k, j) => Number.isInteger(k) && Math.abs(k) <= vars[j].mfs.length) && index.some((k) => k !== 0);
    return good(r.ant, fis.inputs) && good(r.con, fis.outputs) && !(isSugeno(fis) && r.con.some((k) => k < 0))
      && r.weight >= 0 && r.weight <= 1 && (r.conn === 1 || r.conn === 2);
  };
  // The text of a rule: symbolic, or with parens as showrule writes it, or verbose.
  const ruleText = (fis, r, form) => {
    const part = (vars, index, output) => index.map((k, j) => {
      if (!k) return null;
      const mf = vars[j].mfs[Math.abs(k) - 1].name;
      const op = form === 'verbose' ? (k < 0 ? ' is not ' : ' is ') : k < 0 ? '~=' : output ? '=' : '==';
      const text = vars[j].name + op + mf;
      return form === 'symbolic' ? text : '(' + text + ')';
    }).filter((t) => t !== null);
    const join = form === 'verbose' ? (r.conn === 2 ? ' or ' : ' and ') : r.conn === 2 ? ' | ' : ' & ';
    const [a, c] = [part(fis.inputs, r.ant, false).join(join), part(fis.outputs, r.con, true).join(', ')];
    const end = ' (' + A.text.num2str(r.weight) + ')';
    return form === 'verbose' ? 'If ' + a + ' then ' + c + end : a + ' => ' + c + end;
  };
  // The struct of a system.
  const build = (fis) => {
    const mm = M();
    const records = (fields, rows) => (rows.length ? new mm.Struct(1, rows.length, fields, rows) : new mm.Struct(0, 0, fields, []));
    const vars = (vs) => records(['Name', 'Range', 'MembershipFunctions'], vs.map((v) => [mm.str(v.name), list(v.range),
      records(['Name', 'Type', 'Parameters'], v.mfs.map((m) => [mm.str(m.name), mm.str(m.type), list(m.params)]))]));
    const rules = records(['Description', 'Antecedent', 'Consequent', 'Weight', 'Connection'],
      fis.rules.map((r) => [mm.str(ruleText(fis, r, 'symbolic')), list(r.ant), list(r.con), r.weight, r.conn]));
    const keys = Object.keys(METHODS);
    return new mm.Struct(1, 1, ['Name', ...keys, 'DisableStructuralChecks', 'Inputs', 'Outputs', 'Rules'],
      [[mm.str(fis.name), ...keys.map((k) => mm.str(fis.methods[k])), new mm.Mat(1, 1, Float64Array.of(0), false, true), vars(fis.inputs), vars(fis.outputs), rules]]);
  };

  // Pairs of an option and its value at the end of a call: { name: value }, each name once and in names.
  const options = (args, names, bad) => {
    if (args.length % 2) bad('fuzzyopt');
    const out = {};
    for (let i = 0; i < args.length; i += 2) {
      const word = wordOf(args[i]);
      const key = word === null ? undefined : names.find((n) => n.toLowerCase() === word.toLowerCase());
      if (key === undefined || Object.hasOwn(out, key)) bad('fuzzyopt');
      out[key] = args[i + 1];
    }
    return out;
  };
  const text = (v, bad) => {
    const w = wordOf(v);
    if (w === null) bad('onetext');
    return w;
  };
  // A name for something new: letters, digits and _, so a rule can hold it, and not taken yet.
  const fresh = (v, taken, stem, bad) => {
    if (v === undefined) {
      let k = taken.length + 1;
      while (taken.includes(stem + k)) k++;
      return stem + k;
    }
    const name = text(v, bad);
    if (!NAME.test(name)) bad('fuzzyword');
    if (taken.includes(name)) bad('fuzzytwice', name);
    return name;
  };

  const create = (sugeno, args, bad) => {
    const allowed = sugeno ? SUGENO : METHODS;
    const opts = options(args, ['Name', ...Object.keys(METHODS)], bad);
    const methods = sugeno
      ? { AndMethod: 'prod', OrMethod: 'probor', ImplicationMethod: 'prod', AggregationMethod: 'sum', DefuzzificationMethod: 'wtaver' }
      : { AndMethod: 'min', OrMethod: 'max', ImplicationMethod: 'min', AggregationMethod: 'max', DefuzzificationMethod: 'centroid' };
    for (const k of Object.keys(METHODS)) {
      if (!Object.hasOwn(opts, k)) continue;
      methods[k] = text(opts[k], bad);
      if (!allowed[k].includes(methods[k])) bad('fuzzyopt');
    }
    return build({ name: Object.hasOwn(opts, 'Name') ? text(opts.Name, bad) : 'fis', methods, inputs: [], outputs: [], rules: [] });
  };
  // addInput(fis), addInput(fis, range) and 'Name' at the end; the same for addOutput.
  const addVar = (args, output, bad) => {
    const fis = read(args[0], bad);
    let rest = args.slice(1);
    let range = [0, 1];
    if (rest.length % 2) {
      range = numbers(rest[0], bad);
      if (range.length !== 2 || !range.every(Number.isFinite) || !(range[0] < range[1])) bad('fuzzyrange');
      rest = rest.slice(1);
    }
    const opts = options(rest, ['Name'], bad);
    const vars = output ? fis.outputs : fis.inputs;
    vars.push({ name: fresh(opts.Name, vars.map((v) => v.name), output ? 'output' : 'input', bad), range, mfs: [] });
    // A rule made before leaves the new variable out.
    for (const r of fis.rules) (output ? r.con : r.ant).push(0);
    // linear has a number for each input, so a new input comes with a 0 before the constant.
    if (!output && isSugeno(fis)) for (const v of fis.outputs) for (const m of v.mfs) if (m.type === 'linear') m.params.splice(-1, 0, 0);
    return build(fis);
  };
  // addMF(fis, variable), addMF(fis, variable, type, parameters), then 'Name' and 'VariableType'.
  const addMF = (args, bad) => {
    const fis = read(args[0], bad);
    const where = text(args[1], bad);
    let rest = args.slice(2);
    let type = 'trimf';
    let params = [0, 0.5, 1];
    const first = rest.length ? text(rest[0], bad) : null;
    if (first !== null && !['name', 'variabletype'].includes(first.toLowerCase())) {
      if (rest.length < 2) bad('mfparams');
      type = first;
      params = numbers(rest[1], bad);
      rest = rest.slice(2);
    }
    const opts = options(rest, ['Name', 'VariableType'], bad);
    const side = opts.VariableType === undefined ? null : text(opts.VariableType, bad);
    if (side !== null && side !== 'input' && side !== 'output') bad('fuzzyopt');
    const inInput = side === 'output' ? undefined : fis.inputs.find((v) => v.name === where);
    const variable = inInput || (side === 'input' ? undefined : fis.outputs.find((v) => v.name === where));
    if (!variable) bad('fuzzyname', where);
    // An input and an output can share a name, and then VariableType tells which.
    if (side === null && inInput && fis.outputs.some((v) => v.name === where)) bad('fuzzytwice', where);
    const levels = !inInput && isSugeno(fis);
    if (levels ? type !== 'constant' && type !== 'linear' : !Object.hasOwn(MF, type)) bad('mftype', type);
    if (!M_OK(fis, { type, params }, !inInput)) bad('mfparams', type);
    variable.mfs.push({ name: fresh(opts.Name, variable.mfs.map((m) => m.name), 'mf', bad), type, params });
    return build(fis);
  };

  // A rule from its text, symbolic (a==x & b~=y => c=z (0.5)) or verbose (If a is x and b is not y then c is z).
  const parseRule = (fis, source, bad) => {
    let rule = source.trim();
    let weight = 1;
    const tail = /\(\s*(\d+\.?\d*|\.\d+)\s*\)$/.exec(rule);
    if (tail) {
      weight = Number(tail[1]);
      rule = rule.slice(0, tail.index).trim();
    }
    const symbolic = rule.includes('=>');
    let sides;
    if (symbolic) sides = rule.split('=>');
    else {
      const m = /^if\b(.*)\bthen\b(.*)$/i.exec(rule);
      sides = m ? [m[1], m[2]] : [];
    }
    if (sides.length !== 2) bad('ruletext', source);
    const [before, after] = sides;
    const joins = symbolic ? /[&|]/g : /\b(?:and|or)\b/gi;
    const used = new Set((before.match(joins) || []).map((j) => j.toLowerCase()));
    if (used.size > 1) bad('ruletext', source);
    const conn = used.has('|') || used.has('or') ? 2 : 1;
    const side = (parts, vars, equal) => {
      const index = vars.map(() => 0);
      const form = symbolic ? new RegExp('^(\\(?)\\s*(\\w+)\\s*(~=|' + equal + ')\\s*(\\w+)\\s*(\\)?)$') : /^(\(?)\s*(\w+)\s+is\s+(not\s+)?(\w+)\s*(\)?)$/i;
      for (const p of parts) {
        const m = form.exec(p.trim());
        if (!m || Boolean(m[1]) !== Boolean(m[5])) bad('ruletext', source);
        const j = vars.findIndex((v) => v.name === m[2]);
        if (j < 0) bad('fuzzyname', m[2]);
        const k = vars[j].mfs.findIndex((f) => f.name === m[4]);
        if (k < 0) bad('fuzzyname', m[4]);
        if (index[j]) bad('ruletext', source);
        index[j] = m[3] && m[3] !== equal ? -(k + 1) : k + 1;
      }
      return index;
    };
    const r = { ant: side(before.split(joins), fis.inputs, '=='), con: side(after.split(','), fis.outputs, '='), weight, conn };
    if (!ruleFits(fis, r)) bad('ruletext', source);
    return r;
  };
  const addRule = (args, bad) => {
    const mm = M();
    const fis = read(args[0], bad);
    const v = args[1];
    if (!mm.isFn(v) && (mm.isChar(v) || mm.isStr(v) || mm.isCell(v))) {
      const items = mm.isChar(v) ? [wordOf(v)] : mm.isStr(v) ? mm.listF(v) : mm.listF(v).map(wordOf);
      if (items.includes(null)) bad('onetext');
      for (const s of items) fis.rules.push(parseRule(fis, s, bad));
      return build(fis);
    }
    // One row for each rule: an index for each input and each output, the weight, and 1 (and) or 2 (or).
    const d = numbers(v, bad);
    const [rows, cols] = mm.shape(v);
    const [ni, no] = [fis.inputs.length, fis.outputs.length];
    if (cols !== ni + no + 2) bad('rulematrix');
    for (let i = 0; i < rows; i++) {
      const row = d.slice(i * cols, (i + 1) * cols);
      const r = { ant: row.slice(0, ni), con: row.slice(ni, ni + no), weight: row[ni + no], conn: row[ni + no + 1] };
      if (!ruleFits(fis, r)) bad('rulematrix');
      fis.rules.push(r);
    }
    return build(fis);
  };

  // The points where the sets of an output are sampled, as MATLAB.
  const POINTS = 101;
  const space = (range, n) => Array.from(M().values(M().linspaceNp(range[0], range[1], n)));
  // One row of inputs: { out, degrees, rules, total, firing }, the five outputs of evalfis.
  const infer = (fis, x) => {
    const { methods } = fis;
    const mu = (m, v) => MF[m.type](v, m.params);
    const degrees = fis.rules.map((r) => r.ant.map((k, j) => {
      // An input the rule leaves out changes nothing: 1 with and, 0 with or.
      if (!k) return r.conn === 1 ? 1 : 0;
      const y = mu(fis.inputs[j].mfs[Math.abs(k) - 1], x[j]);
      return k < 0 ? 1 - y : y;
    }));
    const firing = fis.rules.map((r, i) => r.weight * COMBINE[r.conn === 1 ? methods.AndMethod : methods.OrMethod](degrees[i].filter((_, j) => r.ant[j])));
    const middle = ([lo, hi]) => (lo + hi) / 2;
    if (isSugeno(fis)) {
      const level = (m) => (m.type === 'constant' ? m.params[0] : [...x.map((v, j) => m.params[j] * v), m.params[x.length]].reduce((a, b) => a + b));
      const rules = fis.outputs.map((o, q) => fis.rules.map((r, i) => (r.con[q] ? firing[i] * level(o.mfs[r.con[q] - 1]) : 0)));
      const total = rules.map(sum);
      const out = fis.outputs.map((o, q) => {
        const w = sum(firing.map((f, i) => (fis.rules[i].con[q] ? f : 0)));
        if (!(w > 0)) return middle(o.range);
        return methods.DefuzzificationMethod === 'wtsum' ? total[q] : total[q] / w;
      });
      return { out, degrees, rules, total, firing };
    }
    const cut = COMBINE[methods.ImplicationMethod];
    const rules = [];
    const total = fis.outputs.map((o, q) => {
      const points = space(o.range, POINTS);
      const sets = fis.rules.map((r, i) => {
        const k = r.con[q];
        if (!k) return points.map(() => 0);
        return points.map((p) => {
          const y = mu(o.mfs[Math.abs(k) - 1], p);
          return cut([firing[i], k < 0 ? 1 - y : y]);
        });
      });
      rules.push(...sets);
      return points.map((_, p) => (sets.length ? COMBINE[methods.AggregationMethod](sets.map((s) => s[p])) : 0));
    });
    const out = fis.outputs.map((o, q) => {
      const y = defuzz(space(o.range, POINTS), total[q], methods.DefuzzificationMethod);
      return y === null ? middle(o.range) : y;
    });
    return { out, degrees, rules, total, firing };
  };
  const ready = (fis, bad) => {
    if (!fis.inputs.length || !fis.outputs.length) bad('fisempty');
  };
  const evalfis = (args, n, bad) => {
    const mm = M();
    const fis = read(args[0], bad);
    ready(fis, bad);
    const d = numbers(args[1], bad);
    const [rows, cols] = mm.shape(args[1]);
    const ni = fis.inputs.length;
    if (cols !== ni || !rows) bad('fuzzyinput', fis.name, ni);
    if (!d.every(Number.isFinite)) bad('finite');
    const all = Array.from({ length: rows }, (_, i) => infer(fis, d.slice(i * cols, (i + 1) * cols)));
    const out = table(rows, fis.outputs.length, (i, j) => all[i].out[j]);
    if (n < 2) return [out];
    // The other outputs are of the last row of inputs, as MATLAB.
    const { degrees, rules, total, firing } = all[rows - 1];
    const nr = fis.rules.length;
    const down = (columns, length) => table(length, columns.length, (i, j) => columns[j][i]);
    return [out, table(nr, ni, (i, j) => degrees[i][j]), down(rules, isSugeno(fis) ? nr : POINTS),
      isSugeno(fis) ? list(total) : down(total, POINTS), table(nr, 1, (i) => firing[i])];
  };

  // showrule(fis) and showrule(fis, 'Format', 'symbolic'): a row of char for each rule.
  const showrule = (args, bad) => {
    const mm = M();
    const fis = read(args[0], bad);
    const opts = options(args.slice(1), ['Format'], bad);
    const form = opts.Format === undefined ? 'verbose' : text(opts.Format, bad);
    if (form !== 'verbose' && form !== 'symbolic') bad('fuzzyopt');
    const lines = fis.rules.map((r, i) => (i + 1) + '. ' + ruleText(fis, r, form === 'verbose' ? 'verbose' : 'parens'));
    if (!lines.length) return mm.text('');
    const width = lines.reduce((most, s) => Math.max(most, s.length), 0);
    return new mm.Mat(lines.length, width, mm.codes(lines.map((s) => s.padEnd(width, ' ')).join('')), true);
  };

  // The curves of plotmf(fis, 'input', 1) and plotmf(fis, 'output', 1, points): { x, curves, variable }.
  const curves = (args, bad) => {
    const fis = read(args[0], bad);
    const side = text(args[1], bad);
    if (side !== 'input' && side !== 'output') bad('fuzzyopt');
    const vars = side === 'input' ? fis.inputs : fis.outputs;
    const [k] = numbers(args[2], bad);
    if (M().numel(args[2]) !== 1 || !Number.isInteger(k) || k < 1 || k > vars.length) bad('fuzzyindex');
    if (side === 'output' && isSugeno(fis)) bad('sugenomf');
    const [n] = args.length > 3 ? numbers(args[3], bad) : [181];
    if (args.length > 3 && (M().numel(args[3]) !== 1 || !Number.isInteger(n) || n < 2 || n > 10000)) bad('fuzzyindex');
    const variable = vars[k - 1];
    if (!variable.mfs.length) bad('fisempty');
    const x = space(variable.range, n);
    return { x, variable, curves: variable.mfs.map((m) => x.map((v) => MF[m.type](v, m.params))) };
  };
  // The surface of gensurf(fis): the first output against the first two inputs, 15 points each, the other inputs at the
  // middle of their range. With one input, a curve.
  const GRID = 15;
  const surface = (args, bad) => {
    const fis = read(args[0], bad);
    ready(fis, bad);
    const [a, b] = fis.inputs;
    const x = space(a.range, GRID);
    const y = b ? space(b.range, GRID) : [0];
    const rest = fis.inputs.slice(2).map((v) => (v.range[0] + v.range[1]) / 2);
    const z = y.map((q) => x.map((p) => infer(fis, b ? [p, q, ...rest] : [p]).out[0]));
    return { x, y, z, a, b, o: fis.outputs[0] };
  };

  // The outputs of a call. bad(code, text, count) stops with that error.
  const run = (name, args, n, bad) => {
    if (Object.hasOwn(MF, name)) {
      const x = numbers(args[0], bad);
      const p = numbers(args[1], bad);
      if (!fits(name, p)) bad('mfparams', name);
      return [shaped(args[0], x.map((v) => MF[name](v, p)))];
    }
    switch (name) {
      case 'probor': {
        // Down each column. One row stays as it is, as MATLAB.
        const d = numbers(args[0], bad);
        const [rows, cols] = M().shape(args[0]);
        if (rows < 2) return [shaped(args[0], d)];
        return [table(1, cols, (_, j) => COMBINE.probor(Array.from({ length: rows }, (__, i) => d[i * cols + j])))];
      }
      case 'defuzz': {
        const [x, mf] = [numbers(args[0], bad), numbers(args[1], bad)];
        const method = text(args[2], bad);
        if (!DEFUZZ.includes(method)) bad('defuzztype');
        if (!M().isVector(args[0]) || !M().isVector(args[1]) || x.length !== mf.length) bad('samesize');
        if (!x.every(Number.isFinite) || !mf.every(Number.isFinite)) bad('finite');
        const y = defuzz(x, mf, method);
        if (y === null) bad('zeroarea');
        return [y];
      }
      case 'mamfis': case 'sugfis': return [create(name === 'sugfis', args, bad)];
      case 'addInput': case 'addOutput': return [addVar(args, name === 'addOutput', bad)];
      case 'addMF': return [addMF(args, bad)];
      case 'addRule': return [addRule(args, bad)];
      case 'evalfis': return evalfis(args, n, bad);
      case 'showrule': return [showrule(args, bad)];
      case 'plotmf': {
        const c = curves(args, bad);
        const wide = c.curves.length;
        return [table(c.x.length, wide, (i) => c.x[i]), table(c.x.length, wide, (i, j) => c.curves[j][i])];
      }
      default: {
        const s = surface(args, bad);
        if (!s.b) return [list(s.x), list(s.z[0]), M().empty()];
        return [table(GRID, GRID, (_, j) => s.x[j]), table(GRID, GRID, (i) => s.y[i]), table(GRID, GRID, (i, j) => s.z[i][j])];
      }
    }
  };
  // plotmf and gensurf alone on a line: { draw, figure }, the plot and its labels.
  const PLOTS = new Set(['plotmf', 'gensurf']);
  const plot = (name, args, bad) => {
    const spec = A.figure.lineSpec('');
    if (name === 'plotmf') {
      const c = curves(args, bad);
      if (c.curves.length > 9) bad('lines9', name, c.curves.length);
      const x = Float64Array.from(c.x);
      return { draw: { kind: 'plot', series: c.curves.map((y) => ({ x, y: Float64Array.from(y), spec })) },
        figure: { xlabel: c.variable.name, ylabel: 'Degree of membership', legend: c.variable.mfs.map((m) => m.name) } };
    }
    const s = surface(args, bad);
    if (!s.b) {
      return { draw: { kind: 'plot', series: [{ x: Float64Array.from(s.x), y: Float64Array.from(s.z[0]), spec }] }, figure: { xlabel: s.a.name, ylabel: s.o.name } };
    }
    const grid = (at) => Float64Array.from({ length: GRID * GRID }, (_, k) => at(Math.floor(k / GRID), k % GRID));
    return { draw: { kind: 'surf', series: [{ x: grid((_, j) => s.x[j]), y: grid((i) => s.y[i]), z: grid((i, j) => s.z[i][j]), rows: GRID, cols: GRID }] },
      figure: { xlabel: s.a.name, ylabel: s.b.name, zlabel: s.o.name } };
  };

  A.fuzzy = { FUNCTIONS, OUTPUTS, PLOTS, MF, run, plot };
})(globalThis.Alisti = globalThis.Alisti || {});
