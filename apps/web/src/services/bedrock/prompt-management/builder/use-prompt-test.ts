import { useState } from 'react';

import { useConverse } from '../../catalog/catalog-queries';
import type { TestValues } from '../prompt-form';

/** What the test window holds. The AWS console does not save the test values either. */
export function usePromptTest() {
  const [testValues, setTestValues] = useState<TestValues>(new Map());
  const run = useConverse();
  return {
    testValues,
    setTestValue: (name: string, value: string) =>
      setTestValues((current) => new Map(current).set(name, value)),
    run,
  };
}

export type PromptTest = ReturnType<typeof usePromptTest>;
