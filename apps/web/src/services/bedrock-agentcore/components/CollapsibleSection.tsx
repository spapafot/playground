import ExpandableSection from '@cloudscape-design/components/expandable-section';
import type { ReactNode } from 'react';

import './collapsible-section.css';
import { OptionalLabel } from './OptionalLabel';
import { useSectionState } from './use-section-state';

interface CollapsibleSectionProps {
  header: string;
  isOptional?: boolean;
  /** How many entries the section has, shown behind its name. */
  count?: number;
  description?: string;
  actions?: ReactNode;
  startsOpen?: boolean;
  /** Opens the section, because the message is in it. */
  hasError?: boolean;
  /** Opens the section when it becomes true, for example with the first entry. */
  opensWhen?: boolean;
  children: ReactNode;
}

/** A container of a form or a details page that can be collapsed, but not over a wrong field. */
export function CollapsibleSection({
  header,
  isOptional = false,
  count,
  description,
  actions,
  startsOpen = true,
  hasError = false,
  opensWhen,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useSectionState({ startsOpen, hasError, opensWhen });
  return (
    <ExpandableSection
      variant="container"
      headerText={isOptional ? <OptionalLabel>{header}</OptionalLabel> : header}
      headerCounter={count === undefined ? undefined : `(${count})`}
      headerDescription={description}
      headerActions={actions}
      expanded={isOpen}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <div className="agentcore-section">{children}</div>
    </ExpandableSection>
  );
}
