import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

interface ExecutionFailureProps {
  error: string;
  cause: string | null;
  /** The state that failed, when the events name it. */
  stepName: string | undefined;
  onViewStep: () => void;
  canRedrive: boolean;
  onRedrive: () => void;
  onStartNew: () => void;
}

/** Why an execution did not succeed, with what to do next. */
export function ExecutionFailure({
  error,
  cause,
  stepName,
  onViewStep,
  canRedrive,
  onRedrive,
  onStartNew,
}: ExecutionFailureProps) {
  return (
    <Alert type="error">
      <SpaceBetween size="s">
        <div>
          <b>{error}</b>
          {stepName !== undefined && (
            <>
              {' '}
              in step: {stepName}.{' '}
              <Link variant="primary" onFollow={onViewStep}>
                View step details
              </Link>
            </>
          )}
        </div>
        {cause && (
          <ExpandableSection headerText="Cause" defaultExpanded>
            {cause}
          </ExpandableSection>
        )}
        <SpaceBetween direction="horizontal" size="s">
          {canRedrive && <Button onClick={onRedrive}>Redrive from failure</Button>}
          <Button onClick={onStartNew}>Start new execution</Button>
        </SpaceBetween>
      </SpaceBetween>
    </Alert>
  );
}
