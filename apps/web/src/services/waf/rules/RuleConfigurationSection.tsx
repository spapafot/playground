import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

interface RuleConfigurationSectionProps {
  /** An error must not hide in a closed section. */
  hasError: boolean;
  children: ReactNode;
}

/** The second part of a statement, open at first. */
export function RuleConfigurationSection({ hasError, children }: RuleConfigurationSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  return (
    <ExpandableSection
      headerText="Rule configuration"
      headingTagOverride="h3"
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      <SpaceBetween size="m">{children}</SpaceBetween>
    </ExpandableSection>
  );
}
