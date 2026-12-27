import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DoubleClickGuard } from './DoubleClickGuard';

interface FormActionsProps {
  /** Label of the primary button, which submits the surrounding form. */
  submitLabel: string;
  isSubmitting?: boolean;
  isSubmitDisabled?: boolean;
  onCancel: () => void;
}

/** Form footer in the console's order: the "Cancel" link, then the primary action. */
export function FormActions({
  submitLabel,
  isSubmitting = false,
  isSubmitDisabled = false,
  onCancel,
}: FormActionsProps) {
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button variant="link" formAction="none" onClick={onCancel}>
        Cancel
      </Button>
      <DoubleClickGuard>
        <Button variant="primary" loading={isSubmitting} disabled={isSubmitDisabled}>
          {submitLabel}
        </Button>
      </DoubleClickGuard>
    </SpaceBetween>
  );
}
