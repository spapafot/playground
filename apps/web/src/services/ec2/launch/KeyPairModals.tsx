import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { lookupStatusProps } from '../components/network-select-status';
import {
  DEFAULT_KEY_PAIR_DRAFT,
  validateKeyPairName,
  type KeyPairDraft,
} from '../key-pairs/CreateKeyPairFields';
import { useCreateKeyPair, useKeyPairs } from '../key-pairs/key-pairs-queries';
import { useNotifications } from '../../../shell/notifications';
import { LaunchKeyPairFields } from './LaunchKeyPairFields';

type KeyPairChoice = 'EXISTING' | 'CREATE' | 'PROCEED_WITHOUT';
const KEY_CHOICE_COLUMNS = 3;

export function useKeyPairOptions() {
  const keyPairs = useKeyPairs();
  const options: SelectProps.Option[] = (keyPairs.data ?? []).map((keyPair) => ({
    value: keyPair.keyName,
    label: keyPair.keyName,
    tags: keyPair.keyType ? [keyPair.keyType] : undefined,
  }));
  return { keyPairs, options };
}

/**
 * Creates the key pair (the private key downloads) and reports its name. Shared by both key
 * pair modals.
 */
function useCreateLaunchKeyPair(onCreated: (keyName: string) => void) {
  const { notify } = useNotifications();
  const createKeyPair = useCreateKeyPair();
  const [draft, setDraft] = useState<KeyPairDraft>(DEFAULT_KEY_PAIR_DRAFT);
  const [showErrors, setShowErrors] = useState(false);

  function create(): void {
    setShowErrors(true);
    if (validateKeyPairName(draft.keyName)) return;
    createKeyPair.mutate(
      { ...draft, tags: [] },
      {
        onSuccess: (keyPair) => {
          notify({
            type: 'success',
            content: `Successfully created key pair ${keyPair.keyName}. The private key file was downloaded.`,
          });
          onCreated(keyPair.keyName);
        },
      },
    );
  }

  return { draft, setDraft, showErrors, create, createKeyPair };
}

/** "Create new key pair" next to the key pair select; the new key is selected. */
export function CreateKeyPairModal({
  onCreated,
  onDismiss,
}: {
  onCreated: (keyName: string) => void;
  onDismiss: () => void;
}) {
  const { draft, setDraft, showErrors, create, createKeyPair } = useCreateLaunchKeyPair(onCreated);
  return (
    <Modal
      visible
      header="Create key pair"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={createKeyPair.isPending} onClick={create}>
              Create key pair
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <LaunchKeyPairFields
        value={draft}
        onChange={setDraft}
        showErrors={showErrors}
        serverError={createKeyPair.error?.message}
      />
    </Modal>
  );
}

/**
 * The captured modal for a launch without a key pair: pick one, create one, or go on without.
 * onLaunch receives the key to launch with, null for none.
 */
export function MissingKeyPairModal({
  isLaunching,
  onLaunch,
  onDismiss,
}: {
  isLaunching: boolean;
  onLaunch: (keyName: string | null) => void;
  onDismiss: () => void;
}) {
  const [choice, setChoice] = useState<KeyPairChoice>('CREATE');
  const [existingKey, setExistingKey] = useState<string | null>(null);
  const [showExistingError, setShowExistingError] = useState(false);
  const { keyPairs, options } = useKeyPairOptions();
  const { draft, setDraft, showErrors, create, createKeyPair } = useCreateLaunchKeyPair(onLaunch);

  function launch(): void {
    if (choice === 'CREATE') {
      create();
      return;
    }
    if (choice === 'EXISTING') {
      setShowExistingError(true);
      if (existingKey) onLaunch(existingKey);
      return;
    }
    onLaunch(null);
  }

  return (
    <Modal
      visible
      header="Select an existing key pair or create a key pair"
      closeAriaLabel="Close select an existing key pair or create a key pair modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={isLaunching || createKeyPair.isPending}
              onClick={launch}
            >
              Launch instance
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          We noticed that you didn&apos;t select a key pair. If you want to be able to connect to
          your instance it is recommended that you create one or select an existing one.
        </Alert>
        <Tiles
          ariaLabel="key pair configuration tiles"
          columns={KEY_CHOICE_COLUMNS}
          value={choice}
          items={[
            { value: 'EXISTING', label: 'Existing key pair' },
            { value: 'CREATE', label: 'Create new key pair' },
            { value: 'PROCEED_WITHOUT', label: 'Proceed without key pair' },
          ]}
          onChange={({ detail }) => setChoice(detail.value as KeyPairChoice)}
        />
        {choice === 'EXISTING' && (
          <FormField
            label="Key pair name"
            controlId="launch-existing-key"
            errorText={showExistingError && !existingKey ? 'Select a key pair.' : undefined}
          >
            <Select
              controlId="launch-existing-key"
              placeholder="Select"
              options={options}
              selectedOption={options.find((option) => option.value === existingKey) ?? null}
              onChange={({ detail }) => setExistingKey(detail.selectedOption.value ?? null)}
              {...lookupStatusProps(keyPairs, 'Loading key pairs')}
            />
          </FormField>
        )}
        {choice === 'CREATE' && (
          <LaunchKeyPairFields
            value={draft}
            onChange={setDraft}
            showErrors={showErrors}
            serverError={createKeyPair.error?.message}
          />
        )}
      </SpaceBetween>
    </Modal>
  );
}
