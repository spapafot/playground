import { useState } from 'react';

import type { StackSummary } from '../cloudformation-types';

export interface StackDialogProps {
  stack: StackSummary;
  onDismiss: () => void;
  /** An operation of the stack has begun. */
  onStarted?: (() => void) | undefined;
}

/**
 * One token for each opening of a dialog or form. CloudFormation starts one operation for equal
 * tokens, so a request that is sent twice does nothing more.
 */
export function useClientRequestToken(): string {
  const [token] = useState(() => crypto.randomUUID());
  return token;
}
