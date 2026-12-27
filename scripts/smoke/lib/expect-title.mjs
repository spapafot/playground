/**
 * Waits for the start of the document title. A page first shows the ID from its address in the
 * title, and the name once the resource has loaded.
 */
export async function expectTitle(page, prefix) {
  try {
    await page.waitForFunction((start) => globalThis.document.title.startsWith(start), prefix);
  } catch (error) {
    throw new Error(`Document title "${await page.title()}" doesn't start with "${prefix}"`, {
      cause: error,
    });
  }
}
