import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';

interface PanelFormActionsProps {
  /** Label of the primary button, which submits the surrounding form. */
  submitLabel: string;
  isSubmitting: boolean;
  onCancel: () => void;
  /** Only for something that exists. */
  onDelete?: () => void;
}

/** The buttons of a form in a panel, in the console's order. */
export function PanelFormActions({
  submitLabel,
  isSubmitting,
  onCancel,
  onDelete,
}: PanelFormActionsProps) {
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button variant="link" formAction="none" onClick={onCancel}>
        Cancel
      </Button>
      {onDelete && (
        <Button formAction="none" onClick={onDelete}>
          Delete
        </Button>
      )}
      <DoubleClickGuard>
        <Button variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </DoubleClickGuard>
    </SpaceBetween>
  );
}
