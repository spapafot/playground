import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { RouterLink } from '../../../../components/RouterLink';
import { lightsailPaths } from '../../lightsail-paths';
import { useKeyPairs } from '../instances-queries';
import { CreateKeyPairModal, UploadKeyPairModal } from '../key-pairs/KeyPairModals';

const DEFAULT_KEY_VALUE = '';
const DEFAULT_KEY_OPTION: SelectProps.Option = {
  value: DEFAULT_KEY_VALUE,
  label: 'Default SSH key',
  description: 'LightsailDefaultKeyPair',
};

interface AdvancedSettingsProps {
  /** null until "Add launch script" reveals the field. */
  launchScript: string | null;
  onLaunchScriptChange: (launchScript: string | null) => void;
  launchScriptError: string | null;
  /** The chosen key pair; an empty string is the default key. */
  keyPairName: string;
  onKeyPairChange: (keyPairName: string) => void;
}

/** "Advanced settings - optional": the launch script and the SSH key. */
export function AdvancedSettings({
  launchScript,
  onLaunchScriptChange,
  launchScriptError,
  keyPairName,
  onKeyPairChange,
}: AdvancedSettingsProps) {
  const keyPairs = useKeyPairs();
  const [openModal, setOpenModal] = useState<'create' | 'upload' | null>(null);
  const keyOptions: SelectProps.Option[] = [
    DEFAULT_KEY_OPTION,
    ...(keyPairs.data ?? [])
      .filter((keyPair) => !keyPair.isDefault)
      .map((keyPair) => ({
        value: keyPair.name,
        label: keyPair.name,
        description: keyPair.fingerprint ?? undefined,
      })),
  ];

  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Advanced settings - optional"
      headerDescription="Configure launch scripts and SSH keys."
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Header
            variant="h3"
            description="You can add a shell script that will run in your instance the first time it launches."
            info={<InfoLink topic="Launch script" />}
          >
            Launch script
          </Header>
          {launchScript === null ? (
            <Box>
              <Button formAction="none" onClick={() => onLaunchScriptChange('')}>
                Add launch script
              </Button>
            </Box>
          ) : (
            <FormField
              stretch
              errorText={launchScriptError}
              secondaryControl={
                <Button formAction="none" onClick={() => onLaunchScriptChange(null)}>
                  Remove
                </Button>
              }
            >
              <Textarea
                value={launchScript}
                onChange={({ detail }) => onLaunchScriptChange(detail.value)}
                ariaLabel="Launch script"
                placeholder={'#!/bin/bash\necho "Hello"'}
                rows={6}
              />
            </FormField>
          )}
        </SpaceBetween>
        <SpaceBetween size="s">
          <Header
            variant="h3"
            description="Select an existing key pair to SSH into your instance. You can also create or upload a new SSH key pair to use instead."
            info={<InfoLink topic="SSH key" />}
            actions={<RouterLink href={lightsailPaths.sshKeys}>Manage SSH keys</RouterLink>}
          >
            SSH key
          </Header>
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Select
              selectedOption={
                keyOptions.find((option) => option.value === keyPairName) ?? DEFAULT_KEY_OPTION
              }
              onChange={({ detail }) =>
                onKeyPairChange(detail.selectedOption.value ?? DEFAULT_KEY_VALUE)
              }
              options={keyOptions}
              ariaLabel="SSH key"
              statusType={keyPairs.isPending ? 'loading' : keyPairs.isError ? 'error' : 'finished'}
              loadingText="Loading SSH keys"
              errorText="The SSH keys could not be loaded."
              recoveryText="Retry"
              onLoadItems={() => void keyPairs.refetch()}
            />
            <Button formAction="none" onClick={() => setOpenModal('create')}>
              Create custom key
            </Button>
            <Button formAction="none" onClick={() => setOpenModal('upload')}>
              Upload key
            </Button>
          </SpaceBetween>
        </SpaceBetween>
      </SpaceBetween>
      {openModal === 'create' && (
        <CreateKeyPairModal
          onDismiss={() => setOpenModal(null)}
          onCreated={(keyPair) => onKeyPairChange(keyPair.name)}
        />
      )}
      {openModal === 'upload' && (
        <UploadKeyPairModal
          onDismiss={() => setOpenModal(null)}
          onCreated={(keyPair) => onKeyPairChange(keyPair.name)}
        />
      )}
    </ExpandableSection>
  );
}
