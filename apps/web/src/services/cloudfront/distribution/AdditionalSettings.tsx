import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { useState, type ReactNode } from 'react';

interface AdditionalSettingsProps {
  /** A field in it has an error, so it stays open. */
  hasError?: boolean;
  children: ReactNode;
}

/** The section of a form that is closed at first. */
export function AdditionalSettings({ hasError = false, children }: AdditionalSettingsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <ExpandableSection
      headerText="Additional settings"
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      {children}
    </ExpandableSection>
  );
}
