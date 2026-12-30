import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import { useQuery } from '@tanstack/react-query';

import { StreamField } from '../../../components/StreamField';
import {
  hasTargetResourceList,
  listTargetResources,
  type ResourceKind,
  type TargetResourceOption,
  targetResourcesQueryKey,
} from './target-resource-options';

const ARN_PREFIX = 'arn:aws:';
const PLACE = 'us-east-1:000000000000';

interface KindText {
  label: string;
  placeholder: string;
}

const KIND_TEXTS: Partial<Record<ResourceKind, KindText>> = {
  sqs: { label: 'SQS queue', placeholder: `sqs:${PLACE}:my-queue` },
  sns: { label: 'SNS topic', placeholder: `sns:${PLACE}:my-topic` },
  lambda: { label: 'Lambda function', placeholder: `lambda:${PLACE}:function:my-function` },
  events: { label: 'Event bus', placeholder: `events:${PLACE}:event-bus/my-bus` },
  'api-destination': {
    label: 'API destination',
    placeholder: `events:${PLACE}:api-destination/my-destination/my-id`,
  },
  states: { label: 'State machine', placeholder: `states:${PLACE}:stateMachine:my-workflow` },
  dynamodb: {
    label: 'DynamoDB stream',
    placeholder: `dynamodb:${PLACE}:table/my-table/stream/my-stream`,
  },
  ecs: { label: 'ECS cluster', placeholder: `ecs:${PLACE}:cluster/my-cluster` },
  logs: { label: 'Log group', placeholder: `logs:${PLACE}:log-group:/aws/events/my-group` },
  'execute-api': {
    label: 'API method',
    placeholder: `execute-api:${PLACE}:my-api-id/my-stage/POST/my-path`,
  },
  codebuild: { label: 'CodeBuild project', placeholder: `codebuild:${PLACE}:project/my-project` },
  codepipeline: { label: 'Pipeline', placeholder: `codepipeline:${PLACE}:my-pipeline` },
  glue: { label: 'Glue workflow', placeholder: `glue:${PLACE}:workflow/my-workflow` },
  ssm: {
    label: 'Automation runbook',
    placeholder: `ssm:${PLACE}:automation-definition/my-runbook`,
  },
};
const OTHER_TEXT: KindText = { label: 'Resource', placeholder: 'service:region:account:resource' };

interface TargetResourceFieldProps {
  kind: ResourceKind;
  /** The ARN of the resource. */
  value: string;
  onChange: (arn: string) => void;
  errorText?: string;
  /** Replaces the name of the kind, for example "Dead-letter queue". */
  label?: string;
  description?: string;
}

function ListedResourceField({
  kind,
  value,
  onChange,
  errorText,
  label,
  description,
}: TargetResourceFieldProps) {
  const text = KIND_TEXTS[kind] ?? OTHER_TEXT;
  const hasList = hasTargetResourceList(kind);
  const resources = useQuery<TargetResourceOption[], Error>({
    queryKey: targetResourcesQueryKey(kind),
    queryFn: () => listTargetResources(kind),
    enabled: hasList,
    retry: false,
  });
  const fieldLabel = label ?? text.label;

  return (
    <FormField
      label={fieldLabel}
      description={description ?? (hasList ? 'Choose one or enter its ARN.' : 'Enter its ARN.')}
      errorText={errorText}
      constraintText={
        resources.isError
          ? `The list couldn't be loaded: ${resources.error.message} Enter the ARN instead.`
          : undefined
      }
    >
      <Autosuggest
        value={value}
        options={(resources.data ?? []).map(({ arn, name }) => ({
          value: arn,
          label: name,
          description: arn,
        }))}
        statusType={hasList && resources.isPending ? 'loading' : 'finished'}
        loadingText="Loading resources"
        empty={hasList ? 'No resources found' : undefined}
        enteredTextLabel={(enteredText) => `Use: "${enteredText}"`}
        placeholder={`${ARN_PREFIX}${text.placeholder}`}
        ariaLabel={fieldLabel}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

/** Offers the resources Playground knows for a kind of target, and always accepts a typed ARN. */
export function TargetResourceField(props: TargetResourceFieldProps) {
  const { kind, ...fieldProps } = props;
  if (kind === 'kinesis')
    return <StreamField service="kinesis" label="Kinesis stream" {...fieldProps} />;
  if (kind === 'firehose') return <StreamField service="firehose" {...fieldProps} />;
  return <ListedResourceField {...props} />;
}
