import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import {
  formatJsonForDisplay,
  type KeyValueRow,
  type SecretValueDraft,
  type SecretValueTab,
  switchSecretValueTab,
  validateKeyValueRows,
  validateSecretValueDraft,
} from '../secret-value';

// The only value type the capture shows
const STRING_TYPE = { value: 'String', label: 'String' };

interface KeyValueEditorProps {
  draft: SecretValueDraft;
  onChange: (draft: SecretValueDraft) => void;
  /** Shows the errors once the user tried to go on. */
  showErrors: boolean;
}

/**
 * The console's "Key/value" and "Plaintext" tabs for a secret value. Switching converts between
 * rows and JSON text; text that is not a flat JSON object of strings stays on Plaintext.
 */
export function KeyValueEditor({ draft, onChange, showErrors }: KeyValueEditorProps) {
  const [viewAsJson, setViewAsJson] = useState(false);
  // The tab a switch to was refused, so the current tab says why
  const [refusedTab, setRefusedTab] = useState<SecretValueTab | null>(null);
  const keyErrors = showErrors ? validateKeyValueRows(draft.rows) : [];
  const draftError = showErrors ? validateSecretValueDraft(draft) : null;
  const formatted = formatJsonForDisplay(draft.plaintext);
  const canViewAsJson = viewAsJson && formatted !== draft.plaintext;

  function updateRow(index: number, changes: Partial<KeyValueRow>): void {
    onChange({
      ...draft,
      rows: draft.rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)),
    });
  }

  function switchTab(tab: SecretValueTab): void {
    const next = switchSecretValueTab(draft, tab);
    setRefusedTab(next === null ? tab : null);
    if (next) onChange(next);
  }

  const keyValueTab = (
    <SpaceBetween size="s">
      {refusedTab === 'plaintext' && (
        <Alert type="info" dismissible onDismiss={() => setRefusedTab(null)}>
          Two rows have the same secret key. Make the keys unique to show the value as plaintext.
        </Alert>
      )}
      <AttributeEditor
        items={draft.rows}
        isItemRemovable={() => draft.rows.length > 1}
        addButtonText="+ Add row"
        removeButtonText="Remove"
        empty="No key/value pairs."
        definition={[
          {
            label: 'Secret key',
            control: (row, index) => (
              <Input
                value={row.key}
                ariaLabel={`Secret key ${index + 1}`}
                onChange={({ detail }) => updateRow(index, { key: detail.value })}
              />
            ),
            errorText: (_row, index) => keyErrors[index],
          },
          {
            label: 'Secret value',
            control: (row, index) => (
              <Input
                value={row.value}
                ariaLabel={`Secret value ${index + 1}`}
                onChange={({ detail }) => updateRow(index, { value: detail.value })}
              />
            ),
          },
          {
            label: 'Secret value type',
            control: (_row, index) => (
              <Select
                selectedOption={STRING_TYPE}
                options={[STRING_TYPE]}
                ariaLabel={`Secret value type ${index + 1}`}
                onChange={() => undefined}
              />
            ),
          },
        ]}
        onAddButtonClick={() =>
          onChange({ ...draft, rows: [...draft.rows, { key: '', value: '' }] })
        }
        onRemoveButtonClick={({ detail }) =>
          onChange({
            ...draft,
            rows: draft.rows.filter((_row, index) => index !== detail.itemIndex),
          })
        }
      />
    </SpaceBetween>
  );

  const plaintextTab = (
    <SpaceBetween size="s">
      {refusedTab === 'key-value' && (
        <Alert type="info" dismissible onDismiss={() => setRefusedTab(null)}>
          This value is not a JSON object of strings, so it can't be shown as key/value pairs.
        </Alert>
      )}
      <Toggle
        checked={viewAsJson}
        description="Formats JSON with indentation for display only. Does not affect the stored secret."
        onChange={({ detail }) => setViewAsJson(detail.checked)}
      >
        View as JSON
      </Toggle>
      {canViewAsJson ? (
        // A separate, read-only editor: the code editor reports its new value after the switch,
        // and the formatted view must never become the stored text
        <JsonEditor
          key="json-view"
          value={formatted}
          onChange={() => undefined}
          ariaLabel="Plaintext secret value"
          language="json"
          readOnly
          height={200}
        />
      ) : (
        <JsonEditor
          key="edit"
          value={draft.plaintext}
          onChange={(plaintext) => onChange({ ...draft, plaintext })}
          ariaLabel="Plaintext secret value"
          language="text"
          height={200}
        />
      )}
    </SpaceBetween>
  );

  return (
    <FormField stretch errorText={draftError ?? undefined}>
      <Tabs
        activeTabId={draft.tab}
        onChange={({ detail }) => switchTab(detail.activeTabId as SecretValueTab)}
        tabs={[
          { id: 'key-value', label: 'Key/value', content: keyValueTab },
          { id: 'plaintext', label: 'Plaintext', content: plaintextTab },
        ]}
      />
    </FormField>
  );
}
