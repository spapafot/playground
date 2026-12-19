import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';

const MASKED_SECRET = '****************';

interface SecretValueProps {
  /** Name of the secret, used in the copy button label. */
  label: string;
  value: string;
}

/** A secret shown masked with "Show" / "Hide" and a copy button, as IAM shows it only once. */
export function SecretValue({ label, value }: SecretValueProps) {
  const [isShown, setIsShown] = useState(false);
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <CopyableValue label={label} value={value}>
        {isShown ? value : MASKED_SECRET}
      </CopyableValue>
      <Button
        variant="inline-link"
        ariaLabel={`${isShown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        onClick={() => setIsShown((shown) => !shown)}
      >
        {isShown ? 'Hide' : 'Show'}
      </Button>
    </SpaceBetween>
  );
}
