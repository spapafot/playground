import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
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

/** Stop sequences as tokens, each added with "Add" or Enter. */
export function StopSequencesField({ value, max, onChange }: StopSequencesFieldProps) {
  const [text, setText] = useState('');
  const isFull = max !== undefined && value.length >= max;

  function add(): void {
    if (!text || isFull || value.includes(text)) return;
    onChange([...value, text]);
    setText('');
  }

  return (
    <FormField
      label="Stop sequences"
      description="The model stops generating the response when it generates one of these."
      constraintText={max === undefined ? undefined : `You can add up to ${max} stop sequences.`}
    >
      <SpaceBetween size="xs">
        <Grid gridDefinition={[{ colspan: 8 }, { colspan: 4 }]}>
          <Input
            value={text}
            placeholder="Enter a stop sequence"
            ariaLabel="Stop sequence"
            onChange={({ detail }) => setText(detail.value)}
            onKeyDown={({ detail }) => {
              if (detail.key === 'Enter') add();
            }}
          />
          <Button formAction="none" disabled={!text || isFull} onClick={add}>
            Add
          </Button>
        </Grid>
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
    </FormField>
  );
}
