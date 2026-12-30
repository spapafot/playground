import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { RuleSection } from './RuleSection';

interface RuleConfigurationSectionProps {
  hasError: boolean;
  children: ReactNode;
}

/** The second part of a statement. */
export function RuleConfigurationSection({ hasError, children }: RuleConfigurationSectionProps) {
  return (
    <RuleSection headerText="Rule configuration" headingTagOverride="h3" hasError={hasError}>
      <SpaceBetween size="m">{children}</SpaceBetween>
    </RuleSection>
  );
}
