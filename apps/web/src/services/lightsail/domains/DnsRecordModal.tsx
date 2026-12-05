import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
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
import { DOMAIN_ENTRY_TYPES, type AliasTarget, type DomainEntrySummary } from './domains-types';

const RESOURCE_TYPE_LABELS: Record<AliasTarget['resourceType'], string> = {
  LoadBalancer: 'Load balancer',
  Distribution: 'Distribution',
};

interface DnsRecordModalProps {
  zoneName: string;
  /** The record to edit; omit to add one. */
  entry?: DomainEntrySummary;
  onDismiss: () => void;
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
 * record name under the zone and the type's own value fields. An A record can instead be an
 * alias of a load balancer or distribution, when the account has one.
 */
export function DnsRecordModal({ zoneName, entry, onDismiss }: DnsRecordModalProps) {
  const isEditing = entry !== undefined;
  const [draft, setDraft] = useState<RecordDraft>(() =>
    entry ? draftFromEntry(entry, zoneName) : emptyRecordDraft(),
  );
  const [isSubmitted, setSubmitted] = useState(false);
  const aliasTargets = useAliasTargets();
  const createEntry = useCreateDomainEntry(zoneName);
  const updateEntry = useUpdateDomainEntry(zoneName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const errors: RecordErrors = isSubmitted ? recordDraftErrors(draft) : {};
  const typeInfo = RECORD_TYPES[draft.type];
  const targets = aliasTargets.data ?? [];
  const canAlias = draft.type === 'A' && (targets.length > 0 || draft.isAlias);
  const isSaving = createEntry.isPending || updateEntry.isPending;

  function change(changes: Partial<RecordDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function save(): void {
    setSubmitted(true);
    if (Object.keys(recordDraftErrors(draft)).length > 0) return;
    const input = toEntryInput(draft, zoneName);
    const label = `${formatRecordType(input.type)} ${input.name}`;
    const callbacks = {
      onSuccess: () => {
        notify({ type: 'success', content: `${isEditing ? 'Saved' : 'Added'} the ${label}.` });
        onDismiss();
      },
      onError: (error: Parameters<typeof reportError>[0]) =>
        reportError(error, `Failed to ${isEditing ? 'save' : 'add'} the ${label}`),
    };
    if (entry) {
      updateEntry.mutate({ entryId: entry.id, entry: input }, callbacks);
    } else {
      createEntry.mutate(input, callbacks);
    }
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
                  description: 'An alias of a load balancer or distribution, by its DNS name.',
                },
              ]}
            />
          </FormField>
        )}
        {draft.type === 'A' && draft.isAlias ? (
          <FormField label="Resource" errorText={errors.aliasTarget}>
            <Select
              ariaLabel="Resource"
              placeholder="Choose a load balancer or distribution"
              selectedOption={
                aliasOptions(targets).find((option) => option.value === draft.aliasTarget) ??
                (draft.aliasTarget ? { value: draft.aliasTarget, label: draft.aliasTarget } : null)
              }
              options={aliasOptions(targets)}
              onChange={({ detail }) => change({ aliasTarget: detail.selectedOption.value ?? '' })}
              statusType={aliasTargets.isPending ? 'loading' : 'finished'}
              loadingText="Loading resources"
              empty="No load balancers or distributions"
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
    <Modal
      visible
      header={isEditing ? 'Edit record' : 'Add record'}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSaving} onClick={save}>
              {isEditing ? 'Save' : 'Add record'}
            </Button>
          </SpaceBetween>
        </Box>
      }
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
              if (type)
                setDraft((current) => ({
                  ...emptyRecordDraft(type),
                  subdomain: current.subdomain,
                }));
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
      </SpaceBetween>
    </Modal>
  );
}
