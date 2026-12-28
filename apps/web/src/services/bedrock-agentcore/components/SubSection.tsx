import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { type ReactNode, useState } from 'react';

import './collapsible-section.css';
import { OptionalLabel } from './OptionalLabel';

interface SubSectionProps {
  header: string;
  isOptional?: boolean;
  description?: string;
  startsOpen?: boolean;
  /** Keeps the part open over a wrong field. */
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
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <ExpandableSection
      headerText={isOptional ? <OptionalLabel>{header}</OptionalLabel> : header}
      headerDescription={description}
      expanded={isOpen || hasError}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <div className="agentcore-subsection">{children}</div>
    </ExpandableSection>
  );
}
