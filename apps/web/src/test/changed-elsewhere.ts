import { errorBody, type mockApi, type MockApiResponse } from './test-utils';

const HTTP_CONFLICT = 409;
const HTTP_NO_CONTENT = 204;

interface ChangedElsewhereOptions {
  /** The route that reads the setting, such as "GET /api/s3/buckets/photos/policy". */
  read: string;
  /** The route that saves it. */
  save: string;
  /** The answer that the form opens with. */
  before: unknown;
  /** The answer after the change from elsewhere. */
  after: unknown;
  /** The answer to the second save. */
  saved?: MockApiResponse;
}

/**
 * The mock routes of a setting that somebody else changes while its form is open. The first save
 * is refused as ChangedSinceOpened, the setting then reads as changed, and the second save works.
 */
export function changedElsewhere({
  read,
  save,
  before,
  after,
  saved = { status: HTTP_NO_CONTENT },
}: ChangedElsewhereOptions): Parameters<typeof mockApi>[0] {
  let hasChanged = false;
  return {
    [read]: () => ({ body: hasChanged ? after : before }),
    [save]: () => {
      if (hasChanged) return saved;
      hasChanged = true;
      return {
        status: HTTP_CONFLICT,
        body: errorBody('ChangedSinceOpened', 'It changed since you opened this page.'),
      };
    },
  };
}
