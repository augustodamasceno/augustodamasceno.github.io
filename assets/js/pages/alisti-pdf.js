/*
  Alisti PDF Export

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Turns a plot's SVG into a one-page vector PDF: paths, lines, rectangles and circles as PDF paths, text in the
   standard PDF fonts (Helvetica and Courier), and the clip box of each axes. The SVG must be in the document, so each
   element has its computed style and its place on the page. One SVG pixel is 0.75 pt, 1/96 of an inch, as CSS. */
(() => {
  const PT = 0.75;
  // A PDF number is a plain decimal, with no exponent, and readers take it up to about 32767: a larger one is cut
  // there. What is not a number is written as 0, and a point that has one is left out of its line (pathOps).
  const LIMIT = 32767;
  const num = (x) => {
    if (Number.isNaN(x)) return '0';
    const r = Math.round(Math.max(-LIMIT, Math.min(LIMIT, x)) * 1000) / 1000;
    return Object.is(r, -0) ? '0' : String(r);
  };

  // A CSS color as PDF numbers from 0 to 1, or null for none or fully see-through.
  const color = (css) => {
    const m = /rgba?\(([^)]+)\)/.exec(css || '');
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    if (p.length > 3 && p[3] === 0) return null;
    return p.slice(0, 3).map((c) => num(c / 255)).join(' ');
  };

  // Path data as absolute commands with cubic curves: M, L, C and Z.
  const parsePath = (d) => {
    const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
    const out = [];
    let i = 0;
    let cmd = '';
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    let qx = null;
    let qy = null;
    const n = () => parseFloat(tokens[i++]);
    const cubic = (x1, y1, x2, y2, x3, y3) => { out.push(['C', x1, y1, x2, y2, x3, y3]); x = x3; y = y3; };
    // An arc as up to 4 cubic curves, from its end points (SVG 1.1, appendix F.6).
    const arc = (rx, ry, rot, large, sweep, x2, y2) => {
      if (rx === 0 || ry === 0) { out.push(['L', x2, y2]); x = x2; y = y2; return; }
      const phi = (rot * Math.PI) / 180;
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      const dx = (x - x2) / 2;
      const dy = (y - y2) / 2;
      const x1p = cos * dx + sin * dy;
      const y1p = -sin * dx + cos * dy;
      rx = Math.abs(rx);
      ry = Math.abs(ry);
      const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
      if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
      const sign = large === sweep ? -1 : 1;
      const top = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
      const co = sign * Math.sqrt(Math.max(0, top / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
      const cxp = (co * rx * y1p) / ry;
      const cyp = (-co * ry * x1p) / rx;
      const cx = cos * cxp - sin * cyp + (x + x2) / 2;
      const cy = sin * cxp + cos * cyp + (y + y2) / 2;
      const angle = (ux, uy, vx, vy) => {
        const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
        return a;
      };
      const t1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
      let dt = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
      if (!sweep && dt > 0) dt -= 2 * Math.PI;
      if (sweep && dt < 0) dt += 2 * Math.PI;
      const parts = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9) || 1;
      const step = dt / parts;
      const k = (4 / 3) * Math.tan(step / 4);
      const at = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
      const tangent = (t) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
      let t = t1;
      for (let p = 0; p < parts; p++) {
        const [ax, ay] = at(t);
        const [adx, ady] = tangent(t);
        const [bx, by] = p === parts - 1 ? [x2, y2] : at(t + step);
        const [bdx, bdy] = tangent(t + step);
        cubic(ax + k * adx, ay + k * ady, bx - k * bdx, by - k * bdy, bx, by);
        t += step;
      }
    };
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const ox = rel ? x : 0;
      const oy = rel ? y : 0;
      const C = cmd.toUpperCase();
      if (C !== 'Q' && C !== 'T') { qx = null; qy = null; }
      if (C === 'M') {
        x = ox + n(); y = oy + n(); sx = x; sy = y;
        out.push(['M', x, y]);
        cmd = rel ? 'l' : 'L'; // more pairs after M are lines
      } else if (C === 'L') { x = ox + n(); y = oy + n(); out.push(['L', x, y]); }
      else if (C === 'H') { x = ox + n(); out.push(['L', x, y]); }
      else if (C === 'V') { y = oy + n(); out.push(['L', x, y]); }
      else if (C === 'C') { const a = [ox + n(), oy + n(), ox + n(), oy + n(), ox + n(), oy + n()]; cubic(...a); }
      else if (C === 'Q' || C === 'T') {
        const [cx, cy] = C === 'Q' ? [ox + n(), oy + n()] : qx === null ? [x, y] : [2 * x - qx, 2 * y - qy];
        const ex = ox + n();
        const ey = oy + n();
        cubic(x + (2 / 3) * (cx - x), y + (2 / 3) * (cy - y), ex + (2 / 3) * (cx - ex), ey + (2 / 3) * (cy - ey), ex, ey);
        qx = cx; qy = cy;
      } else if (C === 'A') {
        const rx = n(); const ry = n(); const rot = n(); const large = n(); const sweep = n();
        arc(rx, ry, rot, large, sweep, ox + n(), oy + n());
      } else if (C === 'Z') { out.push(['Z']); x = sx; y = sy; }
      else i++; // a command this reader does not know: skip a number
    }
    return out;
  };
  // A point that is not a number breaks the line there: the next point starts a new piece.
  const pathOps = (cmds) => {
    const out = [];
    let pen = false;
    for (const c of cmds) {
      if (c[0] === 'Z') {
        if (pen) out.push('h');
      } else if (c.slice(1).some((v) => !Number.isFinite(v))) {
        pen = false;
      } else {
        if (c[0] === 'M' || !pen) out.push(`${num(c[c.length - 2])} ${num(c[c.length - 1])} m`);
        else if (c[0] === 'L') out.push(`${num(c[1])} ${num(c[2])} l`);
        else out.push(`${c.slice(1).map(num).join(' ')} c`);
        pen = true;
      }
    }
    return out.join('\n');
  };

  // Text in WinAnsiEncoding, the encoding of the standard fonts. Letters it lacks become ?.
  const WIN = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139,
    'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154,
    '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159, '−': 45 };
  const pdfString = (s) => {
    let out = '(';
    for (const ch of s) {
      let c = WIN[ch] ?? ch.codePointAt(0);
      if (c > 255 || (c > 126 && c < 160 && !Object.values(WIN).includes(c))) c = 63;
      if (c === 40 || c === 41 || c === 92) out += `\\${String.fromCharCode(c)}`;
      else if (c < 32 || c > 126) out += `\\${c.toString(8).padStart(3, '0')}`;
      else out += String.fromCharCode(c);
    }
    return `${out})`;
  };

  // The standard font closest to the page's: Courier for monospace text, Helvetica for the rest.
  const FONTS = { F1: 'Helvetica', F2: 'Helvetica-Bold', F3: 'Courier', F4: 'Courier-Bold' };
  const fontOf = (cs) => {
    const mono = /mono|courier/i.test(cs.fontFamily);
    const bold = parseInt(cs.fontWeight, 10) >= 600;
    return mono ? (bold ? 'F4' : 'F3') : bold ? 'F2' : 'F1';
  };
  const measure = document.createElement('canvas').getContext('2d');
  const widthOf = (text, font, size) => {
    if (font === 'F3' || font === 'F4') return 0.6 * size * [...text].length; // Courier: every letter 0.6 em
    measure.font = `${font === 'F2' ? 'bold ' : ''}${size}px Helvetica, Arial, "Liberation Sans", sans-serif`;
    return measure.measureText(text).width;
  };

  // The matrix from an element's own space to the root SVG's space, as PDF's a b c d e f.
  const matrixOf = (node, root) => {
    const m = root.getScreenCTM().inverse().multiply(node.getScreenCTM());
    return [m.a, m.b, m.c, m.d, m.e, m.f].map(num).join(' ');
  };

  const paint = (cs, line = false) => {
    const fill = line || cs.fill === 'none' ? null : color(cs.fill);
    const stroke = cs.stroke === 'none' ? null : color(cs.stroke);
    const width = parseFloat(cs.strokeWidth) || 0;
    const ops = [];
    if (fill) ops.push(`${fill} rg`);
    if (stroke && width > 0) {
      ops.push(`${stroke} RG`, `${num(width)} w`);
      ops.push(`${{ butt: 0, round: 1, square: 2 }[cs.strokeLinecap] ?? 0} J`, `${{ miter: 0, round: 1, bevel: 2 }[cs.strokeLinejoin] ?? 0} j`);
      const dash = cs.strokeDasharray && cs.strokeDasharray !== 'none' ? cs.strokeDasharray.split(/[\s,]+/).map(parseFloat).filter((v) => v >= 0) : [];
      ops.push(`[${dash.map(num).join(' ')}] 0 d`);
    }
    const doStroke = Boolean(stroke && width > 0);
    const op = fill && doStroke ? 'B' : fill ? 'f' : doStroke ? 'S' : 'n';
    return { ops, op };
  };

  // The outline of a shape as PDF path operators, in its own space, or null for what is no shape.
  const outline = (node) => {
    const tag = node.localName;
    if (tag === 'path') return pathOps(parsePath(node.getAttribute('d') || ''));
    if (tag === 'line') return `${num(node.x1.baseVal.value)} ${num(node.y1.baseVal.value)} m ${num(node.x2.baseVal.value)} ${num(node.y2.baseVal.value)} l`;
    if (tag === 'rect') return `${num(node.x.baseVal.value)} ${num(node.y.baseVal.value)} ${num(node.width.baseVal.value)} ${num(node.height.baseVal.value)} re`;
    if (tag === 'circle' || tag === 'ellipse') {
      const cx = node.cx.baseVal.value;
      const cy = node.cy.baseVal.value;
      const rx = tag === 'circle' ? node.r.baseVal.value : node.rx.baseVal.value;
      const ry = tag === 'circle' ? rx : node.ry.baseVal.value;
      return pathOps(parsePath(`M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`));
    }
    if (tag === 'polyline' || tag === 'polygon') {
      const p = (node.getAttribute('points') || '').trim().split(/[\s,]+/).map(parseFloat);
      let d = '';
      for (let k = 0; k + 1 < p.length; k += 2) d += `${k ? 'L' : 'M'}${p[k]} ${p[k + 1]}`;
      return pathOps(parsePath(tag === 'polygon' ? `${d}Z` : d));
    }
    return null;
  };

  // The drawing of one element and its children, in the root's space flipped to PDF's (y up).
  const draw = (node, root, out, fonts) => {
    if (node.nodeType !== 1) return;
    const cs = getComputedStyle(node);
    if (cs.display === 'none') return;
    const tag = node.localName;
    if (tag === 'defs' || tag === 'clipPath' || tag === 'title' || tag === 'desc') return;
    const visible = cs.visibility !== 'hidden';
    if (tag === 'g' || tag === 'svg') {
      // The clip of an axes: the shape in a clipPath, in the space of the group's parent. A rect for flat axes, a
      // circle or a path for polar ones.
      const ref = /url\(["']?#([^"')]+)/.exec(node.getAttribute('clip-path') || '');
      const inside = ref && root.querySelector(`clipPath[id="${CSS.escape(ref[1])}"] > *`);
      const edge = inside && outline(inside);
      const clip = edge ? inside : null;
      if (clip) {
        out.push('q', `${matrixOf(clip, root)} cm`, edge, 'W n');
        // The cm above holds for the clip only: undo it for the children, which set their own.
        out.push(`${matrixOf(root, clip)} cm`);
      }
      for (const child of node.childNodes) draw(child, root, out, fonts);
      if (clip) out.push('Q');
      return;
    }
    if (!visible) return;
    const shape = outline(node);
    if (shape !== null) {
      const { ops, op } = paint(cs, tag === 'line' || tag === 'polyline');
      if (op !== 'n') out.push('q', `${matrixOf(node, root)} cm`, ...ops, shape, op, 'Q');
      return;
    }
    if (tag === 'text') {
      const text = node.textContent;
      const fill = color(cs.fill);
      if (!text || !fill) return;
      const font = fontOf(cs);
      fonts.add(font);
      const size = parseFloat(cs.fontSize) || 12;
      const w = widthOf(text, font, size);
      let x = parseFloat(node.getAttribute('x')) || 0;
      let y = parseFloat(node.getAttribute('y')) || 0;
      const anchor = cs.textAnchor;
      if (anchor === 'middle') x -= w / 2;
      else if (anchor === 'end') x -= w;
      // dominant-baseline moves the letters: middle and central put their middle on y, hanging their top.
      const base = cs.dominantBaseline;
      if (base === 'middle' || base === 'central') y += 0.35 * size;
      else if (base === 'hanging' || base === 'text-before-edge') y += 0.75 * size;
      // The text matrix flips y back, so the letters stand up in the flipped page.
      out.push('q', `${matrixOf(node, root)} cm`, 'BT', `/${font} ${num(size)} Tf`, `${fill} rg`, `1 0 0 -1 ${num(x)} ${num(y)} Tm`, `${pdfString(text)} Tj`, 'ET', 'Q');
    }
  };

  const bytesOf = (s) => {
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
    return b;
  };
  // zlib data, as PDF's FlateDecode reads it, where the browser can make it.
  const deflate = async (bytes) => {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };

  // A PDF file (a Blob) of the SVG root, which must be in the document, width × height pixels.
  const fromSvg = async (root, width, height) => {
    const fonts = new Set();
    const ops = [`${num(PT)} 0 0 ${num(-PT)} 0 ${num(height * PT)} cm`];
    for (const child of root.childNodes) draw(child, root, ops, fonts);
    const content = bytesOf(ops.join('\n'));
    const packed = await deflate(content);
    const data = packed || content;
    const used = [...fonts].sort();
    const fontObj = Object.fromEntries(used.map((f, i) => [f, 5 + i]));
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width * PT)} ${num(height * PT)}] /Contents 4 0 R /Resources << /Font << ${used.map((f) => `/${f} ${fontObj[f]} 0 R`).join(' ')} >> >> >>`,
      null, // the content stream
      ...used.map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${FONTS[f]} /Encoding /WinAnsiEncoding >>`),
    ];
    const parts = [bytesOf('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
    let size = parts[0].length;
    const offsets = [];
    objects.forEach((body, i) => {
      offsets.push(size);
      const head = bytesOf(body === null
        ? `${i + 1} 0 obj\n<< /Length ${data.length}${packed ? ' /Filter /FlateDecode' : ''} >>\nstream\n`
        : `${i + 1} 0 obj\n${body}\nendobj\n`);
      parts.push(head);
      size += head.length;
      if (body === null) {
        const tail = bytesOf('\nendstream\nendobj\n');
        parts.push(data, tail);
        size += data.length + tail.length;
      }
    });
    const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
    parts.push(bytesOf(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF\n`));
    return new Blob(parts, { type: 'application/pdf' });
  };

  globalThis.AlistiPdf = { fromSvg, parsePath };
})();
