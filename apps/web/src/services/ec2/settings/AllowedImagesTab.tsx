import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatImageCriteria, parseImageCriteria } from './image-criteria';
import { settingsApi } from './settings-api';
import { useAllowedImages } from './settings-queries';
import type { AllowedImagesSettings, AllowedImagesState } from './settings-types';
import { SettingsModal } from './SettingsModal';

const EDITOR_HEIGHT_PX = 260;
const STATES: { value: AllowedImagesState; label: string; description: string }[] = [
  {
    value: 'enabled',
    label: 'Enabled',
    description: 'Only AMIs that meet the criteria can be discovered and used.',
  },
  {
    value: 'audit-mode',
    label: 'Audit mode',
    description: 'AMIs that do not meet the criteria are marked, but can still be used.',
  },
  { value: 'disabled', label: 'Disabled', description: 'The criteria are not applied.' },
];
const CRITERIA_EXAMPLE = '{ "ImageCriteria": [{ "ImageProviders": ["amazon"] }] }';

function ManageAllowedImagesModal({
  settings,
  onDismiss,
}: {
  settings: AllowedImagesSettings;
  onDismiss: () => void;
}) {
  const [loaded] = useState(settings);
  const [state, setState] = useState(settings.state);
  const [criteriaText, setCriteriaText] = useState(formatImageCriteria(settings.imageCriteria));
  const criteria = parseImageCriteria(criteriaText);

  return (
    <SettingsModal
      header="Manage Allowed AMIs"
      sectionName="Allowed AMIs"
      value={{ loaded, state, imageCriteria: criteria.imageCriteria ?? [] }}
      update={settingsApi.setAllowedImages}
      isSaveDisabled={criteria.error !== null}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Allowed AMIs settings">
          <RadioGroup
            value={state}
            items={STATES}
            onChange={({ detail }) => setState(detail.value as AllowedImagesState)}
          />
        </FormField>
        <FormField
          label="AMI criteria"
          description="Enter the criteria in JSON format. An AMI is allowed when it meets every condition of one of the criteria."
          constraintText={`For example ${CRITERIA_EXAMPLE}`}
          stretch
        >
          <JsonEditor
            ariaLabel="AMI criteria"
            value={criteriaText}
            onChange={setCriteriaText}
            height={EDITOR_HEIGHT_PX}
            errorText={criteria.error ?? undefined}
          />
        </FormField>
      </SpaceBetween>
    </SettingsModal>
  );
}

export function AllowedImagesTab() {
  const settings = useAllowedImages();
  const [isManaging, setIsManaging] = useState(false);
  if (settings.isPending) return <LoadingState text="Loading settings" />;
  if (settings.error) {
    return (
      <ResourceErrorAlert
        error={settings.error}
        resourceLabel="settings"
        onRetry={() => void settings.refetch()}
      />
    );
  }
  const { state, imageCriteria } = settings.data;

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Allowed AMIs" />}
            description="Limit the AMIs that can be discovered and used in this Region to those that meet your criteria."
            actions={
              <Button ariaLabel="Manage Allowed AMIs" onClick={() => setIsManaging(true)}>
                Manage
              </Button>
            }
          >
            Allowed AMIs
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            The emulator stores this setting but does not enforce it. Launches are not blocked.
          </Alert>
          <KeyValuePairs
            items={[
              {
                label: 'Allowed AMIs settings',
                value: STATES.find((option) => option.value === state)?.label ?? state,
              },
              {
                label: 'AMI criteria',
                value:
                  imageCriteria.length > 0 ? (
                    <Box variant="pre">{formatImageCriteria(imageCriteria)}</Box>
                  ) : (
                    '-'
                  ),
              },
            ]}
          />
        </SpaceBetween>
      </Container>
      {isManaging && (
        <ManageAllowedImagesModal settings={settings.data} onDismiss={() => setIsManaging(false)} />
      )}
    </>
  );
}
