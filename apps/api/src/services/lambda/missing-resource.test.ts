import { describe, expect, it } from 'vitest';
import { TEST_FUNCTION_ARN, TEST_FUNCTION_NAME } from './lambda-test-context.js';
import { describeMissingResource } from './missing-resource.js';

describe('describeMissingResource', () => {
  it.each([
    [`Function not found: ${TEST_FUNCTION_ARN}`, `function ${TEST_FUNCTION_NAME}`],
    [`Function not found: ${TEST_FUNCTION_ARN}:$LATEST`, `function ${TEST_FUNCTION_NAME}`],
    [
      `Function not found: ${TEST_FUNCTION_ARN}:7`,
      `version 7 of the function ${TEST_FUNCTION_NAME}`,
    ],
    [
      `Alias not found: ${TEST_FUNCTION_ARN}:live`,
      `alias live of the function ${TEST_FUNCTION_NAME}`,
    ],
    [
      `Cannot find alias arn: ${TEST_FUNCTION_ARN}:live`,
      `alias live of the function ${TEST_FUNCTION_NAME}`,
    ],
    ['The resource you requested does not exist.', 'resource'],
  ])('should say what is missing for "%s"', (message, resource) => {
    expect(describeMissingResource(message)).toBe(
      `The ${resource} does not exist any more. Open the page again to see the current state.`,
    );
  });

  it('should leave another text as it is', () => {
    const message = `The function ${TEST_FUNCTION_ARN} doesn't have an EventInvokeConfig`;
    expect(describeMissingResource(message)).toBe(message);
  });
});
