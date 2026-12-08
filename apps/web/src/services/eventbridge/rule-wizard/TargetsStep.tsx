import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { isUnsupported } from '../../../api/client';
import { useQueues } from '../../../api/queries';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { isFifoQueueName, resourceNameFromArn, TARGET_KIND_LABELS } from '../eventbridge-format';
import { useSnsTopicOptions } from '../eventbridge-queries';
import type { EventBusSummary } from '../eventbridge-types';
import {
  createEmptyTarget,
  defaultRoleArn,
  MAX_TARGETS,
  MESSAGE_GROUP_ID_CONSTRAINT,
  type TargetDraft,
  type TargetErrors,
  type TargetType,
} from './rule-wizard-model';

const TARGET_TYPES: TargetType[] = ['sqs', 'sns', 'lambda', 'events'];
const UNSUPPORTED_REASON = 'Not supported by the emulator';
const LAMBDA_ARN_PLACEHOLDER = 'arn:aws:lambda:us-east-1:000000000000:function:my-function';
const TOPIC_ARN_PLACEHOLDER = 'arn:aws:sns:us-east-1:000000000000:my-topic';

interface TargetSources {
  queueOptions: SelectProps.Option[];
  isLoadingQueues: boolean;
  queuesUnavailableReason: string | undefined;
  topicOptions: SelectProps.Option[];
  isLoadingTopics: boolean;
  /** No topic list to pick from, so the topic is entered as an ARN. */
  enterTopicArn: boolean;
  eventBuses: EventBusSummary[];
  isLoadingEventBuses: boolean;
}

function selectedArnOption(options: SelectProps.Option[], arn: string): SelectProps.Option | null {
  if (!arn) return null;
  return (
    options.find((option) => option.value === arn) ?? {
      value: arn,
      label: resourceNameFromArn(arn),
    }
  );
}

interface TargetContainerProps {
  index: number;
  target: TargetDraft;
  errors: TargetErrors;
  ruleEventBusName: string;
  accountId: string;
  sources: TargetSources;
  canRemove: boolean;
  onChange: (changes: Partial<TargetDraft>) => void;
  onRemove: () => void;
}

function TargetContainer({
  index,
  target,
  errors,
  ruleEventBusName,
  accountId,
  sources,
  canRemove,
  onChange,
  onRemove,
}: TargetContainerProps) {
  const number = index + 1;
  const typeOptions: SelectProps.Option[] = TARGET_TYPES.map((type) => ({
    value: type,
    label: TARGET_KIND_LABELS[type],
    disabled: type === 'sqs' && sources.queuesUnavailableReason !== undefined,
    disabledReason: type === 'sqs' ? sources.queuesUnavailableReason : undefined,
  }));
  const otherEventBusOptions = sources.eventBuses
    .filter((eventBus) => eventBus.name !== ruleEventBusName)
    .map((eventBus) => ({ value: eventBus.arn, label: eventBus.name }));

  function changeType(type: TargetType): void {
    if (type === target.type) return;
    onChange({
      type,
      arn: '',
      messageGroupId: '',
      roleArn: type === 'events' ? defaultRoleArn(accountId) : '',
    });
  }

  const isFifoQueue = target.type === 'sqs' && isFifoQueueName(resourceNameFromArn(target.arn));

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            canRemove && (
              <Button formAction="none" onClick={onRemove}>
                Remove
              </Button>
            )
          }
        >
          Target {number}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Target type" errorText={errors.type}>
          <Select
            ariaLabel={`Target type ${number}`}
            selectedOption={typeOptions.find((option) => option.value === target.type) ?? null}
            options={typeOptions}
            placeholder="Choose a target type"
            onChange={({ detail }) => changeType(detail.selectedOption.value as TargetType)}
          />
        </FormField>

        {target.type === 'sqs' && (
          <FormField
            label="Queue"
            description="Playground adds a statement to the queue's access policy so that this rule can send messages to it."
            errorText={errors.arn}
          >
            <Select
              ariaLabel={`Queue ${number}`}
              selectedOption={selectedArnOption(sources.queueOptions, target.arn)}
              options={sources.queueOptions}
              statusType={sources.isLoadingQueues ? 'loading' : 'finished'}
              loadingText="Loading queues"
              empty="No queues"
              filteringType="auto"
              placeholder="Choose a queue"
              onChange={({ detail }) =>
                onChange({ arn: detail.selectedOption.value ?? '', messageGroupId: '' })
              }
            />
          </FormField>
        )}
        {isFifoQueue && (
          <FormField
            label="Message group ID"
            description="The tag that specifies that a message belongs to a specific message group."
            constraintText={MESSAGE_GROUP_ID_CONSTRAINT}
            errorText={errors.messageGroupId}
          >
            <Input
              ariaLabel={`Message group ID ${number}`}
              value={target.messageGroupId}
              onChange={({ detail }) => onChange({ messageGroupId: detail.value })}
            />
          </FormField>
        )}

        {target.type === 'sns' && !sources.enterTopicArn && (
          <FormField
            label="Topic"
            description="Playground adds a statement to the topic's access policy so that this rule can publish to it."
            errorText={errors.arn}
          >
            <Select
              ariaLabel={`Topic ${number}`}
              selectedOption={selectedArnOption(sources.topicOptions, target.arn)}
              options={sources.topicOptions}
              statusType={sources.isLoadingTopics ? 'loading' : 'finished'}
              loadingText="Loading topics"
              empty="No topics"
              filteringType="auto"
              placeholder="Choose a topic"
              onChange={({ detail }) => onChange({ arn: detail.selectedOption.value ?? '' })}
            />
          </FormField>
        )}
        {target.type === 'sns' && sources.enterTopicArn && (
          <FormField
            label="Topic ARN"
            description="The topic list isn't available, so enter the topic's ARN. Playground adds a statement to the topic's access policy so that this rule can publish to it."
            errorText={errors.arn}
          >
            <Input
              ariaLabel={`Topic ARN ${number}`}
              value={target.arn}
              placeholder={TOPIC_ARN_PLACEHOLDER}
              onChange={({ detail }) => onChange({ arn: detail.value })}
            />
          </FormField>
        )}

        {target.type === 'lambda' && (
          <LambdaFunctionField
            label="Function"
            description="Choose a function or enter its ARN. Playground adds a statement to the function's resource-based policy so that this rule can invoke it."
            ariaLabel={`Function ${number}`}
            placeholder={LAMBDA_ARN_PLACEHOLDER}
            valueAs="arn"
            value={target.arn}
            errorText={errors.arn}
            onChange={(arn) => onChange({ arn })}
          />
        )}

        {target.type === 'events' && (
          <>
            <FormField label="Event bus" errorText={errors.arn}>
              <Select
                ariaLabel={`Target event bus ${number}`}
                selectedOption={selectedArnOption(otherEventBusOptions, target.arn)}
                options={otherEventBusOptions}
                statusType={sources.isLoadingEventBuses ? 'loading' : 'finished'}
                loadingText="Loading event buses"
                empty="No other event buses"
                placeholder="Choose an event bus"
                onChange={({ detail }) => onChange({ arn: detail.selectedOption.value ?? '' })}
              />
            </FormField>
            <FormField
              label="Execution role ARN"
              description="EventBridge uses this role to send events to the other event bus. The emulator doesn't check that the role exists."
              errorText={errors.roleArn}
            >
              <Input
                ariaLabel={`Execution role ARN ${number}`}
                value={target.roleArn}
                onChange={({ detail }) => onChange({ roleArn: detail.value })}
              />
            </FormField>
          </>
        )}
      </SpaceBetween>
    </Container>
  );
}

