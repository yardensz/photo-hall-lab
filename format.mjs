// Number formatting and light-weight math markup (HTML and SVG). No physics here.
export const MINUS = '\u2212';

const withMinus = (s) => s.replace('-', MINUS);
export const signed = (s, x) => (x > 0 ? `+${s}` : withMinus(s));

// Scientific notation as HTML: 4.60×10<sup>14</sup>.
export function htmlSci(x, digits = 3) {
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  let s = m.toFixed(digits - 1);
  if (Math.abs(Number(s)) >= 10) {
    e += 1;
    s = (m / 10).toFixed(digits - 1);
  }
  return `${withMinus(s)}\u00d710<sup>${withMinus(String(e))}</sup>`;
}
// Plain-text twin (used for aria labels and width estimates).
export function textSci(x, digits = 3) {
  return htmlSci(x, digits).replace('<sup>', '^').replace('</sup>', '');
}
export const htmlSignedSci = (x, digits = 4) => (x > 0 ? '+' : '') + htmlSci(x, digits);

export function fmtVoltage(v) {
  const a = Math.abs(v);
  const s = a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(3) : v.toExponential(2);
  return signed(s, v);
}
export const fmtTick = (v) => withMinus(String(Number(v.toPrecision(3))));
export const fmtRatio = (x) => (x >= 100 ? x.toFixed(0) : x.toFixed(1));

// ---- mini markup: *italic*  _sub / _{sub}  ^sup / ^{sup} ----------------------
function parse(src) {
  const toks = [];
  let buf = '';
  let italic = false;
  let i = 0;
  const flush = () => { if (buf) { toks.push({ k: 'n', text: buf, it: italic }); buf = ''; } };
  while (i < src.length) {
    const c = src[i];
    if (c === '*') { flush(); italic = !italic; i++; }
    else if (c === '_' || c === '^') {
      flush();
      i++;
      let text;
      if (src[i] === '{') { const j = src.indexOf('}', i); text = src.slice(i + 1, j); i = j + 1; }
      else { text = src[i]; i++; }
      toks.push({ k: c === '_' ? 'sub' : 'sup', text, it: false });
    } else { buf += c; i++; }
  }
  flush();
  return toks;
}
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function mh(src) {
  return parse(src).map((t) => {
    const x = escHtml(t.text);
    if (t.k === 'sub') return `<sub>${x}</sub>`;
    if (t.k === 'sup') return `<sup>${x}</sup>`;
    return t.it ? `<i class="m">${x}</i>` : x;
  }).join('');
}

// SVG version: tspans with explicit dy so it works in every browser (no baseline-shift).
export function mt(src, fs = 12) {
  let off = 0;
  let out = '';
  for (const t of parse(src)) {
    const target = t.k === 'sub' ? fs * 0.28 : t.k === 'sup' ? -fs * 0.4 : 0;
    const dy = target - off;
    off = target;
    const attrs = [];
    if (dy) attrs.push(`dy="${dy.toFixed(2)}"`);
    if (t.k !== 'n') attrs.push(`font-size="${(fs * 0.74).toFixed(1)}"`);
    if (t.it) attrs.push('class="mi"');
    out += `<tspan ${attrs.join(' ')}>${escHtml(t.text)}</tspan>`;
  }
  return out;
}
export const plainOf = (src) => parse(src).map((t) => t.text).join('');
