import { KeysTable } from './KeysTable';

export const AWS_MANAGED_KEYS_TITLE = 'AWS managed keys';

/** View-only: AWS managed keys have no actions, as captured. */
export function AwsManagedKeysPage() {
  return <KeysTable manager="AWS" title={AWS_MANAGED_KEYS_TITLE} />;
}
