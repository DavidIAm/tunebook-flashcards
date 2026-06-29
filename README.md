# tunebook-flashcards

Generate a printable double-sided flashcard PDF from a thesession.org tunebook.
Front: tune names + a meter band (right edge) and key-signature band (top edge,
modal cousins share a color). Back: first bars per key, engraved with abcjs.

## Requirements
- Node.js ≥ 20
- Google Chrome installed (used headless for PDF; no Chromium download)
- `npm install` access to `abcjs` and `puppeteer-core`

## Usage
    npm install
    node bin/tunebook-flashcards.js <username-or-member-id> [options]

Examples:
    node bin/tunebook-flashcards.js skylos
    node bin/tunebook-flashcards.js 91008 --grid 2x3 --out cards.pdf
    node bin/tunebook-flashcards.js skylos --layout foldover     # no duplex
    node bin/tunebook-flashcards.js skylos --bw                  # gray bands

Options: `--grid RxC` (2x4), `--flip long|short` (long), `--layout duplex|foldover`,
`--keys N` (2), `--bars MIN-MAX` (2-3), `--bw`, `--out FILE`, `--chrome PATH`.

## Printing (duplex)
Print two-sided, flip on the **long edge**. The back grid is pre-mirrored so each
card's notation lands behind its names; cut along the gridlines.

## Indicators
- **Top edge** = key signature (color), modal cousins (D maj / E dor …) share a band; dark tab labels the key.
- **Right edge** = meter (color), same-meter tunes share a band; dark tab shows the fraction.

## Notes
- Tune JSON is cached under `.cache/` (safe to delete).
- If outbound HTTPS fails with a certificate error (corporate TLS interception),
  set `NODE_EXTRA_CA_CERTS` to your proxy root CA.
- If `npm install` is blocked by a corporate policy on the public registry,
  point npm at your internal registry (`npm config set registry <url>`).
