import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';

interface ReviewStepHeaderProps {
  stepIndex: number;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}

/** The title of one step on the review step of a wizard, with the button that opens it. */
export function ReviewStepHeader({ stepIndex, stepTitles, onEdit }: ReviewStepHeaderProps) {
  return (
    <Header
      variant="h3"
      actions={
        <Button
          formAction="none"
          ariaLabel={`Edit step ${stepIndex + 1}`}
          onClick={() => onEdit(stepIndex)}
        >
          Edit
        </Button>
      }
    >
      Step {stepIndex + 1}: {stepTitles[stepIndex] ?? ''}
    </Header>
  );
}
