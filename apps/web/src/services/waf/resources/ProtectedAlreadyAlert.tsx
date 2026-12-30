import Alert from '@cloudscape-design/components/alert';

import type { ResourceCandidate } from '../waf-types';

/** Says which web ACL the chosen resources lose. Nothing when none of them has one. */
export function ProtectedAlreadyAlert({ resources }: { resources: readonly ResourceCandidate[] }) {
  const moved = resources.flatMap(({ name, webAcl }) =>
    webAcl ? [`${name} is protected by ${webAcl.name}.`] : [],
  );
  if (moved.length === 0) return null;
  return (
    <Alert type="warning" header="Resources that are protected already">
      {moved.join(' ')} A resource has one protection pack (web ACL), so this one takes the place of
      the other.
    </Alert>
  );
}
