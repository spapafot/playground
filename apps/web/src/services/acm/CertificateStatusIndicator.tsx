import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { statusDisplay } from './acm-format';

export function CertificateStatusIndicator({ status }: { status: string }) {
  const { type, colorOverride, text } = statusDisplay(status);
  return (
    <StatusIndicator type={type} colorOverride={colorOverride}>
      {text}
    </StatusIndicator>
  );
}
