import { useState } from 'react';

import { useConverse } from '../../catalog/catalog-queries';

/** What the test window holds. The AWS console does not save the test values either. */
export function usePromptTest() {
  const [testValues, setTestValues] = useState<Record<string, string>>({});
  const run = useConverse();
  return {
    testValues,
    setTestValue: (name: string, value: string) =>
      setTestValues((current) => ({ ...current, [name]: value })),
    run,
  };
}

export type PromptTest = ReturnType<typeof usePromptTest>;
