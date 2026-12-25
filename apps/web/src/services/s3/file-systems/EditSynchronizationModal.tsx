import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { isSameContent } from '../shared/is-same-content';
import { useLoadedValue } from '../shared/use-loaded-value';
import { wholeNumberError } from '../shared/whole-number';
import {
  DEFAULT_SYNCHRONIZATION,
  IMPORT_TRIGGER_LABELS,
  importPrefixError,
  importRulesError,
} from './file-system-text';
import { useSetSynchronization } from './file-systems-queries';
import type { ImportTrigger, StoredSynchronization, Synchronization } from './file-systems-types';

const MAX_IMPORT_RULES = 10;
const IMPORT_SIZE_RANGE = { min: 0, max: 52_673_613_135_872 };
const EXPIRATION_RANGE = { min: 1, max: 365 };
const TRIGGER_OPTIONS = Object.entries(IMPORT_TRIGGER_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface RuleDraft {
  prefix: string;
  trigger: ImportTrigger;
  sizeLessThan: string;
}

const NEW_RULE: RuleDraft = { prefix: '', trigger: 'ON_FILE_ACCESS', sizeLessThan: '131072' };

function sizeError({ sizeLessThan }: RuleDraft): string | undefined {
  return wholeNumberError(sizeLessThan, IMPORT_SIZE_RANGE);
}

function ImportRulesEditor({
  rules,
  showErrors,
  onChange,
}: {
  rules: RuleDraft[];
  showErrors: boolean;
  onChange: (rules: RuleDraft[]) => void;
}) {
  function update(index: number, change: Partial<RuleDraft>): void {
    onChange(rules.map((rule, position) => (position === index ? { ...rule, ...change } : rule)));
  }

  return (
    <AttributeEditor
      items={rules}
      addButtonText="Add rule"
      removeButtonText="Remove"
      disableAddButton={rules.length >= MAX_IMPORT_RULES}
      additionalInfo={`You can add up to ${MAX_IMPORT_RULES} rules.`}
      onAddButtonClick={() => onChange([...rules, NEW_RULE])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rules.filter((_, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Prefix',
          errorText: (rule) => (showErrors ? importPrefixError(rule.prefix) : undefined),
          control: (rule, index) => (
            <Input
              value={rule.prefix}
              placeholder="Entire file system"
              onChange={({ detail }) => update(index, { prefix: detail.value })}
            />
          ),
        },
        {
          label: 'Import data',
          control: (rule, index) => (
            <Select
              selectedOption={{ value: rule.trigger, label: IMPORT_TRIGGER_LABELS[rule.trigger] }}
              options={TRIGGER_OPTIONS}
              onChange={({ detail }) =>
                update(index, { trigger: detail.selectedOption.value as ImportTrigger })
              }
            />
          ),
        },
        {
          label: 'Files smaller than (bytes)',
          errorText: (rule) => (showErrors ? sizeError(rule) : undefined),
          control: (rule, index) => (
            <Input
              type="number"
              inputMode="numeric"
              value={rule.sizeLessThan}
              onChange={({ detail }) => update(index, { sizeLessThan: detail.value })}
            />
          ),
        },
      ]}
    />
  );
}

export function EditSynchronizationModal({
  fileSystemId,
  current,
  onDismiss,
}: {
  fileSystemId: string;
  /** The stored rules, null while the default rules apply. */
  current: StoredSynchronization | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setSynchronization = useSetSynchronization(fileSystemId);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(current);
  const [opened] = useState<Synchronization>(() => ({
    importRules: (current ?? DEFAULT_SYNCHRONIZATION).importRules,
    expirationDays: (current ?? DEFAULT_SYNCHRONIZATION).expirationDays,
  }));
  const [rules, setRules] = useState<RuleDraft[]>(() =>
    opened.importRules.map((rule) => ({
      ...rule,
      sizeLessThan: String(rule.sizeLessThan),
    })),
  );
  const [expirationDays, setExpirationDays] = useState(String(opened.expirationDays));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const rulesError = importRulesError(rules);
  const expirationError = wholeNumberError(expirationDays, EXPIRATION_RANGE);
  const hasErrors =
    rulesError !== undefined ||
    expirationError !== undefined ||
    rules.some((rule) => importPrefixError(rule.prefix) ?? sizeError(rule));

  function save(): void {
    setIsSubmitted(true);
    if (hasErrors) return;
    const synchronization = {
      importRules: rules.map((rule) => ({ ...rule, sizeLessThan: Number(rule.sizeLessThan) })),
      expirationDays: Number(expirationDays),
    };
    if (!hasChanged && isSameContent(synchronization, opened)) {
      onDismiss();
      return;
    }
    setSynchronization.mutate(
      { ...synchronization, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully edited the synchronization rules.' });
          onDismiss();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit synchronization rules"
      error={saveFailure(setSynchronization.error, 'Failed to save changes')}
      saving={setSynchronization.isPending}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Import data rules"
          description="The rule with the most specific prefix applies to a file."
          errorText={isSubmitted ? rulesError : undefined}
          stretch
        >
          <ImportRulesEditor rules={rules} showErrors={isSubmitted} onChange={setRules} />
        </FormField>
        <FormField
          label="Days after last access"
          description="File data that is not read for this long leaves the file system. It stays in the bucket."
          errorText={expirationError}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={expirationDays}
            onChange={({ detail }) => setExpirationDays(detail.value)}
          />
        </FormField>
        {hasChanged && <ChangedSettingAlert setting="The synchronization" />}
      </SpaceBetween>
    </FormModal>
  );
}
