import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import {
  CHILD_NAME_RULES,
  newWebAddressName,
  toWebAddress,
  WEB_ADDRESS_DOMAIN,
  WEB_ADDRESS_NAME_RULES,
} from './web-address-rules';
import { useCheckWebAddress } from './web-addresses-queries';

/** The secondary control of a form field wraps below the input at the width of a dialog. */
const NAME_AND_DOMAIN = [{ colspan: 5 }, { colspan: 7 }];

interface WebAddressNameFieldProps {
  /** The name as typed; for a child without its parent. */
  value: string;
  onChange: (value: string) => void;
  /** The web address that the new one is a child of. */
  parentName?: string;
  /** Shows what is wrong with the name; "Check availability" does too. */
  showError: boolean;
}

/** "Web address name" with "Check availability", which reserves nothing. */
export function WebAddressNameField({
  value,
  onChange,
  parentName,
  showError,
}: WebAddressNameFieldProps) {
  const [wasChecked, setChecked] = useState(false);
  const check = useCheckWebAddress();
  const { name, error } = newWebAddressName(value, parentName);
  const suffix = parentName ? toWebAddress(parentName) : WEB_ADDRESS_DOMAIN;

  function checkAvailability(): void {
    setChecked(true);
    if (!error) check.mutate(name);
  }

  function renderAvailability() {
    if (check.error) {
      return <StatusIndicator type="error">{check.error.message}</StatusIndicator>;
    }
    if (!check.data) return null;
    const webAddress = toWebAddress(check.data.name);
    return check.data.isAvailable ? (
      <StatusIndicator type="success">{webAddress} is available.</StatusIndicator>
    ) : (
      <StatusIndicator type="error">
        {webAddress} isn&apos;t available. Choose another name.
      </StatusIndicator>
    );
  }

  return (
    <SpaceBetween size="m">
      <FormField
        label="Web address name"
        description="Choose a unique name. You can check the availability of your web address name before you create it."
        constraintText={parentName ? CHILD_NAME_RULES : WEB_ADDRESS_NAME_RULES}
        errorText={showError || wasChecked ? error : null}
      >
        <Grid gridDefinition={NAME_AND_DOMAIN}>
          <Input
            value={value}
            ariaLabel="Web address name"
            autoComplete={false}
            onChange={({ detail }) => {
              onChange(detail.value);
              check.reset();
            }}
          />
          <Box padding={{ top: 'xxs' }}>
            <SpaceBetween direction="horizontal" size="s">
              <Box>.{suffix}</Box>
              <Button variant="inline-link" loading={check.isPending} onClick={checkAvailability}>
                Check availability
              </Button>
            </SpaceBetween>
          </Box>
        </Grid>
      </FormField>
      <div role="status">{renderAvailability()}</div>
    </SpaceBetween>
  );
}
