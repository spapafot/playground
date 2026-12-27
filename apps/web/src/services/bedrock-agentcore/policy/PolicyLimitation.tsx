import Alert from '@cloudscape-design/components/alert';

import { POLICY_LIMITATION } from './policy-format';

export function PolicyLimitation() {
  return <Alert type="info">{POLICY_LIMITATION}</Alert>;
}
