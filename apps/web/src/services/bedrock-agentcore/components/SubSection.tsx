import ExpandableSection from '@cloudscape-design/components/expandable-section';
import type { ReactNode } from 'react';

import './collapsible-section.css';
import { OptionalLabel } from './OptionalLabel';
import { useSectionState } from './use-section-state';

interface SubSectionProps {
  header: string;
  isOptional?: boolean;
  description?: string;
  startsOpen?: boolean;
  /** Opens the part, because the message is in it. */
  hasError?: boolean;
  children: ReactNode;
}

/** A part of a section that can be collapsed on its own. */
export function SubSection({
  header,
  isOptional = false,
  description,
  startsOpen = true,
  hasError = false,
  children,
}: SubSectionProps) {
  const [isOpen, setIsOpen] = useSectionState({ startsOpen, hasError });
  return (
    <ExpandableSection
      headerText={isOptional ? <OptionalLabel>{header}</OptionalLabel> : header}
      headerDescription={description}
      expanded={isOpen}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <div className="agentcore-subsection">{children}</div>
    </ExpandableSection>
  );
}
