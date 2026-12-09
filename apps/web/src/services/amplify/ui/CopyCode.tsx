import { Button, Text, VisuallyHidden } from '@aws-amplify/ui-react';
import { useEffect, useRef, useState } from 'react';

import { Icon } from './Icon';

/** How long the "Copied" status stays for screen readers before the next copy can repeat it. */
const COPY_STATUS_RESET_MS = 3000;

type CopyStatus = 'idle' | 'copied' | 'failed';

const COPY_STATUS_TEXT: Readonly<Record<CopyStatus, string>> = {
  idle: '',
  copied: 'Copied',
  failed: 'Copy failed',
};

export interface CopyCodeProps {
  value: string;
  /** Text before the code, for example "App ID:". */
  label?: string;
}

/** A short code value on a tinted background with a copy button, as "App ID" on the overview. */
export function CopyCode({ value, label }: CopyCodeProps) {
  const [status, setStatus] = useState<CopyStatus>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copy(): Promise<void> {
    clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    resetTimer.current = setTimeout(() => setStatus('idle'), COPY_STATUS_RESET_MS);
  }

  return (
    <span className="playground-amplify-copy-code">
      {label && (
        <Text as="span" variation="secondary">
          {label}
        </Text>
      )}
      <span className="amplify-code amplify-code--copyEnabled">
        <code className="playground-amplify-code__value">{value}</code>
        <Button
          variation="link"
          size="small"
          padding="xxs"
          title="Copy to clipboard"
          aria-label={label ? `Copy ${label.replace(/:\s*$/, '')}` : 'Copy to clipboard'}
          onClick={() => void copy()}
        >
          <Icon name="copy" size={16} />
        </Button>
        <VisuallyHidden role="status">{COPY_STATUS_TEXT[status]}</VisuallyHidden>
      </span>
    </span>
  );
}
