import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { type ReactNode, useState } from 'react';

interface OptionalSectionProps {
  title: string;
  info?: ReactNode;
  /** Open from the start, for a section that holds values. */
  isUsed: boolean;
  /** Stays open while one of its fields has an error. */
  hasError: boolean;
  children: ReactNode;
}

/** One of the collapsed "... - optional" sections of step 1. */
export function OptionalSection({ title, info, isUsed, hasError, children }: OptionalSectionProps) {
  const [isExpanded, setIsExpanded] = useState(isUsed);
  return (
    <ExpandableSection
      variant="container"
      headerText={
        <>
          {title} - <i>optional</i>
        </>
      }
      headerInfo={info}
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      {children}
    </ExpandableSection>
  );
}
