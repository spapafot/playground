import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import type { RuleTargetDraft, RuleTargetErrors, TargetInputType } from './rule-target-model';
import { TARGET_INPUT_LABELS } from './target-input-labels';

const EDITOR_HEIGHT_PX = 160;
const LOG_GROUP_HINT =
  'A log group takes only a JSON object with the fields "timestamp" and "message".';

const INPUT_OPTIONS = Object.entries(TARGET_INPUT_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface TargetInputFieldsProps {
  target: RuleTargetDraft;
  errors: RuleTargetErrors;
  onChange: (changes: Partial<RuleTargetDraft>) => void;
}

function TransformerFields({ target, errors, onChange }: TargetInputFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Input path"
        description={'Names for values of the event, for example {"id": "$.detail.id"}.'}
        stretch
      >
        <JsonEditor
          ariaLabel="Input path"
          value={target.inputPaths}
          height={EDITOR_HEIGHT_PX}
          errorText={errors.inputPaths}
          onChange={(inputPaths) => onChange({ inputPaths })}
        />
      </FormField>
      <FormField
        label="Template"
        description={
          'The text or JSON to send, with the names in angle brackets, for example {"order": <id>}. <aws.events.event>, <aws.events.event.json>, <aws.events.rule-arn>, <aws.events.rule-name> and <aws.events.event.ingestion-time> are always available.'
        }
        stretch
      >
        <JsonEditor
          ariaLabel="Template"
          language="text"
          value={target.inputTemplate}
          height={EDITOR_HEIGHT_PX}
          errorText={errors.inputTemplate}
          onChange={(inputTemplate) => onChange({ inputTemplate })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** "Configure target input": what the target receives for a matched event. */
export function TargetInputFields(props: TargetInputFieldsProps) {
  const { target, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Configure target input"
        description="Customize the text that EventBridge passes to the target."
        constraintText={
          target.kind === 'logs' && target.inputType !== 'event' ? LOG_GROUP_HINT : undefined
        }
      >
        <Select
          selectedOption={INPUT_OPTIONS.find(({ value }) => value === target.inputType) ?? null}
          options={INPUT_OPTIONS}
          onChange={({ detail }) =>
            onChange({ inputType: detail.selectedOption.value as TargetInputType })
          }
        />
      </FormField>
      {target.inputType === 'path' && (
        <FormField
          label="Part of the matched event"
          description="The JSON path of the part to send."
          errorText={errors.inputPath}
        >
          <Input
            value={target.inputPath}
            placeholder="$.detail"
            onChange={({ detail }) => onChange({ inputPath: detail.value })}
          />
        </FormField>
      )}
      {target.inputType === 'constant' && (
        <FormField label="JSON text" stretch>
          <JsonEditor
            ariaLabel="JSON text"
            value={target.constantInput}
            height={EDITOR_HEIGHT_PX}
            errorText={errors.constantInput}
            onChange={(constantInput) => onChange({ constantInput })}
          />
        </FormField>
      )}
      {target.inputType === 'transformer' && <TransformerFields {...props} />}
    </SpaceBetween>
  );
}
