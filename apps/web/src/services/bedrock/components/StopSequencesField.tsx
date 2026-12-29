import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

interface StopSequencesFieldProps {
  value: readonly string[];
  /** No limit when it is left out. */
  max?: number;
  onChange: (value: string[]) => void;
}

/**
 * Stop sequences as tokens, each added with "Add" or Enter. Text that is left in the field is added
 * too: a save or a run takes only the tokens, and would drop it without a word.
 */
export function StopSequencesField({ value, max, onChange }: StopSequencesFieldProps) {
  const [text, setText] = useState('');
  const isFull = max !== undefined && value.length >= max;

  function add(): void {
    if (!text || isFull) return;
    if (!value.includes(text)) onChange([...value, text]);
    setText('');
  }

  return (
    <SpaceBetween size="xs">
      <FormField
        label="Stop sequences"
        description="The model stops generating the response when it generates one of these."
        constraintText={max === undefined ? undefined : `You can add up to ${max} stop sequences.`}
        secondaryControl={
          <Button formAction="none" wrapText={false} disabled={!text || isFull} onClick={add}>
            Add
          </Button>
        }
      >
        <Input
          value={text}
          placeholder="Enter a stop sequence"
          ariaLabel="Stop sequence"
          disabled={isFull}
          onBlur={add}
          onChange={({ detail }) => setText(detail.value)}
          onKeyDown={(event) => {
            if (event.detail.key !== 'Enter') return;
            // Inside a form Enter would also submit it
            event.preventDefault();
            add();
          }}
        />
      </FormField>
      {value.length > 0 && (
        <TokenGroup
          items={value.map((sequence) => ({
            label: sequence,
            dismissLabel: `Remove ${sequence}`,
          }))}
          onDismiss={({ detail }) =>
            onChange(value.filter((_sequence, index) => index !== detail.itemIndex))
          }
        />
      )}
    </SpaceBetween>
  );
}
