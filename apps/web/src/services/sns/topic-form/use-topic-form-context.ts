import { useEmulatorConnection } from '../../../api/queries';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import type { TopicFormContext } from './topic-form-model';

/** Account and region for generated ARNs, falling back to the emulator's fixed values. */
export function useTopicFormContext(): TopicFormContext {
  const { health } = useEmulatorConnection();
  return {
    accountId: health?.accountId ?? DEFAULT_ACCOUNT_ID,
    region: health?.region ?? DEFAULT_REGION,
  };
}
