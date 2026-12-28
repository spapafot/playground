import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { type ReactNode, useState } from 'react';

import './collapsible-section.css';
import { OptionalLabel } from './OptionalLabel';

interface SubSectionProps {
  header: string;
  isOptional?: boolean;
  description?: string;
  /** Keeps the part open over a wrong field. */
  hasError?: boolean;
  children: ReactNode;
}

/** A part of a section that can be collapsed on its own. It starts open. */
export function SubSection({
  header,
  isOptional = false,
  description,
  hasError = false,
  children,
}: SubSectionProps) {
  const [isOpen, setIsOpen] = useState(true);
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
