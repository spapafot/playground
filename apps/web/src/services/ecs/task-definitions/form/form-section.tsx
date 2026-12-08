import ExpandableSection, {
  type ExpandableSectionProps,
} from '@cloudscape-design/components/expandable-section';
import { useEffect, useState, type ReactNode } from 'react';

import type { FormErrors } from './task-definition-form-model';

export function errorAt(errors: FormErrors, path: string): string | undefined {
  return errors[path];
}

/** Whether any error sits under a path prefix, for example "containers.0.healthCheck". */
export function hasErrorUnder(errors: FormErrors, prefix: string): boolean {
  return Object.keys(errors).some((path) => path === prefix || path.startsWith(`${prefix}.`));
}

/** A section title with the console's italic qualifier: "Logging - optional". */
export function qualified(title: string, qualifier: string): ReactNode {
  return (
    <>
      {title} - <i>{qualifier}</i>
    </>
  );
}

interface FormSectionProps {
  header: ReactNode;
  variant?: ExpandableSectionProps.Variant;
  description?: string;
  /** The Info link; shown by the container variant only. */
  info?: ReactNode;
  actions?: ReactNode;
  defaultExpanded?: boolean;
  /** Opens the section when one of its fields gets an error, so the message is seen. */
  hasError?: boolean;
  children: ReactNode;
}

/** An expandable container or section of the form, as captured. */
export function FormSection({
  header,
  variant = 'default',
  description,
  info,
  actions,
  defaultExpanded = false,
  hasError = false,
  children,
}: FormSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  useEffect(() => {
    if (hasError) setExpanded(true);
  }, [hasError]);
  return (
    <ExpandableSection
      variant={variant}
      expanded={expanded}
      onChange={({ detail }) => setExpanded(detail.expanded)}
      headerText={header}
      headerDescription={description}
      headerInfo={info}
      headerActions={actions}
    >
      {children}
    </ExpandableSection>
  );
}
