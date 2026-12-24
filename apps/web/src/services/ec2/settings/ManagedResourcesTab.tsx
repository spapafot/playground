import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatStateLabel } from '../ec2-format';
import { settingsApi } from './settings-api';
import { useManagedResourceVisibility } from './settings-queries';
import type { ResourceVisibility } from './settings-types';
import { SettingsModal } from './SettingsModal';
import { useEditedValue } from '../shared/use-edited-value';

const VISIBILITIES: { value: ResourceVisibility; label: string; description: string }[] = [
  { value: 'hidden', label: 'Hidden', description: 'Hides all managed resources.' },
  { value: 'visible', label: 'Visible', description: 'Shows all managed resources.' },
];

function ModifyVisibilityModal({
  visibility,
  onDismiss,
}: {
  visibility: ResourceVisibility;
  onDismiss: () => void;
}) {
  const { value, setValue, isChanged } = useEditedValue(visibility);
  return (
    <SettingsModal
      header="Modify managed resource visibility"
      sectionName="managed resource visibility"
      saveLabel="Modify visibility"
      value={value}
      update={settingsApi.setManagedResourceVisibility}
      isSaveDisabled={!isChanged}
      onDismiss={onDismiss}
    >
      <FormField label="Default visibility">
        <RadioGroup
          value={value}
          items={VISIBILITIES}
          onChange={({ detail }) => setValue(detail.value as ResourceVisibility)}
        />
      </FormField>
    </SettingsModal>
  );
}

export function ManagedResourcesTab() {
  const visibility = useManagedResourceVisibility();
  const [isModifying, setIsModifying] = useState(false);
  if (visibility.isPending) return <LoadingState text="Loading settings" />;
  if (visibility.error) {
    return (
      <ResourceErrorAlert
        error={visibility.error}
        resourceLabel="settings"
        onRetry={() => void visibility.refetch()}
      />
    );
  }
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Managed resource visibility" />}
            description="Choose whether lists show the resources that other AWS services manage in your account."
            actions={
              <Button
                ariaLabel="Modify managed resource visibility"
                onClick={() => setIsModifying(true)}
              >
                Modify
              </Button>
            }
          >
            Managed resource visibility
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">The emulator has no managed resources, so no list changes.</Alert>
          <KeyValuePairs
            items={[{ label: 'Default visibility', value: formatStateLabel(visibility.data) }]}
          />
        </SpaceBetween>
      </Container>
      {isModifying && (
        <ModifyVisibilityModal
          visibility={visibility.data}
          onDismiss={() => setIsModifying(false)}
        />
      )}
    </>
  );
}
