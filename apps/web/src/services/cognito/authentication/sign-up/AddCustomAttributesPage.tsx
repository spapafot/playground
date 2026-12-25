import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import type { CustomAttributeType } from '../authentication-types';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import {
  CUSTOM_ATTRIBUTE_TYPES,
  type CustomAttributeDraft,
  type CustomAttributeErrors,
  emptyCustomAttributeDraft,
  hasCustomAttributeErrors,
  hasLimits,
  toCustomAttributeInput,
  validateCustomAttributes,
} from './custom-attribute-rules';
import {
  CUSTOM_ATTRIBUTE_PREFIX,
  customAttributes,
  MAX_CUSTOM_ATTRIBUTES,
  MAX_CUSTOM_ATTRIBUTES_PER_REQUEST,
} from './sign-up-format';

const TYPE_OPTIONS = CUSTOM_ATTRIBUTE_TYPES.map((type) => ({ value: type, label: type }));

function CustomAttributesEditor({
  drafts,
  errors,
  maxRows,
  onChange,
}: {
  drafts: CustomAttributeDraft[];
  errors: CustomAttributeErrors[];
  maxRows: number;
  onChange: (drafts: CustomAttributeDraft[]) => void;
}) {
  const remaining = maxRows - drafts.length;

  function update(index: number, changes: Partial<CustomAttributeDraft>): void {
    onChange(
      drafts.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...changes } : draft)),
    );
  }

  return (
    <AttributeEditor
      items={drafts}
      addButtonText="Add another attribute"
      removeButtonText="Remove"
      disableAddButton={remaining <= 0}
      additionalInfo={`You can add ${remaining} more custom attribute${remaining === 1 ? '' : 's'}.`}
      empty="No custom attributes to add."
      definition={[
        {
          label: 'Name',
          control: (draft, index) => (
            <Input
              value={draft.name}
              ariaLabel={`Name of attribute ${index + 1}`}
              placeholder="Enter a name"
              onChange={({ detail }) => update(index, { name: detail.value })}
            />
          ),
          constraintText: () => `Saved as ${CUSTOM_ATTRIBUTE_PREFIX}<name>. Up to 20 characters.`,
          errorText: (_draft, index) => errors[index]?.name,
        },
        {
          label: 'Type',
          control: (draft, index) => (
            <Select
              selectedOption={{ value: draft.dataType, label: draft.dataType }}
              options={TYPE_OPTIONS}
              ariaLabel={`Type of attribute ${index + 1}`}
              onChange={({ detail }) =>
                update(index, { dataType: detail.selectedOption.value as CustomAttributeType })
              }
            />
          ),
        },
        {
          label: 'Min',
          control: (draft, index) => (
            <Input
              value={hasLimits(draft.dataType) ? draft.minimum : ''}
              type="number"
              inputMode="numeric"
              disabled={!hasLimits(draft.dataType)}
              ariaLabel={`Min of attribute ${index + 1}`}
              onChange={({ detail }) => update(index, { minimum: detail.value })}
            />
          ),
          errorText: (_draft, index) => errors[index]?.minimum,
        },
        {
          label: 'Max',
          control: (draft, index) => (
            <Input
              value={hasLimits(draft.dataType) ? draft.maximum : ''}
              type="number"
              inputMode="numeric"
              disabled={!hasLimits(draft.dataType)}
              ariaLabel={`Max of attribute ${index + 1}`}
              onChange={({ detail }) => update(index, { maximum: detail.value })}
            />
          ),
          errorText: (_draft, index) => errors[index]?.maximum,
        },
        {
          label: 'Mutable',
          control: (draft, index) => (
            <Checkbox
              checked={draft.mutable}
              onChange={({ detail }) => update(index, { mutable: detail.checked })}
            />
          ),
        },
      ]}
      onAddButtonClick={() => onChange([...drafts, emptyCustomAttributeDraft()])}
      onRemoveButtonClick={({ detail }) =>
        onChange(drafts.filter((_draft, index) => index !== detail.itemIndex))
      }
    />
  );
}

function AddCustomAttributesForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signUp');
  const existingNames = customAttributes(pool).map((attribute) =>
    attribute.name.slice(CUSTOM_ATTRIBUTE_PREFIX.length),
  );
  const available = MAX_CUSTOM_ATTRIBUTES - existingNames.length;
  const maxRows = Math.min(available, MAX_CUSTOM_ATTRIBUTES_PER_REQUEST);
  const [drafts, setDrafts] = useState<CustomAttributeDraft[]>(() =>
    maxRows > 0 ? [emptyCustomAttributeDraft()] : [],
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.addCustomAttributes, {
    poolId: pool.id,
    returnPath,
    successMessage: `Custom attributes added to user pool ${pool.name}.`,
    failureHeader: 'Failed to add custom attributes',
  });
  const errors = validateCustomAttributes(drafts, existingNames);

  function onSubmit(): void {
    setHasSubmitted(true);
    if (drafts.length === 0 || hasCustomAttributeErrors(errors)) return;
    submit(drafts.map(toCustomAttributeInput));
  }

  return (
    <SettingsForm
      title="Add custom attributes"
      description="Custom attribute names can't be changed after they are added, and custom attributes can't be removed."
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      {available <= 0 && (
        <Alert type="info" header="This user pool has the maximum number of custom attributes">
          A user pool can have up to {MAX_CUSTOM_ATTRIBUTES} custom attributes.
        </Alert>
      )}
      <Container
        header={
          <Header
            variant="h2"
            description={`Add up to ${MAX_CUSTOM_ATTRIBUTES} custom attributes to the user pool. This user pool has ${existingNames.length}.`}
          >
            Custom attributes
          </Header>
        }
      >
        <CustomAttributesEditor
          drafts={drafts}
          errors={hasSubmitted ? errors : []}
          maxRows={maxRows}
          onChange={setDrafts}
        />
      </Container>
    </SettingsForm>
  );
}

export function AddCustomAttributesPage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => <AddCustomAttributesForm pool={pool} />}
    </PoolSettingsContent>
  );
}
