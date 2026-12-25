import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

interface Details {
  name: string;
  description: string;
}

interface NameAndDescriptionFieldsProps {
  values: Details;
  onChange: (changes: Partial<Details>) => void;
  /** Shown once the form was submitted. */
  errors: Record<keyof Details, string | null> | null;
  nameConstraint: string;
  descriptionConstraint: string;
  /** On an edit form, where the service takes no new name. */
  isNameReadOnly?: boolean;
}

/** The first two fields of a create or edit form. */
export function NameAndDescriptionFields({
  values,
  onChange,
  errors,
  nameConstraint,
  descriptionConstraint,
  isNameReadOnly = false,
}: NameAndDescriptionFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Name"
        constraintText={isNameReadOnly ? "The name can't be changed." : nameConstraint}
        errorText={errors?.name}
      >
        <Input
          value={values.name}
          placeholder="Enter a name"
          disabled={isNameReadOnly}
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <>
            Description - <i>optional</i>
          </>
        }
        constraintText={descriptionConstraint}
        errorText={errors?.description}
      >
        <Textarea
          value={values.description}
          placeholder="Enter a description"
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
