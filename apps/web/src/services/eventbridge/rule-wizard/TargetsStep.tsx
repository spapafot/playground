import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { OptionalLabel } from '../components/OptionalLabel';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { DeliverySettingsFields } from '../targets/DeliverySettingsFields';
import { EcsTaskFields } from '../targets/EcsTaskFields';
import { TargetResourceField } from '../targets/TargetResourceField';
import { HttpParameterFields } from './HttpParameterFields';
import {
  createEmptyTarget,
  hasAdditionalSettingsError,
  hasRole,
  isFifoTarget,
  MESSAGE_GROUP_ID_CONSTRAINT,
  needsRole,
  ROLE_NAME_PREFIX,
  RULE_TARGET_KINDS,
  type RuleTargetDraft,
  type RuleTargetErrors,
  takesHttpParameters,
} from './rule-target-model';
import { MAX_TARGETS } from './rule-wizard-model';
import { TargetInputFields } from './TargetInputFields';

/** What Playground does when a target is reached without a role. */
const POLICY_TEXTS: Partial<Record<TargetKind, string>> = {
  sqs: "Without a role, Playground adds a statement to the queue's access policy so that this rule can send messages to it.",
  sns: "Without a role, Playground adds a statement to the topic's access policy so that this rule can publish to it.",
  lambda:
    "Without a role, Playground adds a statement to the function's resource-based policy so that this rule can invoke it.",
  logs: 'Without a role, Playground adds a CloudWatch Logs resource policy so that EventBridge can write to the log group.',
  'execute-api':
    'Without a role, the method must not need IAM authorization, or its resource policy must allow EventBridge.',
};

interface TargetFieldsProps {
  index: number;
  target: RuleTargetDraft;
  errors: RuleTargetErrors;
  onChange: (changes: Partial<RuleTargetDraft>) => void;
}

function ExecutionRoleFields({ target, errors, onChange }: Omit<TargetFieldsProps, 'index'>) {
  const [defaultRoleName] = useState(() =>
    target.role.mode === 'new' ? target.role.roleName : suggestRoleName(ROLE_NAME_PREFIX),
  );
  return (
    <SpaceBetween size="m">
      {!needsRole(target.kind) && (
        <Checkbox
          checked={target.usesRole}
          description={target.kind ? POLICY_TEXTS[target.kind] : undefined}
          onChange={({ detail }) => onChange({ usesRole: detail.checked })}
        >
          Use execution role
        </Checkbox>
      )}
      {hasRole(target) && (
        <FormField
          label="Execution role"
          description="EventBridge uses this role to reach the target. A new role is allowed to use this target only."
        >
          <ServiceRoleField
            value={target.role}
            defaultRoleName={defaultRoleName}
            serviceId="eventbridge"
            servicePrincipal="events.amazonaws.com"
            errorText={errors.role}
            onChange={(role) => onChange({ role })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

/** The settings that only one kind of target has. */
function KindFields({ index, target, errors, onChange }: TargetFieldsProps) {
  const number = index + 1;
  if (isFifoTarget(target)) {
    return (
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
    );
  }
  if (target.kind === 'kinesis') {
    return (
      <FormField
        label={<OptionalLabel>Partition key path</OptionalLabel>}
        description="The JSON path of the value that decides the shard. The default is the ID of the event."
      >
        <Input
          value={target.partitionKeyPath}
          placeholder="$.detail.id"
          onChange={({ detail }) => onChange({ partitionKeyPath: detail.value })}
        />
      </FormField>
    );
  }
  if (target.kind === 'ecs') {
    return (
      <EcsTaskFields
        value={target.ecsTask}
        errors={errors.ecsTask ?? {}}
        onChange={(ecsTask) => onChange({ ecsTask })}
      />
    );
  }
  if (takesHttpParameters(target.kind)) {
    return (
      <HttpParameterFields
        value={target.http}
        errors={errors}
        onChange={(http) => onChange({ http })}
      />
    );
  }
  return null;
}

function AdditionalSettings({ target, errors, onChange }: Omit<TargetFieldsProps, 'index'>) {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <ExpandableSection
      headerText="Additional settings"
      expanded={isExpanded || hasAdditionalSettingsError(errors)}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      <SpaceBetween size="l">
        <TargetInputFields target={target} errors={errors} onChange={onChange} />
        <DeliverySettingsFields
          value={target.delivery}
          errors={errors.delivery ?? {}}
          deadLetterQueueDescription="Playground adds a statement to the queue's access policy so that this rule can send messages to it."
          onChange={(delivery) => onChange({ delivery })}
        />
      </SpaceBetween>
    </ExpandableSection>
  );
}

interface TargetContainerProps extends TargetFieldsProps {
  canRemove: boolean;
  onRemove: () => void;
}

function TargetContainer({ canRemove, onRemove, ...fields }: TargetContainerProps) {
  const { index, target, errors, onChange } = fields;
  const { kind } = target;
  const number = index + 1;
  // A rule made elsewhere can have a target that the list doesn't offer
  const kinds =
    kind && !RULE_TARGET_KINDS.includes(kind) ? [...RULE_TARGET_KINDS, kind] : RULE_TARGET_KINDS;
  const options = kinds.map((value) => ({
    value: value as string,
    label: TARGET_KIND_LABELS[value],
  }));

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
        <FormField label="Target type" errorText={errors.kind}>
          <Select
            ariaLabel={`Target type ${number}`}
            selectedOption={options.find(({ value }) => value === kind) ?? null}
            options={options}
            placeholder="Choose a target type"
            filteringType="auto"
            onChange={({ detail }) => {
              const { key, id, role } = target;
              const changed = detail.selectedOption.value as TargetKind;
              if (changed !== kind) {
                onChange({ ...createEmptyTarget(), key, id, role, kind: changed });
              }
            }}
          />
        </FormField>
        {kind && (
          <TargetResourceField
            kind={kind}
            value={target.arn}
            errorText={errors.arn}
            onChange={(arn) => onChange({ arn })}
          />
        )}
        <KindFields {...fields} />
        {kind && <ExecutionRoleFields target={target} errors={errors} onChange={onChange} />}
        {kind && <AdditionalSettings target={target} errors={errors} onChange={onChange} />}
      </SpaceBetween>
    </Container>
  );
}

interface TargetsStepProps {
  targets: RuleTargetDraft[];
  /** Errors per target index; empty until the step has been validated once. */
  errors: RuleTargetErrors[];
  onChange: (targets: RuleTargetDraft[]) => void;
}

export function TargetsStep({ targets, errors, onChange }: TargetsStepProps) {
  function changeTarget(index: number, changes: Partial<RuleTargetDraft>): void {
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
          canRemove={targets.length > 1}
          onChange={(changes) => changeTarget(index, changes)}
          onRemove={() => onChange(targets.filter((_target, targetIndex) => targetIndex !== index))}
        />
      ))}
      {targets.length > MAX_TARGETS && (
        <Alert type="error" header={`A rule can have up to ${MAX_TARGETS} targets`}>
          Remove {targets.length - MAX_TARGETS} of these {targets.length} targets to save the rule.
        </Alert>
      )}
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
