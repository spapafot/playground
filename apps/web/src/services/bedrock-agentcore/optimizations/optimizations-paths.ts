import { agentCorePaths, pathSegment } from '../agentcore-paths';

const AB_TESTS_PATH = `${agentCorePaths.optimizations}/ab-tests`;

export const optimizationsPaths = {
  createAbTest: `${AB_TESTS_PATH}/create`,
  abTestPattern: `${AB_TESTS_PATH}/:abTestId`,
  abTest: (id: string) => `${AB_TESTS_PATH}/${pathSegment(id)}`,
  editAbTestPattern: `${AB_TESTS_PATH}/:abTestId/edit`,
  editAbTest: (id: string) => `${AB_TESTS_PATH}/${pathSegment(id)}/edit`,
} as const;
