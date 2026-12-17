import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { OptionalLabel } from './OptionalLabel';
import { MAX_FILTERS, type PollerDraft, type PollerErrors } from './poller-form';

interface FilterCriteriaFieldProps {
  draft: PollerDraft;
  errors: PollerErrors;
  onChange: (changes: Partial<PollerDraft>) => void;
}

export function FilterCriteriaField({ draft, errors, onChange }: FilterCriteriaFieldProps) {
  const { filters } = draft;
  const setFilter = (position: number, value: string) =>
    onChange({ filters: filters.map((filter, index) => (index === position ? value : filter)) });

  return (
    <SpaceBetween size="l">
      <FormField
        label={<OptionalLabel text="Filter criteria" />}
        description="Define the filtering criteria to determine whether or not to process an event. Each filter must be in a valid JSON format in filter rule syntax."
        constraintText="During trigger creation, Lambda translates your filter(s) into a single JSON structure containing all your filtering criteria."
        stretch
      >
        <SpaceBetween size="s">
          {filters.map((filter, position) => (
            <FormField key={position} errorText={errors.filterErrors?.[position]} stretch>
              <div className="lambda-unit-input lambda-wide-input">
                <Textarea
                  value={filter}
                  rows={2}
                  placeholder='{ "body": { "type": ["order"] } }'
                  ariaLabel={`Filter ${position + 1}`}
                  onChange={({ detail }) => setFilter(position, detail.value)}
                />
                <Button
                  formAction="none"
                  ariaLabel={`Remove filter ${position + 1}`}
                  onClick={() =>
                    onChange({ filters: filters.filter((_filter, index) => index !== position) })
                  }
                >
                  Remove
                </Button>
              </div>
            </FormField>
          ))}
          <Button
            formAction="none"
            ariaLabel="Add filter"
            disabled={filters.length >= MAX_FILTERS}
            onClick={() => onChange({ filters: [...filters, ''] })}
          >
            Add
          </Button>
        </SpaceBetween>
      </FormField>
      {filters.length > 0 && (
        <Checkbox
          checked={draft.isFilterEncrypted}
          description="Lambda will use this key to encrypt and decrypt your resources."
          onChange={({ detail }) => onChange({ isFilterEncrypted: detail.checked })}
        >
          Encrypt filter criteria with customer managed KMS key
        </Checkbox>
      )}
      {filters.length > 0 && draft.isFilterEncrypted && (
        <KmsKeyField
          value={draft.kmsKeyArn}
          description="Choose a key or enter its ARN. Its key policy must allow lambda.amazonaws.com to decrypt."
          errorText={errors.kmsKeyArn}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}
