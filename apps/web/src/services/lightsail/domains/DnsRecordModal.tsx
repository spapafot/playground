import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { changedFields, isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { lightsailQueryKeys } from '../lightsail-queries';
import {
  canBeAlias,
  draftFromEntry,
  emptyRecordDraft,
  formatRecordType,
  RECORD_TYPES,
  recordDraftErrors,
  recordName,
  type RecordDraft,
  type RecordErrors,
  toEntryInput,
} from './dns-record-form';
import { useAliasTargets, useCreateDomainEntry, useUpdateDomainEntry } from './domains-queries';
import {
  type AliasTarget,
  DOMAIN_ENTRY_TYPES,
  type DomainEntrySummary,
  type DomainSummary,
} from './domains-types';

const RESOURCE_TYPE_LABELS: Record<AliasTarget['resourceType'], string> = {
  LoadBalancer: 'Load balancer',
  Distribution: 'Distribution',
  ContainerService: 'Container service',
};

/** What an A or AAAA record resolves to: the switch and the field of each choice. */
const TARGET_FIELDS = ['isAlias', 'value', 'aliasTarget'] as const;

interface DnsRecordModalProps {
  domain: DomainSummary;
  /** The record to edit; omit to add one. */
  entryId?: string;
  onDismiss: () => void;
}

function findEntry(domain: DomainSummary, entryId?: string): DomainEntrySummary | undefined {
  return domain.entries.find((entry) => entry.id === entryId);
}

function aliasOptions(targets: readonly AliasTarget[]): SelectProps.Option[] {
  return targets.map((target) => ({
    value: target.dnsName,
    label: target.name,
    description: `${RESOURCE_TYPE_LABELS[target.resourceType]} · ${target.dnsName}`,
  }));
}

/**
 * Add or edit one DNS record (built without a capture): the type (fixed while editing), the
 * record name under the zone and the type's own value fields. An A or AAAA record can
 * instead be an alias of a load balancer, distribution or container service of the account.
 */
export function DnsRecordModal({ domain, entryId, onDismiss }: DnsRecordModalProps) {
  const zoneName = domain.name;
  const isEditing = entryId !== undefined;
  const form = useEditForm(
    lightsailQueryKeys.domain(zoneName),
    domain,
    (state): RecordDraft => {
      const entry = findEntry(state, entryId);
      return entry ? draftFromEntry(entry, zoneName) : emptyRecordDraft();
    },
    // A name and what it resolves to are one statement, so the record stays as the user sees it
    { reapply: (_opened, current) => current },
  );
  const { values: draft, change } = form;
  const [isSubmitted, setSubmitted] = useState(false);
  const aliasTargets = useAliasTargets();
  const createEntry = useCreateDomainEntry(zoneName);
  const updateEntry = useUpdateDomainEntry(zoneName);
  const { notify } = useNotifications();
  const draftErrors = isEditing
    ? errorsOfChanges(recordDraftErrors(draft), draft, form.opened, {
        value: TARGET_FIELDS,
        aliasTarget: TARGET_FIELDS,
      })
    : recordDraftErrors(draft);
  const errors: RecordErrors = isSubmitted ? draftErrors : {};
  const storedEntry = findEntry(form.state, entryId);
  const typeInfo = RECORD_TYPES[draft.type];
  const targets = aliasTargets.data ?? [];
  const canAlias = canBeAlias(draft.type) && (targets.length > 0 || draft.isAlias);
  const isSaving = createEntry.isPending || updateEntry.isPending;

  function save(): void {
    setSubmitted(true);
    if (Object.keys(draftErrors).length > 0) return;
    const input = toEntryInput(draft, zoneName);
    const label = `${formatRecordType(input.type)} ${input.name}`;
    if (!storedEntry) {
      createEntry.mutate(input, {
        onSuccess: () => {
          notify({ type: 'success', content: `Added the ${label}.` });
          onDismiss();
        },
      });
      return;
    }
    if (isSameValue(form.opened, draft)) {
      onDismiss();
      return;
    }
    // A stored name or target that the form shows in another way stays as it is
    const entry = {
      name: storedEntry.name,
      target: storedEntry.target,
      isAlias: storedEntry.isAlias,
      ...changedFields(toEntryInput(form.opened, zoneName), input),
      type: input.type,
    };
    updateEntry.mutate(
      { entry, loaded: storedEntry },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Saved the ${label}.` });
          onDismiss();
        },
        onError: (error) => {
          form.reloadAfter(error);
        },
      },
    );
  }

  function renderNumberField(
    field: 'priority' | 'weight' | 'port',
    label: string,
    description: string,
  ) {
    return (
      <FormField label={label} description={description} errorText={errors[field]}>
        <Input
          type="number"
          inputMode="numeric"
          value={draft[field]}
          onChange={({ detail }) => change({ [field]: detail.value })}
        />
      </FormField>
    );
  }

  function renderValueFields() {
    if (draft.type === 'MX' || draft.type === 'SRV') {
      return (
        <SpaceBetween size="m">
          <ColumnLayout columns={draft.type === 'SRV' ? 3 : 1}>
            {renderNumberField('priority', 'Priority', 'Lower values are tried first.')}
            {draft.type === 'SRV' &&
              renderNumberField('weight', 'Weight', 'Shares traffic between equal priorities.')}
            {draft.type === 'SRV' && renderNumberField('port', 'Port', 'The service port.')}
          </ColumnLayout>
          <FormField label={typeInfo.valueLabel} errorText={errors.host}>
            <Input
              value={draft.host}
              placeholder={typeInfo.valuePlaceholder}
              onChange={({ detail }) => change({ host: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      );
    }
    return (
      <SpaceBetween size="m">
        {canAlias && (
          <FormField label="Resolves to">
            <RadioGroup
              value={draft.isAlias ? 'alias' : 'address'}
              onChange={({ detail }) => change({ isAlias: detail.value === 'alias' })}
              items={[
                { value: 'address', label: 'An IP address' },
                {
                  value: 'alias',
                  label: 'A Lightsail resource',
                  description:
                    'An alias of a load balancer, distribution or container service, by its address.',
                },
              ]}
            />
          </FormField>
        )}
        {canBeAlias(draft.type) && draft.isAlias ? (
          <FormField label="Resource" errorText={errors.aliasTarget}>
            <Select
              ariaLabel="Resource"
              placeholder="Choose a resource"
              selectedOption={
                aliasOptions(targets).find((option) => option.value === draft.aliasTarget) ??
                (draft.aliasTarget ? { value: draft.aliasTarget, label: draft.aliasTarget } : null)
              }
              options={aliasOptions(targets)}
              onChange={({ detail }) => change({ aliasTarget: detail.selectedOption.value ?? '' })}
              statusType={aliasTargets.isPending ? 'loading' : 'finished'}
              loadingText="Loading resources"
              empty="No load balancers, distributions or container services"
            />
          </FormField>
        ) : (
          <FormField label={canAlias ? 'IP address' : typeInfo.valueLabel} errorText={errors.value}>
            <Input
              ariaLabel={canAlias ? 'IP address' : typeInfo.valueLabel}
              value={draft.value}
              placeholder={typeInfo.valuePlaceholder}
              onChange={({ detail }) => change({ value: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    );
  }

  return (
    <FormModal
      header={isEditing ? 'Edit record' : 'Add record'}
      saveLabel={isEditing ? 'Save' : 'Add record'}
      saving={isSaving}
      error={
        isEditing
          ? saveFailure(updateEntry.error, 'Failed to save the record')
          : saveFailure(createEntry.error, 'Failed to add the record')
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Record type"
          description={isEditing ? 'The type of a record cannot change.' : typeInfo.description}
        >
          <Select
            ariaLabel="Record type"
            disabled={isEditing}
            selectedOption={{ value: draft.type, label: typeInfo.label }}
            options={DOMAIN_ENTRY_TYPES.map((type) => ({
              value: type,
              label: RECORD_TYPES[type].label,
              description: RECORD_TYPES[type].description,
            }))}
            onChange={({ detail }) => {
              const type = DOMAIN_ENTRY_TYPES.find((id) => id === detail.selectedOption.value);
              if (type) change({ ...emptyRecordDraft(type), subdomain: draft.subdomain });
            }}
          />
        </FormField>
        <FormField
          label="Record name"
          description="Leave it empty for the zone itself. Use * as the first part for a wildcard."
          constraintText={`Full name: ${recordName(draft.subdomain, zoneName)}`}
          errorText={errors.subdomain}
          secondaryControl={<Box color="text-body-secondary">.{zoneName}</Box>}
        >
          <Input
            ariaLabel="Record name"
            value={draft.subdomain}
            placeholder="www"
            onChange={({ detail }) => change({ subdomain: detail.value })}
          />
        </FormField>
        {renderValueFields()}
        {form.hasChanged && storedEntry && (
          <ChangedElsewhereAlert setting="The record">
            {`Saving again replaces the stored record: ${storedEntry.name} resolves to ${storedEntry.target}${storedEntry.isAlias ? ' (alias)' : ''}.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
