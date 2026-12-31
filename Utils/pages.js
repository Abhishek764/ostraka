/** Reads a list that only ever grows, one page at a time. A page that is not full is the last one. */
export const readPages = async (readPage, size) => {
  const items = [];
  for (;;) {
    const page = await readPage(items.length, size);
    items.push(...page);
    if (page.length < size) return items;
  }
};
