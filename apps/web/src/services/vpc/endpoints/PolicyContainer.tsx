import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import type { PolicyDraft } from './endpoint-form';
import { describePolicy } from './endpoint-format';

const FULL_ACCESS = 'full';
const CUSTOM = 'custom';
const ITEMS = [
  {
    value: FULL_ACCESS,
    label: 'Full access',
    description:
      'Every principal can use every action and resource of the service through the endpoint, as far as the other policies allow it.',
  },
  { value: CUSTOM, label: 'Custom', description: 'Enter a policy as JSON.' },
];

interface PolicyContainerProps {
  endpointType: string | null;
  policy: PolicyDraft;
  errorText?: string;
  onChange: (policy: PolicyDraft) => void;
}

/** "Policy": which requests the endpoint lets through to the service. */
export function PolicyContainer({
  endpointType,
  policy,
  errorText,
  onChange,
}: PolicyContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={describePolicy(endpointType)}>
          Policy
        </Header>
      }
    >
      <SpaceBetween size="m">
        <RadioGroup
          ariaLabel="Policy"
          items={ITEMS}
          value={policy.isCustom ? CUSTOM : FULL_ACCESS}
          onChange={({ detail }) => onChange({ ...policy, isCustom: detail.value === CUSTOM })}
        />
        {policy.isCustom && (
          <JsonEditor
            ariaLabel="Endpoint policy"
            value={policy.text}
            validate
            errorText={errorText}
            onChange={(text) => onChange({ ...policy, text })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
