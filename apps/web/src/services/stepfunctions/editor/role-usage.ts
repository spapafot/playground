import type { RoleUsage } from '../stepfunctions-types';
import type { EditorValues } from './editor-values';

// The API takes no other name, and the preview is read before the name is complete
const VALID_NAME_PATTERN = /^[\w-]{1,80}$/;
const PLACEHOLDER_NAME = 'MyStateMachine';

/** What a new execution role has to be allowed to do. */
export function roleUsageOf(values: EditorValues): RoleUsage {
  return {
    definition: values.definition,
    stateMachineName: VALID_NAME_PATTERN.test(values.name) ? values.name : PLACEHOLDER_NAME,
    features: [
      ...(values.logLevel === 'OFF' ? [] : (['logging'] as const)),
      ...(values.isTracingEnabled ? (['tracing'] as const) : []),
    ],
    kmsKeyId: values.usesCustomerKey ? values.kmsKeyId.trim() : '',
  };
}
