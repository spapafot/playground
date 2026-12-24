/**
 * Saves a picture of the whole page. Playwright's own `fullPage` sometimes makes the window 1 pixel
 * wide for a moment: Cloudscape then takes it for a phone and closes the side navigation, which
 * stays closed for the rest of the script. So the window grows to the height of the page instead.
 *
 * @param {import('playwright-core').Page} page
 * @param {string} filePath
 */
export async function takePagePicture(page, filePath) {
  const viewport = page.viewportSize();
  const pageHeight = await page.evaluate('document.documentElement.scrollHeight');
  if (!viewport || pageHeight <= viewport.height) {
    await page.screenshot({ path: filePath });
    return;
  }
  await page.setViewportSize({ width: viewport.width, height: pageHeight });
  try {
    await page.screenshot({ path: filePath });
  } finally {
    await page.setViewportSize(viewport);
  }
}
