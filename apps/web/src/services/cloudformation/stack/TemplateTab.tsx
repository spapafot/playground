import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useStackTemplate } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { TemplateSection } from '../components/TemplateSection';

export function TemplateTab({ stack }: { stack: StackDetail }) {
  const [isProcessed, setIsProcessed] = useState(false);
  const query = useStackTemplate(stack, isProcessed ? 'Processed' : 'Original');
  return (
    <TemplateSection query={query}>
      <Toggle
        checked={isProcessed}
        description="The template after CloudFormation has run its macros and transforms. Without any, it is the same text."
        onChange={({ detail }) => setIsProcessed(detail.checked)}
      >
        View processed template
      </Toggle>
    </TemplateSection>
  );
}
