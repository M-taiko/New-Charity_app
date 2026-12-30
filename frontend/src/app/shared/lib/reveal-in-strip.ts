/**
 * Bring an item of a sideways-scrolling strip (tabs, the section nav) into view.
 *
 * Only the strip moves: `scrollIntoView()` would also scroll the page, and a page
 * must open at its top. Positions are read as rectangles, so it holds in RTL.
 */
export function revealInStrip(item: HTMLElement | null, strip: HTMLElement | null): void {
  if (!item || !strip || strip.scrollWidth <= strip.clientWidth) {
    return;
  }
  const itemBox = item.getBoundingClientRect();
  const stripBox = strip.getBoundingClientRect();
  if (itemBox.left >= stripBox.left && itemBox.right <= stripBox.right) {
    return;
  }
  strip.scrollLeft += (itemBox.left + itemBox.right) / 2 - (stripBox.left + stripBox.right) / 2;
}
