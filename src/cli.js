export function parseArgs(argv) {
  const o = { memberRef: null, cols: 2, rows: 4, barsMin: 2, barsMax: 3, keys: 2,
    flip: 'long', layout: 'duplex', bw: false, ticks: false, reinsert: false, outlines: true, margin: 0.5, out: 'tunebook-flashcards.pdf', chrome: undefined, html: undefined, limit: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--grid') { const [c, r] = next().split('x').map(Number); o.cols = c; o.rows = r; }
    else if (a === '--flip') o.flip = next();
    else if (a === '--layout') o.layout = next();
    else if (a === '--keys') o.keys = Number(next());
    else if (a === '--bars') { const [lo, hi] = next().split('-').map(Number); o.barsMin = lo; o.barsMax = hi ?? lo; }
    else if (a === '--bw') o.bw = true;
    else if (a === '--ticks') o.ticks = true;
    else if (a === '--margin') o.margin = Number(next());
    else if (a === '--reinsert') o.reinsert = true;
    else if (a === '--no-outlines') o.outlines = false;
    else if (a === '--out') o.out = next();
    else if (a === '--chrome') o.chrome = next();
    else if (a === '--html') o.html = next();
    else if (a === '--limit') o.limit = Number(next());
    else if (!a.startsWith('--') && o.memberRef === null) o.memberRef = a;
  }
  if (!o.memberRef) throw new Error('Usage: tunebook-flashcards <member-id-or-username> [--grid 2x4] [--flip long|short] [--layout duplex|foldover] [--keys 2] [--bars 2-3] [--bw] [--ticks] [--reinsert] [--no-outlines] [--margin in] [--limit N] [--out file.pdf] [--chrome path]');
  return o;
}
