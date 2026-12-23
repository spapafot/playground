import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

import { validateDraft, type FilterList, type FilterRules } from './filter-list';

import '../ecr-inline-row.css';

interface FilterListFieldProps {
  label: string;
  description: string;
  constraintText: string;
  value: FilterList;
  rules: FilterRules;
  /** The error after a submit; "Add filter" shows its own. */
  submitError: string | null;
  onChange: (value: FilterList) => void;
}

/** One filter field next to "Add filter", with the added filters under it. */
export function FilterListField({
  label,
  description,
  constraintText,
  value,
  rules,
  submitError,
  onChange,
}: FilterListFieldProps) {
  const [addError, setAddError] = useState<string | null>(null);
  const error = addError ?? submitError;

  function addFilter(): void {
    const filter = value.draft.trim();
    const draftError = filter ? validateDraft(value, rules) : 'Enter a filter to add.';
    setAddError(draftError);
    if (draftError === null) onChange({ added: [...value.added, filter], draft: '' });
  }

  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={error ?? undefined}
      stretch
    >
      <SpaceBetween size="xs">
        <div className="playground-ecr-inline-row">
          <div className="playground-ecr-inline-grow">
            <Input
              value={value.draft}
              ariaLabel={label}
              invalid={error !== null}
              onChange={({ detail }) => {
                setAddError(null);
                onChange({ ...value, draft: detail.value });
              }}
              onKeyDown={(event) => {
                // Enter adds the filter instead of submitting the whole form
                if (event.detail.key !== 'Enter') return;
                event.preventDefault();
                addFilter();
              }}
            />
          </div>
          <Button formAction="none" onClick={addFilter}>
            Add filter
          </Button>
        </div>
        {value.added.length > 0 && (
          <TokenGroup
            items={value.added.map((filter) => ({
              label: filter,
              dismissLabel: `Remove filter ${filter}`,
            }))}
            onDismiss={({ detail }) =>
              onChange({
                ...value,
                added: value.added.filter((_, index) => index !== detail.itemIndex),
              })
            }
          />
        )}
      </SpaceBetween>
    </FormField>
  );
}
