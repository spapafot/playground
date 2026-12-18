import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../components/OptionalLabel';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { TargetResourceField } from '../targets/TargetResourceField';
import { InputTemplateField } from './InputTemplateField';
import {
  EMPTY_PIPE_TARGET,
  isFifoTarget,
  PIPE_TARGET_KINDS,
  type PipeTargetDraft,
  type PipeTargetErrors,
} from './pipe-target-model';

const PATH_DESCRIPTION = 'A fixed text, or a path such as $.messageId that reads the record.';
const WAIT = 'wait';
const SEND = 'send';

type TextSetting = {
  [Key in keyof PipeTargetDraft]: PipeTargetDraft[Key] extends string ? Key : never;
}[keyof PipeTargetDraft];

interface TextField {
  setting: TextSetting;
  label: string;
  isOptional?: boolean;
}

function textFields(target: PipeTargetDraft): TextField[] {
  if (isFifoTarget(target)) {
    return [
      { setting: 'messageGroupId', label: 'Message group ID' },
      {
        setting: 'messageDeduplicationId',
        label: 'Message deduplication ID',
        isOptional: true,
      },
    ];
  }
  if (target.kind === 'kinesis') return [{ setting: 'partitionKey', label: 'Partition key' }];
  if (target.kind === 'events') {
    return [
      { setting: 'eventDetailType', label: 'Detail type', isOptional: true },
      { setting: 'eventSource', label: 'Source', isOptional: true },
    ];
  }
  return [];
}

interface PipeTargetStepProps {
  target: PipeTargetDraft;
  errors: PipeTargetErrors;
  onChange: (target: PipeTargetDraft) => void;
}

export function PipeTargetStep({ target, errors, onChange }: PipeTargetStepProps) {
  const { kind } = target;
  const isOfferedKind = PIPE_TARGET_KINDS.some((offered) => offered === kind);
  const kinds: TargetKind[] = [...PIPE_TARGET_KINDS, ...(kind && !isOfferedKind ? [kind] : [])];
  const options = kinds.map((value) => ({ value, label: TARGET_KIND_LABELS[value] }));
  return (
    <Container header={<Header variant="h2">Target</Header>}>
      <SpaceBetween size="l">
        <FormField label="Target service" errorText={errors.kind}>
          <Select
            selectedOption={options.find(({ value }) => value === kind) ?? null}
            options={options}
            placeholder="Choose a target"
            onChange={({ detail }) =>
              onChange({ ...EMPTY_PIPE_TARGET, kind: detail.selectedOption.value as TargetKind })
            }
          />
        </FormField>
        {kind && (
          <TargetResourceField
            kind={kind}
            value={target.arn}
            errorText={errors.arn}
            onChange={(arn) => onChange({ ...target, arn })}
          />
        )}
        {(kind === 'lambda' || kind === 'states') && (
          <FormField label="Invocation type">
            <RadioGroup
              value={target.waitsForResponse ? WAIT : SEND}
              items={[
                {
                  value: WAIT,
                  label: 'Synchronously (REQUEST_RESPONSE)',
                  description:
                    'Waits for the result. Records of a failed call return to the source.',
                },
                {
                  value: SEND,
                  label: 'Asynchronously (FIRE_AND_FORGET)',
                  description: 'Does not wait for the result.',
                },
              ]}
              onChange={({ detail }) =>
                onChange({ ...target, waitsForResponse: detail.value === WAIT })
              }
            />
          </FormField>
        )}
        {textFields(target).map(({ setting, label, isOptional }) => (
          <FormField
            key={setting}
            label={isOptional ? <OptionalLabel>{label}</OptionalLabel> : label}
            description={PATH_DESCRIPTION}
            errorText={errors[setting]}
          >
            <Input
              value={target[setting]}
              onChange={({ detail }) => onChange({ ...target, [setting]: detail.value })}
            />
          </FormField>
        ))}
        {kind && (
          <InputTemplateField
            ariaLabel="Target input template"
            value={target.inputTemplate}
            onChange={(inputTemplate) => onChange({ ...target, inputTemplate })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
