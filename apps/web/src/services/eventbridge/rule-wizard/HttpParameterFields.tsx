import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KeyValueEditor } from '../components/KeyValueEditor';
import { OptionalLabel } from '../components/OptionalLabel';
import type { KeyValueDraft, RuleTargetErrors, TargetHttpDraft } from './rule-target-model';

const VALUE_DESCRIPTION = 'A value can be a path of the event, such as $.detail.id.';

const createEntry = (): KeyValueDraft => ({ key: '', value: '' });

interface HttpParameterFieldsProps {
  value: TargetHttpDraft;
  errors: Pick<RuleTargetErrors, 'pathParameters' | 'headers' | 'queryStrings'>;
  onChange: (value: TargetHttpDraft) => void;
}

/** What a request to an API carries besides its body. */
export function HttpParameterFields({ value, errors, onChange }: HttpParameterFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label={<OptionalLabel>Path parameters</OptionalLabel>}
        description="The values of the * parts of the path, in order."
        constraintText="Separate the values with commas."
        errorText={errors.pathParameters}
      >
        <Input
          value={value.pathParameters}
          placeholder="$.detail.id"
          onChange={({ detail }) => onChange({ ...value, pathParameters: detail.value })}
        />
      </FormField>
      <KeyValueEditor
        label="Header parameters"
        description={VALUE_DESCRIPTION}
        addButtonText="Add header parameter"
        entries={value.headers}
        createEntry={createEntry}
        errorText={errors.headers}
        onChange={(headers) => onChange({ ...value, headers })}
      />
      <KeyValueEditor
        label="Query string parameters"
        description={VALUE_DESCRIPTION}
        addButtonText="Add query string parameter"
        entries={value.queryStrings}
        createEntry={createEntry}
        errorText={errors.queryStrings}
        onChange={(queryStrings) => onChange({ ...value, queryStrings })}
      />
    </SpaceBetween>
  );
}
