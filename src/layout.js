function mirror(cells, cols, rows, flip) {
  const out = [];
  if (flip === 'short') {
    for (let r = rows - 1; r >= 0; r--) out.push(...cells.slice(r * cols, (r + 1) * cols));
  } else {
    for (let r = 0; r < rows; r++) out.push(...cells.slice(r * cols, (r + 1) * cols).reverse());
  }
  return out;
}

export function paginate(cards, { cols, rows, layout = 'duplex', flip = 'long' }) {
  const per = cols * rows;
  const pages = [];
  for (let i = 0; i < cards.length; i += per) {
    const chunk = cards.slice(i, i + per);
    while (chunk.length < per) chunk.push(null);
    if (layout === 'foldover') { pages.push({ side: 'fold', cells: chunk }); continue; }
    pages.push({ side: 'front', cells: chunk });
    pages.push({ side: 'back', cells: mirror(chunk, cols, rows, flip) });
  }
  return pages;
}
