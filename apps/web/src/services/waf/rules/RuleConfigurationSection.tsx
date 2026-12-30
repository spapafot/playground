import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';

interface RuleConfigurationSectionProps {
  hasError: boolean;
  children: ReactNode;
}

/** The second part of a statement. */
export function RuleConfigurationSection({ hasError, children }: RuleConfigurationSectionProps) {
  return (
    <ErrorOpenedSection
      defaultExpanded
      headerText="Rule configuration"
      headingTagOverride="h3"
      hasErrors={hasError}
    >
      <SpaceBetween size="m">{children}</SpaceBetween>
    </ErrorOpenedSection>
  );
}
