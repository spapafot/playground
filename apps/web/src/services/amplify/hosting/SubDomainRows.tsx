import { Button, SelectField, Text, TextField } from '@aws-amplify/ui-react';

import { Icon } from '../ui';
import { subDomainErrors, type SubDomainDraft } from './domain-model';

export interface SubDomainRowsProps {
  rows: SubDomainDraft[];
  branchNames: readonly string[];
  /** The branch of a row made with "Add new". */
  defaultBranch: string;
  showErrors: boolean;
  onChange: (rows: SubDomainDraft[]) => void;
}

/** True when the rows can be saved: at least one, each prefix valid and used once. */
export function subDomainRowsValid(rows: readonly SubDomainDraft[]): boolean {
  return rows.length > 0 && subDomainErrors(rows).size === 0;
}

/** The subdomain rows of Add domain and Manage subdomains: prefix, branch, Remove; Add new. */
export function SubDomainRows({
  rows,
  branchNames,
  defaultBranch,
  showErrors,
  onChange,
}: SubDomainRowsProps) {
  const errors = subDomainErrors(rows);
  const nextKey = rows.reduce((highest, row) => Math.max(highest, row.key), -1) + 1;

  function changeRow(key: number, change: Partial<SubDomainDraft>): void {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  return (
    <>
      {rows.map((row) => {
        const error = showErrors ? errors.get(row.key) : undefined;
        return (
          <div key={row.key} className="pg-amh-row pg-amh-row--with-remove">
            <TextField
              label="Subdomain"
              value={row.prefix}
              placeholder="Leave empty for the root domain"
              hasError={error !== undefined}
              errorMessage={error}
              onChange={(event) => changeRow(row.key, { prefix: event.target.value })}
            />
            <SelectField
              label="Branch"
              value={row.branchName}
              onChange={(event) => changeRow(row.key, { branchName: event.target.value })}
            >
              {branchNames.map((branchName) => (
                <option key={branchName} value={branchName}>
                  {branchName}
                </option>
              ))}
            </SelectField>
            <Button
              className="pg-amh-icon-button"
              aria-label="Remove"
              onClick={() => onChange(rows.filter((candidate) => candidate.key !== row.key))}
            >
              <Icon name="trash-2" size={16} />
            </Button>
          </div>
        );
      })}
      <Button
        isFullWidth
        onClick={() => onChange([...rows, { key: nextKey, prefix: '', branchName: defaultBranch }])}
      >
        <Icon name="plus" size={16} />
        Add new
      </Button>
      {showErrors && rows.length === 0 && (
        <Text variation="error">Add at least one subdomain.</Text>
      )}
    </>
  );
}
