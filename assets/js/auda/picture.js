/*
  Auda Picture

  Copyright (c) 2026, Augusto Damasceno.
  All rights reserved.

  SPDX-License-Identifier: BSD-2-Clause
*/
/* Auda picture: turns the tree on the screen into an image file. The colors are the ones on the screen. */
const SCALE = 3;               // pixels of the image for each one of the screen
const AREA = 16000000;         // pixels that every browser can draw
const SIDE = 16000;
const MARGIN = 14;             // around the tree
const QUALITY = 0.92;
const FONT = '"JetBrains Mono", Menlo, Consolas, monospace';
const TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' };

// The formats this browser can write. Some do not write WebP.
export const formats = () => Object.keys(TYPES).filter((f) => f !== 'webp' || document.createElement('canvas').toDataURL(TYPES.webp).startsWith(`data:${TYPES.webp}`));

// Any color of the page as #rrggbb, which every program reads.
const plain = (color) => {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  return `#${[...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
};

// The shapes of the picture, with their colors.
const read = (svg) => {
  const number = (node, name) => Number(node.getAttribute(name));
  const colors = new Map();
  const color = (value) => {
    if (!colors.has(value)) colors.set(value, plain(value));
    return colors.get(value);
  };
  const shapes = [];
  for (const node of svg.querySelectorAll('path, rect, text')) {
    const style = getComputedStyle(node);
    if (node.localName === 'text') shapes.push({ kind: 'text', x: number(node, 'x'), y: number(node, 'y'), text: node.textContent, fill: color(style.fill), size: parseFloat(style.fontSize) });
    else {
      const line = { stroke: color(style.stroke), thick: parseFloat(style.strokeWidth) };
      if (node.localName === 'path') shapes.push({ kind: 'path', d: node.getAttribute('d'), ...line });
      else shapes.push({ kind: 'rect', x: number(node, 'x'), y: number(node, 'y'), width: number(node, 'width'), height: number(node, 'height'), rx: number(node, 'rx'), fill: color(style.fill), ...line });
    }
  }
  const back = getComputedStyle(svg.closest('.ast')).backgroundColor;
  return { width: Math.ceil(number(svg, 'width')) + 2 * MARGIN, height: Math.ceil(number(svg, 'height')) + 2 * MARGIN, back: color(back), shapes };
};

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const toSvg = ({ width, height, back, shapes }) => {
  const draw = {
    path: (p) => `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.thick}"/>`,
    rect: (r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${r.rx}" fill="${r.fill}" stroke="${r.stroke}" stroke-width="${r.thick}"/>`,
    text: (t) => `<text x="${t.x}" y="${t.y}" font-size="${t.size}" fill="${t.fill}">${escape(t.text)}</text>`,
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${width} ${height}" width="${width}" height="${height}" font-family="${escape(FONT)}" text-anchor="middle">
<rect x="${-MARGIN}" y="${-MARGIN}" width="${width}" height="${height}" fill="${back}"/>
${shapes.map((x) => draw[x.kind](x)).join('\n')}
</svg>
`;
};

const toCanvas = ({ width, height, back, shapes }) => {
  const scale = Math.min(SCALE, SIDE / width, SIDE / height, Math.sqrt(AREA / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(MARGIN, MARGIN);
  ctx.textAlign = 'center';
  for (const x of shapes) {
    if (x.kind === 'text') {
      ctx.font = `${x.size}px ${FONT}`;
      ctx.fillStyle = x.fill;
      ctx.fillText(x.text, x.x, x.y);
      continue;
    }
    const path = new Path2D(x.kind === 'path' ? x.d : undefined);
    if (x.kind === 'rect') {
      path.roundRect(x.x, x.y, x.width, x.height, x.rx);
      ctx.fillStyle = x.fill;
      ctx.fill(path);
    }
    ctx.strokeStyle = x.stroke;
    ctx.lineWidth = x.thick;
    ctx.stroke(path);
  }
  return canvas;
};
const toBlob = (canvas, type) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), type, QUALITY);
});

// A PDF of one page with the image in it.
const toPdf = async (picture, canvas) => {
  const image = new Uint8Array(await (await toBlob(canvas, TYPES.jpg)).arrayBuffer());
  const [w, h] = [picture.width, picture.height].map((n) => n * 0.75);   // points
  // PDF pages go up to 14400 points.
  const fit = Math.min(1, 14400 / w, 14400 / h);
  const [pw, ph] = [w * fit, h * fit].map((n) => n.toFixed(2));
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`;
  const objects = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`],
    [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream'],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
  ];
  const parts = ['%PDF-1.4\n'];
  let at = parts[0].length;
  const offsets = [];
  objects.forEach((object, i) => {
    offsets.push(at);
    for (const part of [`${i + 1} 0 obj\n`, ...object, '\nendobj\n']) {
      parts.push(part);
      at += part.length;
    }
  });
  parts.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`);
  return new Blob(parts, { type: TYPES.pdf });
};

// The file of a drawn tree, in one of the formats.
export const pictureOf = async (svg, format) => {
  const picture = read(svg);
  if (format === 'svg') return new Blob([toSvg(picture)], { type: TYPES.svg });
  await document.fonts.ready;
  const canvas = toCanvas(picture);
  return format === 'pdf' ? toPdf(picture, canvas) : toBlob(canvas, TYPES[format]);
};
