import { Alert } from '@aws-amplify/ui-react';

import { firewallWarnings, type Protection } from './firewall-warnings';
import type { FirewallRule } from './hosting-types';

interface FirewallWarningsProps {
  rules: readonly FirewallRule[];
  /** The protections that are turned on in the form. */
  turnedOn?: readonly Protection[];
}

/** Which rules of the web ACL keep a protection from doing what its switch says. */
export function FirewallWarnings({ rules, turnedOn }: FirewallWarningsProps) {
  const warnings = firewallWarnings(rules, turnedOn);
  if (warnings.length === 0) return null;
  return (
    <Alert variation="warning">
      <div className="pg-amh-stack pg-amh-stack--small">
        {warnings.map((warning) => (
          <span key={warning}>{warning}</span>
        ))}
      </div>
    </Alert>
  );
}
