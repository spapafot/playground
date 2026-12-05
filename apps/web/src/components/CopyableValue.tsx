import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import type { ReactNode } from 'react';

interface CopyableValueProps {
  /** Name of the value, used in the button label and the confirmation text. */
  label: string;
  value: string;
  /** Shown instead of the plain value, for example a link. */
  children?: ReactNode;
}

export function CopyableValue({ label, value, children }: CopyableValueProps) {
  return (
    <CopyToClipboard
      variant="inline"
      textToCopy={value}
      textToDisplay={children}
      copyButtonAriaLabel={`Copy ${label}`}
      copySuccessText={`${label} copied`}
      copyErrorText={`Failed to copy ${label}`}
    />
  );
}