interface TargetsStepProps {
  targets: TargetDraft[];
  /** Errors per target index; empty until the step has been validated once. */
  errors: TargetErrors[];
  ruleEventBusName: string;
  accountId: string;
  eventBuses: EventBusSummary[];
  isLoadingEventBuses: boolean;
  onChange: (targets: TargetDraft[]) => void;
}

export function TargetsStep({
  targets,
  errors,
  ruleEventBusName,
  accountId,
  eventBuses,
  isLoadingEventBuses,
  onChange,
}: TargetsStepProps) {
  const queues = useQueues();
  const topics = useSnsTopicOptions();

  const sources: TargetSources = {
    queueOptions: (queues.data ?? []).map((queue) => ({ value: queue.arn, label: queue.name })),
    isLoadingQueues: queues.isPending,
    queuesUnavailableReason: queues.error
      ? isUnsupported(queues.error)
        ? UNSUPPORTED_REASON
        : `Queues couldn't be loaded: ${queues.error.message}`
      : undefined,
    topicOptions: (topics.data ?? []).map((topic) => ({ value: topic.arn, label: topic.name })),
    isLoadingTopics: topics.isPending,
    enterTopicArn: topics.isError || (topics.isSuccess && topics.data.length === 0),
    eventBuses,
    isLoadingEventBuses,
  };

  function changeTarget(index: number, changes: Partial<TargetDraft>): void {
    onChange(
      targets.map((target, targetIndex) =>
        targetIndex === index ? { ...target, ...changes } : target,
      ),
    );
  }

  return (
    <SpaceBetween size="l">
      {targets.map((target, index) => (
        <TargetContainer
          key={target.key}
          index={index}
          target={target}
          errors={errors[index] ?? {}}
          ruleEventBusName={ruleEventBusName}
          accountId={accountId}
          sources={sources}
          canRemove={targets.length > 1}
          onChange={(changes) => changeTarget(index, changes)}
          onRemove={() => onChange(targets.filter((_target, targetIndex) => targetIndex !== index))}
        />
      ))}
      <SpaceBetween size="xs">
        <Box>
          <Button
            formAction="none"
            disabled={targets.length >= MAX_TARGETS}
            onClick={() => onChange([...targets, createEmptyTarget()])}
          >
            Add another target
          </Button>
        </Box>
        <Box variant="small" color="text-body-secondary">
          You can add up to {MAX_TARGETS} targets.
        </Box>
      </SpaceBetween>
    </SpaceBetween>
  );
}
