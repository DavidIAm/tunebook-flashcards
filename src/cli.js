// Parse a length with an optional unit suffix into inches. Bare numbers are mm
// (the calibration ruler is in mm); mm/cm/in/pt suffixes are also accepted.
export function parseLen(s) {
  const m = String(s).trim().match(/^(-?[\d.]+)\s*(mm|cm|in|pt)?$/i);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  const u = (m[2] || 'mm').toLowerCase();
  return u === 'in' ? v : u === 'pt' ? v / 72 : u === 'cm' ? v / 2.54 : v / 25.4;
}

export function parseArgs(argv) {
  const o = { memberRef: null, cols: 2, rows: 4, cardW: 3.5, cardH: 2.5, barsMin: 2, barsMax: 3, keys: 2,
    flip: 'long', layout: 'duplex', bw: false, ticks: false, reinsert: false, outlines: true,
    offsetX: 0, offsetY: 0, calibrate: false, out: 'tunebook-flashcards.pdf', chrome: undefined, html: undefined, limit: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--grid') { const [c, r] = next().split('x').map(Number); o.cols = c; o.rows = r; }
    else if (a === '--card') { const [w, h] = next().split('x').map(Number); o.cardW = w; o.cardH = h; }
    else if (a === '--flip') o.flip = next();
    else if (a === '--layout') o.layout = next();
    else if (a === '--keys') o.keys = Number(next());
    else if (a === '--bars') { const [lo, hi] = next().split('-').map(Number); o.barsMin = lo; o.barsMax = hi ?? lo; }
    else if (a === '--bw') o.bw = true;
    else if (a === '--ticks') o.ticks = true;
    else if (a === '--reinsert') o.reinsert = true;
    else if (a === '--no-outlines') o.outlines = false;
    else if (a === '--offset-x') o.offsetX = parseLen(next());
    else if (a === '--offset-y') o.offsetY = parseLen(next());
    else if (a === '--calibrate') o.calibrate = true;
    else if (a === '--out') o.out = next();
    else if (a === '--chrome') o.chrome = next();
    else if (a === '--html') o.html = next();
    else if (a === '--limit') o.limit = Number(next());
    else if (!a.startsWith('--') && o.memberRef === null) o.memberRef = a;
  }
  if (o.calibrate) return o; // calibration page needs no member
  if (!o.memberRef) throw new Error('Usage: tunebook-flashcards <member-id-or-username> [--grid 2x4] [--card 3.5x2.5] [--flip long|short] [--layout duplex|foldover] [--keys 2] [--bars 2-3] [--bw] [--ticks] [--reinsert] [--no-outlines] [--offset-x 2mm] [--offset-y 1mm] [--calibrate] [--limit N] [--out file.pdf] [--chrome path]');
  return o;
}
