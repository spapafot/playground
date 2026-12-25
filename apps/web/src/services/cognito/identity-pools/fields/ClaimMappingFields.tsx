import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ProviderKind } from '../identity-pool-types';
import {
  type ClaimDraft,
  type ClaimErrors,
  type ClaimMappingValues,
  EMPTY_CLAIM,
  MAX_CLAIM_MAPPINGS,
} from '../provider-form';
import { CLAIM_MAPPING_LABELS, DEFAULT_CLAIM_MAPPING } from '../provider-labels';
import { TagSessionWarning } from './TagSessionWarning';

const CLAIM_MAPPING_ITEMS = Object.entries(CLAIM_MAPPING_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface ClaimMappingFieldsProps {
  kind: ProviderKind;
  values: ClaimMappingValues;
  errors: readonly ClaimErrors[];
  /** The roles that users of the provider can get, as far as they exist already. */
  roleArns: readonly string[];
  onChange: (values: ClaimMappingValues) => void;
}

/** "Attributes for access control" of one identity provider, without the heading. */
export function ClaimMappingFields({
  kind,
  values,
  errors,
  roleArns,
  onChange,
}: ClaimMappingFieldsProps) {
  const isCustom = values.mode === 'custom';
  const claims = isCustom ? values.claims : DEFAULT_CLAIM_MAPPING;
  const remainingClaims = MAX_CLAIM_MAPPINGS - claims.length;

  function change(index: number, changes: Partial<ClaimDraft>): void {
    onChange({
      ...values,
      claims: values.claims.map((draft, other) =>
        other === index ? { ...draft, ...changes } : draft,
      ),
    });
  }

  return (
    <SpaceBetween size="m">
      <Alert type="info">
        Amazon Cognito can pass attributes for access control session tags to an IAM role only when
        you permit the action sts:TagSession in the role trust policy.
      </Alert>
      {kind === 'cognito' && (
        <Alert type="info">
          Attributes for access control settings for Amazon Cognito user pools apply to all app
          clients that you link from the same user pool. You can apply different user pool
          attributes for access control settings only to separate user pools.
        </Alert>
      )}
      <FormField label="Claim mapping">
        <RadioGroup
          value={values.mode}
          items={CLAIM_MAPPING_ITEMS}
          onChange={({ detail }) =>
            onChange({ ...values, mode: detail.value as ClaimMappingValues['mode'] })
          }
        />
      </FormField>
      {values.mode !== 'inactive' && <TagSessionWarning roleArns={roleArns} />}
      {values.mode !== 'inactive' && (
        <FormField label="Attribute map" stretch>
          <AttributeEditor
            items={claims}
            addButtonText="Add another"
            removeButtonText="Remove"
            isItemRemovable={() => isCustom && claims.length > 1}
            disableAddButton={!isCustom || remainingClaims <= 0}
            additionalInfo={
              isCustom
                ? `You can add ${remainingClaims} more ${remainingClaims === 1 ? 'mapping' : 'mappings'}`
                : undefined
            }
            onAddButtonClick={() =>
              onChange({ ...values, claims: [...values.claims, EMPTY_CLAIM] })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({
                ...values,
                claims: values.claims.filter((_draft, index) => index !== detail.itemIndex),
              })
            }
            definition={[
              {
                label: 'Tag key',
                errorText: (_draft, index) => errors[index]?.tagKey,
                control: (draft, index) => (
                  <Input
                    value={draft.tagKey}
                    disabled={!isCustom}
                    placeholder="Enter a tag key"
                    onChange={({ detail }) => change(index, { tagKey: detail.value })}
                  />
                ),
              },
              {
                label: 'Claim',
                errorText: (_draft, index) => errors[index]?.claim,
                control: (draft, index) => (
                  <Input
                    value={draft.claim}
                    disabled={!isCustom}
                    placeholder="Enter a claim"
                    onChange={({ detail }) => change(index, { claim: detail.value })}
                  />
                ),
              },
            ]}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
