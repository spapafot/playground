import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { JsonBlock } from '../../components/JsonBlock';
import { indentJson } from '../../utils/json';

interface FormattedJsonProps {
  /** Names the content for assistive technology and the copy button. */
  label: string;
  text: string;
}

/** A JSON text with the console's "Formatted" switch, which shows it as it was stored when off. */
export function FormattedJson({ label, text }: FormattedJsonProps) {
  const [isFormatted, setIsFormatted] = useState(true);
  return (
    <SpaceBetween size="xs">
      <Toggle
        checked={isFormatted}
        ariaLabel={`${label} formatted`}
        onChange={({ detail }) => setIsFormatted(detail.checked)}
      >
        Formatted
      </Toggle>
      <JsonBlock text={isFormatted ? indentJson(text) : text} label={label} showCopyButton />
    </SpaceBetween>
  );
}
