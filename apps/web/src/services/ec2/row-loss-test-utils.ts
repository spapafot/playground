const LATE_ANSWER_MS = 50;

/** Makes the page fetch its lists again, as it does when the browser is back online. */
export function refetchShownQueries(): void {
  window.dispatchEvent(new Event('offline'));
  window.dispatchEvent(new Event('online'));
}

/**
 * A mockApi route for a change that the list learns of before the request answers. The row goes
 * away while its dialog still waits, so the success message must not depend on the selection.
 */
export function changeSeenByListFirst(applyChange: () => void): () => Promise<{ status: number }> {
  return async () => {
    applyChange();
    refetchShownQueries();
    await new Promise((resolve) => {
      setTimeout(resolve, LATE_ANSWER_MS);
    });
    return { status: 204 };
  };
}
