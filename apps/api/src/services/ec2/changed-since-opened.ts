const HTTP_CONFLICT = 409;

/**
 * The answer to a save that was built from a state that is no longer the current one, so it would
 * undo a change made elsewhere. `subject` begins the message, such as "The inbound rules of sg-1".
 */
export function changedSinceOpened(subject: string): Error {
  return Object.assign(
    new Error(
      `${subject} changed since you opened this page. Nothing was saved. Open the page again to see the current state.`,
    ),
    { name: 'ChangedSinceOpened', $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}
