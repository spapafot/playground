import FormField from '@cloudscape-design/components/form-field';
import Input, { type InputProps } from '@cloudscape-design/components/input';
import { useEffect, useRef } from 'react';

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

/**
 * The name field of a create form. The answer that a name is taken comes after the submit, when
 * the field can be far above the button, so the focus goes there with the message.
 */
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
  const input = useRef<InputProps.Ref>(null);

  useEffect(() => {
    if (!takenError) return undefined;
    // A wizard that goes back to the step of this field first moves the focus to its heading
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [takenError]);

  return (
    <FormField
      label={label}
      controlId={controlId}
      description={description}
      constraintText={constraintText}
      errorText={errorText ?? takenError}
    >
      <Input
        ref={input}
        controlId={controlId}
        placeholder={placeholder}
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
