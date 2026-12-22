import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import './cidr-block-field.css';

import { stepIpv6Subnet } from './ipv6-cidr';

interface Ipv6SubnetFieldProps {
  label: string;
  /** Accessible name of the input, when several fields have the same label. */
  ariaLabel?: string;
  value: string;
  /** The VPC's IPv6 block: the steppers stay inside it. */
  within: string;
  errorText?: string;
  onChange: (value: string) => void;
}

const STEP_BUTTONS = [
  { label: 'Previous IPv6 address', icon: 'angle-left', direction: -1 },
  { label: 'Next IPv6 address', icon: 'angle-right', direction: 1 },
] as const;

/** A subnet's IPv6 block, always a /64, with buttons that step through the VPC's block. */
export function Ipv6SubnetField({
  label,
  ariaLabel = label,
  value,
  within,
  errorText,
  onChange,
}: Ipv6SubnetFieldProps) {
  return (
    <FormField label={label} constraintText="The size is always /64." errorText={errorText}>
      <div className="playground-cidr-field">
        <div className="playground-cidr-field-input">
          <Input
            value={value}
            ariaLabel={ariaLabel}
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        {STEP_BUTTONS.map(({ label: buttonLabel, icon, direction }) => {
          const next = stepIpv6Subnet(value, direction, within);
          return (
            <Button
              key={buttonLabel}
              formAction="none"
              variant="icon"
              iconName={icon}
              ariaLabel={buttonLabel}
              disabled={next === null}
              onClick={() => {
                if (next) onChange(next);
              }}
            />
          );
        })}
      </div>
    </FormField>
  );
}
