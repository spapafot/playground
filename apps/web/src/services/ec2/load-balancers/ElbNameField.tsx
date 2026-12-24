import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import { ApiError } from '../../../api/client';

/** DuplicateLoadBalancerName, DuplicateTargetGroupNameException, DuplicateTrustStoreName ... */
const NAME_TAKEN_CODE = /^Duplicate\w*Name(Exception)?$/;

export function isNameTaken(error: unknown): boolean {
  return error instanceof ApiError && NAME_TAKEN_CODE.test(error.code);
}

/** Why the last create was refused, as long as the field still holds the name that is taken. */
export function takenNameError(
  create: { error: ApiError | null; variables: { name: string } | undefined },
  name: string,
): string | undefined {
  return isNameTaken(create.error) && create.variables?.name === name
    ? create.error?.message
    : undefined;
}

interface ElbNameFieldProps {
  label: string;
  controlId: string;
  description: string;
  constraintText: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** What is wrong with the characters of the name. */
  errorText?: string;
  /** See `takenNameError`. */
  takenError?: string;
}

/** The name field of a create form, which also shows that the API found the name taken. */
export function ElbNameField({
  label,
  controlId,
  description,
  constraintText,
  placeholder,
  value,
  onChange,
  errorText,
  takenError,
}: ElbNameFieldProps) {
  return (
    <FormField
      label={label}
      controlId={controlId}
      description={description}
      constraintText={constraintText}
      errorText={errorText ?? takenError}
    >
      <Input
        controlId={controlId}
        placeholder={placeholder}
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
