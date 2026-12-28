import ExpandableSection from '@cloudscape-design/components/expandable-section';
import { type ReactNode, useState } from 'react';

import './agent-form.css';

interface FormSectionProps {
  header: string;
  isOptional?: boolean;
  description?: string;
  actions?: ReactNode;
  startsOpen?: boolean;
  /** Opens the section, because the message is in it. */
  hasError: boolean;
  children: ReactNode;
}

/** A container of the runtime form that can be collapsed, but not while a field in it is wrong. */
export function FormSection({
  header,
  isOptional = false,
  description,
  actions,
  startsOpen = true,
  hasError,
  children,
}: FormSectionProps) {
  const [isOpen, setIsOpen] = useState(startsOpen);
  return (
    <ExpandableSection
      variant="container"
      headerText={isOptional ? `${header} - optional` : header}
      headerDescription={description}
      headerActions={actions}
      expanded={isOpen || hasError}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <div className="agent-form-section">{children}</div>
    </ExpandableSection>
  );
}
