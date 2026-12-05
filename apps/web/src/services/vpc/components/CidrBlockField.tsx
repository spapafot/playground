import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import type { ReactNode } from 'react';

import './cidr-block-field.css';

import {
  type CidrBounds,
  formatIpCount,
  formatIpv4Cidr,
  type Ipv4Cidr,
  MAX_PREFIX,
  MIN_PREFIX,
  parseIpv4Cidr,
  stepAddress,
  stepPrefix,
} from './cidr';

interface CidrBlockFieldProps {
  label: ReactNode;
  info?: ReactNode;
  description?: ReactNode;
  constraintText?: ReactNode;
  errorText?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** A subnet's VPC block: the steppers keep the value inside it. */
  within?: string;
  disabled?: boolean;
  /** Accessible name of the input when the label is not plain text. */
  ariaLabel?: string;
}

type Stepper = (cidr: Ipv4Cidr, direction: 1 | -1, bounds: CidrBounds) => Ipv4Cidr | null;

const STEP_BUTTONS: ReadonlyArray<{
  label: string;
  icon: 'angle-left' | 'angle-right' | 'angle-up' | 'angle-down';
  step: Stepper;
  direction: 1 | -1;
}> = [
  { label: 'Previous address', icon: 'angle-left', step: stepAddress, direction: -1 },
  { label: 'Next address', icon: 'angle-right', step: stepAddress, direction: 1 },
  // "Next CIDR mask" makes the block larger, so it is disabled at /16 (as captured)
  { label: 'Next CIDR mask', icon: 'angle-up', step: stepPrefix, direction: -1 },
  { label: 'Previous CIDR mask', icon: 'angle-down', step: stepPrefix, direction: 1 },
];

/**
 * The console's IPv4 CIDR input with the IP counter and the four stepper buttons ("Previous
 * address", "Next address", "Next CIDR mask", "Previous CIDR mask"). The buttons are disabled
 * while the value is not a block, or when the step would leave /16-/28 or the VPC's block.
 */
export function CidrBlockField({
  label,
  info,
  description,
  constraintText,
  errorText,
  value,
  onChange,
  placeholder,
  within,
  disabled = false,
  ariaLabel,
}: CidrBlockFieldProps) {
  const cidr = parseIpv4Cidr(value);
  const withinCidr = within ? (parseIpv4Cidr(within) ?? undefined) : undefined;
  const bounds: CidrBounds = { within: withinCidr, minPrefix: MIN_PREFIX, maxPrefix: MAX_PREFIX };
  const sizeIsValid = cidr !== null && cidr.prefix >= MIN_PREFIX && cidr.prefix <= MAX_PREFIX;

  return (
    <FormField
      label={label}
      info={info}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      {/* One row that never wraps: in a narrow column the input shrinks, not the steppers */}
      <div className="playground-cidr-field">
        <div className="playground-cidr-field-input">
          <Input
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            ariaLabel={ariaLabel}
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        {sizeIsValid && (
          <Box color="text-body-secondary">
            <span className="playground-cidr-field-count">{formatIpCount(cidr.prefix)}</span>
          </Box>
        )}
        {STEP_BUTTONS.map(({ label: buttonLabel, icon, step, direction }) => {
          const next = cidr && sizeIsValid ? step(cidr, direction, bounds) : null;
          return (
            <Button
              key={buttonLabel}
              // Cloudscape buttons submit an enclosing form by default; a stepper must not
              formAction="none"
              variant="icon"
              iconName={icon}
              ariaLabel={buttonLabel}
              disabled={disabled || next === null}
              onClick={() => {
                if (next) onChange(formatIpv4Cidr(next));
              }}
            />
          );
        })}
      </div>
    </FormField>
  );
}
