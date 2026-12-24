/**
 * How every smoke script opens its browser page. Without reduced motion, Cloudscape fades an old
 * message out for about 100 ms after the next page is there. The page then jumps up, and a click
 * at that moment can press one element and release on another, so nothing happens.
 */
export const PAGE_OPTIONS = {
  viewport: { width: 1440, height: 1000 },
  reducedMotion: 'reduce',
};
