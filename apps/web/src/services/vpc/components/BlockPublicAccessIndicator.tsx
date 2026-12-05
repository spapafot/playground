import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { MISSING_VALUE } from '../../ec2/ec2-format';
import { formatBlockPublicAccess } from '../vpc-format';

interface BlockPublicAccessIndicatorProps {
  /** InternetGatewayBlockMode: "off", "block-bidirectional" or "block-ingress". */
  mode: string | null | undefined;
}

/** Block Public Access as the console shows it: "Off" with the stopped (circle-slash) icon. */
export function BlockPublicAccessIndicator({ mode }: BlockPublicAccessIndicatorProps) {
  if (!mode) return <>{MISSING_VALUE}</>;
  return (
    <StatusIndicator type={mode === 'off' ? 'stopped' : 'info'}>
      {formatBlockPublicAccess(mode)}
    </StatusIndicator>
  );
}
