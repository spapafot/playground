import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';

import { InfoLink } from '../../../components/InfoLink';
import { OptionalHeading } from './OptionalHeading';
import type { TracingMode } from './topic-form-model';
import type { TopicFormSectionProps } from './topic-form-types';

const TRACING_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/xray/latest/devguide/xray-services-sns.html';

const ACTIVE_TRACING_DESCRIPTION =
  'AWS X-Ray active tracing helps you analyze and debug the end-to-end request paths of your ' +
  'application. When you activate active tracing on this topic, the Amazon SNS console ' +
  'verifies your AWS X-Ray resource policies. If your policies do not have the required ' +
  'permissions, the Amazon SNS console attempts to automatically create a policy that allows ' +
  'the Amazon SNS service to send data to AWS X-Ray. Additional costs apply, check AWS X-Ray ' +
  'pricing for more information.';

const TRACING_ITEMS = [
  {
    value: 'Active',
    label: (
      <>
        Use active tracing{' '}
        <Link href={TRACING_DOCUMENTATION_URL} external variant="primary" fontSize="inherit">
          Learn more
        </Link>
      </>
    ),
    description: ACTIVE_TRACING_DESCRIPTION,
  },
  { value: 'PassThrough', label: "Don't use active tracing" },
];

export function ActiveTracingSection({ mode, values, onChange }: TopicFormSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Active tracing" />}
      headerInfo={<InfoLink topic="Active tracing" />}
      headerDescription={
        'Use AWS X-Ray active tracing for this topic to view its traces and service map in ' +
        'Amazon CloudWatch. Additional costs apply.'
      }
    >
      <RadioGroup
        ariaLabel="Active tracing"
        value={values.tracing}
        items={TRACING_ITEMS}
        onChange={({ detail }) => onChange({ tracing: detail.value as TracingMode })}
      />
    </ExpandableSection>
  );
}
