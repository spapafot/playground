import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

interface ScanOnPushSectionProps {
  scanOnPush: boolean;
  onChange: (scanOnPush: boolean) => void;
}

export function ScanOnPushSection({ scanOnPush, onChange }: ScanOnPushSectionProps) {
  return (
    <Container header={<Header variant="h2">Image scanning settings - deprecated</Header>}>
      <SpaceBetween size="l">
        <Alert type="warning" header="Deprecation warning">
          The scan on push configuration at the repository level is deprecated in favor of registry
          level scan filters.
        </Alert>
        <FormField
          label="Scan on push"
          description="Scan each image after it is pushed to the repository. When off, each scan must be started by hand."
        >
          <Toggle checked={scanOnPush} onChange={({ detail }) => onChange(detail.checked)}>
            {scanOnPush ? 'Enabled' : 'Disabled'}
          </Toggle>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
