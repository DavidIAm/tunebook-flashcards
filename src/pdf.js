import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export function findChrome(explicit) {
  const candidates = [explicit, process.env.CHROME_PATH, MAC_CHROME].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('Chrome not found. Pass --chrome <path> or set CHROME_PATH (looked for: ' + candidates.join(', ') + ').');
}

function abcjsDistPath() {
  const require = createRequire(import.meta.url);
  return require.resolve('abcjs/dist/abcjs-basic-min.js');
}

export async function toPdf(html, outPath, { chromePath, abcjsPath } = {}) {
  const executablePath = findChrome(chromePath);
  const abcjs = abcjsPath || abcjsDistPath();
  // Lazy import so the module loads (and index.js can import it) before the
  // dependency is installed; only an actual render needs puppeteer-core.
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.addScriptTag({ path: abcjs });
    await page.evaluate(() => {
      // eslint-disable-next-line no-undef
      document.querySelectorAll('[data-abc]').forEach((el) => {
        // eslint-disable-next-line no-undef
        ABCJS.renderAbc(el, el.dataset.abc, { staffwidth: 360, scale: 1, paddingtop: 2, paddingbottom: 2, paddingleft: 0, paddingright: 0 });
        // abcjs emits width/height but no viewBox, so CSS width/max-height resize
        // the viewport without scaling the music and clip it. Add a viewBox and
        // drop the fixed size so it scales whole to fit the cell.
        const svg = el.querySelector('svg');
        if (svg) {
          const w = svg.getAttribute('width');
          const h = svg.getAttribute('height');
          if (w && h) {
            svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
            svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
            svg.removeAttribute('width');
            svg.removeAttribute('height');
          }
        }
      });
    });
    await page.pdf({ path: outPath, format: 'Letter', printBackground: true });
  } finally {
    await browser.close();
  }
}
