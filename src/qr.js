// Optional QR generation. The `qrcode` package may be blocked by registry
// policy; when it can't be imported we return null so the rest of the card
// still renders. Install `qrcode` to activate QR codes — no other change needed.
let mod;
async function load() {
  if (mod === undefined) {
    try { mod = (await import('qrcode')).default; }
    catch { mod = null; }
  }
  return mod;
}

// Returns an inline SVG string for the URL, or null if `qrcode` isn't installed.
export async function qrSvg(url) {
  const QR = await load();
  if (!QR || !url) return null;
  return QR.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
}
