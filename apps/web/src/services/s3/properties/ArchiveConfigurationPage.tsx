import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../components/EditConfigurationPage';
import { SettingForm } from '../components/SettingForm';
import { ObjectFilterFields } from '../filters/ObjectFilterFields';
import { CONFIGURATION_NAME_CONSTRAINT } from '../s3-configuration-names';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { ArchiveConfiguration } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import {
  ARCHIVE_TIERS,
  type ArchiveTierDraft,
  type ArchiveTierOption,
  daysConstraint,
  getArchiveErrors,
  toArchiveConfiguration,
  toArchiveDraft,
} from './archive-configuration-draft';
import { propertiesApi } from './properties-api';

const ENABLE_VALUE = 'enable';
const DISABLE_VALUE = 'disable';

interface ArchiveConfigurationFormProps {
  configuration: ArchiveConfiguration | undefined;
  existingNames: string[];
  reload: () => Promise<ArchiveConfiguration | null | undefined>;
}

function ArchiveConfigurationForm({
  configuration,
  existingNames,
  reload,
}: ArchiveConfigurationFormProps) {
  const { bucketName } = useBucketLocation();
  const [draft, setDraft] = useState(() => toArchiveDraft(configuration));
  const [showErrors, setShowErrors] = useState(false);
  const isNew = configuration === undefined;
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    ArchiveConfiguration,
    ArchiveConfiguration | null
  >({
    bucketName,
    openedWith: configuration ?? null,
    openedInput: configuration,
    reload,
    save: (input, stored) => propertiesApi.putArchiveConfiguration(bucketName, input, stored),
    successText: `Successfully ${isNew ? 'created' : 'edited'} archive configuration "${draft.name.trim()}".`,
    returnPath,
  });
  // The name of an existing configuration is fixed, so only a new one can collide
  const errors = getArchiveErrors(draft, isNew ? existingNames : []);

  function submit(): void {
    setShowErrors(true);
    if (errors.isValid) save(toArchiveConfiguration(draft));
  }

  function changeTier(id: ArchiveTierOption['id'], changes: Partial<ArchiveTierDraft>): void {
    setDraft({
      ...draft,
      tiers: { ...draft.tiers, [id]: { ...draft.tiers[id], ...changes } },
    });
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={isNew ? 'Create' : undefined}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The archive configuration" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <Container header={<Header variant="h2">Archive configuration settings</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Configuration name"
            constraintText={CONFIGURATION_NAME_CONSTRAINT}
            errorText={showErrors ? errors.name : undefined}
          >
            <Input
              value={draft.name}
              disabled={!isNew}
              onChange={({ detail }) => setDraft({ ...draft, name: detail.value })}
            />
          </FormField>
          <ObjectFilterFields
            label="Choose a configuration scope"
            itemLabel="configuration"
            value={draft.filter}
            onChange={(filter) => setDraft({ ...draft, filter })}
            showErrors={showErrors}
          />
          <FormField label="Status">
            <RadioGroup
              value={draft.enabled ? ENABLE_VALUE : DISABLE_VALUE}
              items={[
                { value: DISABLE_VALUE, label: 'Disable' },
                { value: ENABLE_VALUE, label: 'Enable' },
              ]}
              onChange={({ detail }) =>
                setDraft({ ...draft, enabled: detail.value === ENABLE_VALUE })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description={
              'Intelligent-Tiering can tier down objects to the Archive Access tier, the Deep ' +
              "Archive Access tier, or both. The number of days counts from an object's last access."
            }
          >
            Archive rule actions
          </Header>
        }
      >
        <FormField errorText={showErrors ? errors.noTier : undefined} stretch>
          <SpaceBetween size="m">
            {ARCHIVE_TIERS.map((tier) => {
              const { isEnabled, days } = draft.tiers[tier.id];
              const daysLabel = `Days until transition to ${tier.name}`;
              return (
                <div key={tier.id}>
                  <Checkbox
                    checked={isEnabled}
                    description={
                      'When enabled, Intelligent-Tiering moves objects that have not been ' +
                      `accessed for a minimum of ${tier.minDays} days to the ${tier.name}.`
                    }
                    onChange={({ detail }) => changeTier(tier.id, { isEnabled: detail.checked })}
                  >
                    {tier.name}
                  </Checkbox>
                  {isEnabled && (
                    <Box margin={{ left: 'xl', top: 's' }}>
                      <FormField
                        label={daysLabel}
                        constraintText={daysConstraint(tier)}
                        errorText={showErrors ? errors.tiers[tier.id] : undefined}
                      >
                        <Input
                          type="number"
                          inputMode="numeric"
                          value={days}
                          onChange={({ detail }) => changeTier(tier.id, { days: detail.value })}
                        />
                      </FormField>
                    </Box>
                  )}
                </div>
              );
            })}
          </SpaceBetween>
        </FormField>
      </Container>
    </SettingForm>
  );
}

export function ArchiveConfigurationPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="archive configuration"
      infoTopic="Intelligent-Tiering Archive configurations"
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) => properties.archiveConfigurations}
      getName={(item) => item.name}
      tabId="properties"
    >
      {(item, existing, reload) => (
        <ArchiveConfigurationForm
          configuration={item}
          existingNames={existing.map(({ name }) => name)}
          reload={reload}
        />
      )}
    </EditConfigurationPage>
  );
}
