import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ValueSelect } from '../components/ValueSelect';
import type { Scope } from '../waf-types';
import {
  type Combination,
  type CombinedDraft,
  type CombinedErrors,
  isSeveral,
  withCombination,
} from './combined-draft';
import { NEW_STATEMENT, type StatementDraft } from './statement-draft';
import { StatementFields } from './StatementFields';
import './combined-fields.css';

const COMBINATION_OPTIONS: { value: Combination; label: string }[] = [
  { value: 'one', label: 'matches the statement' },
  { value: 'and', label: 'matches all the statement (AND)' },
  { value: 'or', label: 'matches at least one of the statements (OR)' },
  { value: 'not', label: 'does not match the statement (NOT)' },
];

interface CombinedFieldsProps {
  draft: CombinedDraft;
  errors: CombinedErrors | undefined;
  scope: Scope;
  onChange: (draft: CombinedDraft) => void;
}

/** "If a request": one statement, or several with AND or OR. */
export function CombinedFields({ draft, errors, scope, onChange }: CombinedFieldsProps) {
  const { combination, statements } = draft;
  const isList = isSeveral(combination);

  function changeStatement(changedIndex: number, changes: Partial<StatementDraft>): void {
    onChange({
      ...draft,
      statements: statements.map((statement, index) =>
        index === changedIndex ? { ...statement, ...changes } : statement,
      ),
    });
  }

  function removeStatement(removedIndex: number): void {
    onChange({
      ...draft,
      statements: statements.filter((_statement, index) => index !== removedIndex),
    });
  }

  return (
    <SpaceBetween size="l">
      <ValueSelect
        label="If a request"
        value={combination}
        options={COMBINATION_OPTIONS}
        errorText={errors?.tooFew}
        onChange={(value) => onChange(withCombination(draft, value as Combination))}
      />
      {statements.map((statement, index) => (
        // The statements have no identity but their position
        <div key={index} role="group" aria-label={`Statement ${index + 1}`}>
          <SpaceBetween size="xs">
            {isList && <Box fontWeight="bold">{`Statement ${index + 1}`}</Box>}
            <StatementFields
              draft={statement}
              errors={errors?.statements[index] ?? {}}
              scope={scope}
              canBeNegated={isList}
              onChange={(changes) => changeStatement(index, changes)}
            />
            {isList && (
              <div className="waf-statement-end">
                <Button
                  formAction="none"
                  ariaLabel={`Remove statement ${index + 1}`}
                  onClick={() => removeStatement(index)}
                >
                  Remove
                </Button>
              </div>
            )}
          </SpaceBetween>
        </div>
      ))}
      {isList && (
        <Button
          formAction="none"
          onClick={() => onChange({ ...draft, statements: [...statements, NEW_STATEMENT] })}
        >
          Add another statement
        </Button>
      )}
    </SpaceBetween>
  );
}
