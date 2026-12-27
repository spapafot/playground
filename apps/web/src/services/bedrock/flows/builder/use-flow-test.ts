import { useState } from 'react';

import { useRunFlow } from '../flow-queries';

/** What the test window holds. It stays when the flow is saved. */
export function useFlowTest(flowId: string) {
  const [input, setInput] = useState('');
  const run = useRunFlow(flowId);
  return { input, setInput, run };
}

export type FlowTest = ReturnType<typeof useFlowTest>;
