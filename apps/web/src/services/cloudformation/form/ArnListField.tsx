import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import type { ReactNode } from 'react';

import './arn-list.css';

interface ArnListFieldProps {
  label: ReactNode;
  description?: string;
  /** Names a row for assistive technology, for example "CloudWatch alarm ARN". */
  itemLabel: string;
  values: readonly string[];
  maxValues: number;
  addButtonText: string;
  errorText?: string | undefined;
  onChange: (values: string[]) => void;
  renderControl: (value: string, onChange: (value: string) => void, label: string) => ReactNode;
}

/** A list of ARNs. The first row is there from the start, as in the console. */
export function ArnListField({
  label,
  description,
  itemLabel,
  values,
  maxValues,
  addButtonText,
  errorText,
  onChange,
  renderControl,
}: ArnListFieldProps) {
  const rows = values.length > 0 ? values : [''];
  return (
    <FormField stretch label={label} description={description} errorText={errorText}>
      <div className="cloudformation-arn-list">
        {rows.map((value, index) => (
          <div key={index} className="cloudformation-arn-row">
            <div>
              {renderControl(
                value,
                (nextValue) =>
                  onChange(rows.map((row, rowIndex) => (rowIndex === index ? nextValue : row))),
                `${itemLabel} ${index + 1}`,
              )}
            </div>
            {(rows.length > 1 || value !== '') && (
              <Button
                ariaLabel={`Remove ${itemLabel} ${index + 1}`}
                onClick={() => onChange(rows.filter((_row, rowIndex) => rowIndex !== index))}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
        <div>
          <Button disabled={rows.length >= maxValues} onClick={() => onChange([...rows, ''])}>
            {addButtonText}
          </Button>
        </div>
      </div>
    </FormField>
  );
}
