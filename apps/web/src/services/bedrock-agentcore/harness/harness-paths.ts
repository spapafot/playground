import { AGENTCORE_BASE_PATH, agentCorePaths, pathSegment } from '../agentcore-paths';

const HARNESSES_PATH = `${AGENTCORE_BASE_PATH}/harnesses`;

export const HARNESS_SEARCH_PARAM = 'harness';

/** "create" and "playground" are registered before the harness id. */
export const harnessPaths = {
  createHarness: `${HARNESSES_PATH}/create`,
  playground: agentCorePaths.playground,
  /** The Playground with a harness chosen. */
  testHarness: (id: string) =>
    `${agentCorePaths.playground}?${HARNESS_SEARCH_PARAM}=${pathSegment(id)}`,
  harnessPattern: `${HARNESSES_PATH}/:harnessId`,
  harness: (id: string) => `${HARNESSES_PATH}/${pathSegment(id)}`,
  editHarnessPattern: `${HARNESSES_PATH}/:harnessId/edit`,
  editHarness: (id: string) => `${HARNESSES_PATH}/${pathSegment(id)}/edit`,
};
