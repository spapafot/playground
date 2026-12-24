import ExpandableSection, {
  type ExpandableSectionProps,
} from '@cloudscape-design/components/expandable-section';

import { useOpenOnError } from './use-open-on-error';

interface ErrorOpenedSectionProps extends Omit<ExpandableSectionProps, 'expanded' | 'onChange'> {
  hasErrors: boolean;
}

/** An expandable section that opens by itself when a field in it has an error. */
export function ErrorOpenedSection({
  hasErrors,
  defaultExpanded,
  ...props
}: ErrorOpenedSectionProps) {
  const [isOpen, setIsOpen] = useOpenOnError(hasErrors, defaultExpanded);
  return (
    <ExpandableSection
      {...props}
      expanded={isOpen}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    />
  );
}
