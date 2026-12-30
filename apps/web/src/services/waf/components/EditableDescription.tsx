import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';

export interface EditableDescriptionProps {
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

/** The text with a pencil, and the field once the pencil was used. */
export function EditableDescription({ value, error, onChange }: EditableDescriptionProps) {
  const [isEditing, setIsEditing] = useState(false);
  if (!isEditing) {
    return (
      <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
        <span>{value || EMPTY_VALUE}</span>
        <Button
          variant="inline-icon"
          iconName="edit"
          ariaLabel="Edit description"
          formAction="none"
          onClick={() => setIsEditing(true)}
        />
      </SpaceBetween>
    );
  }
  return (
    <FormField constraintText="The description can have up to 256 characters." errorText={error}>
      <Textarea
        value={value}
        rows={2}
        autoFocus
        ariaLabel="Description"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
