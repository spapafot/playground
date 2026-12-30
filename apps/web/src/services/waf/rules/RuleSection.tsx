import ExpandableSection, {
  type ExpandableSectionProps,
} from '@cloudscape-design/components/expandable-section';
import { useState } from 'react';

interface RuleSectionProps extends Pick<
  ExpandableSectionProps,
  'headerText' | 'headingTagOverride' | 'variant' | 'children'
> {
  /** An error must not hide in a closed section. */
  hasError: boolean;
}

/** A part of a rule that can be closed, open at first. */
export function RuleSection({ hasError, ...props }: RuleSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  return (
    <ExpandableSection
      {...props}
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    />
  );
}
