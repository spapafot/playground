import Box from '@cloudscape-design/components/box';
import { type ReactNode, useId } from 'react';

interface FieldGroupProps {
  label: string;
  isOptional?: boolean;
  description?: ReactNode;
  errorText?: string;
  children: ReactNode;
}

/**
 * A label with several controls below it. A FormField would name every one of them after itself,
 * and hide their own labels.
 */
export function FieldGroup({
  label,
  isOptional = false,
  description,
  errorText,
  children,
}: FieldGroupProps) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId}>
      <Box fontWeight="bold">
        <span id={labelId}>
          {label}
          {isOptional && (
            <>
              {' - '}
              <i>optional</i>
            </>
          )}
        </span>
      </Box>
      {description && (
        <Box variant="div" color="text-body-secondary" fontSize="body-s">
          {description}
        </Box>
      )}
      <Box variant="div" margin={{ top: 'xxs' }}>
        {children}
      </Box>
      {errorText && (
        <Box variant="div" color="text-status-error" fontSize="body-s">
          <span role="alert">{errorText}</span>
        </Box>
      )}
    </div>
  );
}
