import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import { accountIdError } from '../images/ami-rules';

/** The error under each account row: its format, then duplicates of an earlier row. */
export function sharedAccountErrors(accountIds: readonly string[]): Array<string | undefined> {
  return accountIds.map((accountId, index) => {
    const formatError = accountIdError(accountId);
    if (formatError) return formatError;
    const isDuplicate = accountIds
      .slice(0, index)
      .some((earlier) => earlier.trim() === accountId.trim());
    return isDuplicate ? 'This account ID is already in the list.' : undefined;
  });
}

interface SharedAccountsEditorProps {
  accountIds: readonly string[];
  /** One entry per row, or an empty list while errors are hidden. */
  errors: ReadonlyArray<string | undefined>;
  empty: string;
  onChange: (accountIds: string[]) => void;
}

/** The list of 12-digit account IDs a resource is shared with. */
export function SharedAccountsEditor({
  accountIds,
  errors,
  empty,
  onChange,
}: SharedAccountsEditorProps) {
  return (
    <AttributeEditor
      items={accountIds.map((accountId) => ({ accountId }))}
      addButtonText="Add account ID"
      removeButtonText="Remove"
      empty={empty}
      definition={[
        {
          label: 'AWS account ID',
          control: (account, index) => (
            <Input
              value={account.accountId}
              placeholder="123456789012"
              inputMode="numeric"
              onChange={({ detail }) =>
                onChange(
                  accountIds.map((accountId, rowIndex) =>
                    rowIndex === index ? detail.value : accountId,
                  ),
                )
              }
            />
          ),
          errorText: (_account, index) => errors[index],
        },
      ]}
      onAddButtonClick={() => onChange([...accountIds, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(accountIds.filter((_accountId, index) => index !== detail.itemIndex))
      }
    />
  );
}
