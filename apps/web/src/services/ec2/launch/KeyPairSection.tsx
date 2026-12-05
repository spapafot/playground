import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../components/network-select-status';
import {
  chosenValue,
  placeholderOf,
  selectedOptionOf,
  withDontInclude,
  type LaunchSectionProps,
} from './launch-fields';
import { CreateKeyPairModal, useKeyPairOptions } from './KeyPairModals';

/** "Key pair (login)": a select of the key pairs plus "Create new key pair". */
export function KeyPairSection({ mode, draft, onChange, errors }: LaunchSectionProps) {
  const [isCreating, setIsCreating] = useState(false);
  const { keyPairs, options: keyOptions } = useKeyPairOptions();
  // A key created a moment ago shows before the list has reloaded
  const missingChosen =
    draft.keyName && !keyOptions.some((option) => option.value === draft.keyName)
      ? [{ value: draft.keyName, label: draft.keyName }]
      : [];
  const options = withDontInclude(mode, [...keyOptions, ...missingChosen]);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Key pair (login)" />}
          description="You can use a key pair to securely connect to your instance. Ensure that you have access to the selected key pair before you launch the instance."
        >
          Key pair (login)
        </Header>
      }
    >
      <FormField
        label={
          mode === 'launch' ? (
            <>
              Key pair name - <i>required</i>
            </>
          ) : (
            'Key pair name'
          )
        }
        controlId="launch-key-name"
        stretch
        errorText={errors.keyName}
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Button
              iconName="refresh"
              ariaLabel="Refresh Key pair name"
              formAction="none"
              onClick={() => void keyPairs.refetch()}
            />
            <Link onFollow={() => setIsCreating(true)}>Create new key pair</Link>
          </SpaceBetween>
        }
      >
        <Select
          controlId="launch-key-name"
          placeholder={placeholderOf(mode)}
          filteringType="auto"
          empty="No key pairs found"
          options={options}
          invalid={Boolean(errors.keyName)}
          selectedOption={selectedOptionOf(options, draft.keyName)}
          onChange={({ detail }) => onChange({ keyName: chosenValue(detail.selectedOption) })}
          {...lookupStatusProps(keyPairs, 'Loading key pairs')}
        />
      </FormField>
      {isCreating && (
        <CreateKeyPairModal
          onDismiss={() => setIsCreating(false)}
          onCreated={(keyName) => {
            onChange({ keyName });
            setIsCreating(false);
          }}
        />
      )}
    </Container>
  );
}
