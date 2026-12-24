import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { changedFields } from '../../../utils/changed-fields';
import { settingsApi } from './settings-api';
import {
  DEFAULT_EBS_KEY_ALIAS,
  ENABLED_LABELS,
  HTTP_TOKENS_LABELS,
  NO_PREFERENCE,
  REGION_NAME,
  SNAPSHOT_BLOCK_DESCRIPTIONS,
  SNAPSHOT_BLOCK_LABELS,
  hopLimitLabel,
  imageBlockLabel,
  preferenceLabel,
  snapshotBlockState,
} from './settings-format';
import { useDataProtectionSettings } from './settings-queries';
import type {
  DataProtectionSettings,
  InstanceMetadataDefaults,
  SnapshotBlockState,
} from './settings-types';
import { SettingsModal } from './SettingsModal';
import { useEditedValue } from '../shared/use-edited-value';

const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const NO_PREFERENCE_VALUE = '';
const IMDS_COLUMNS = 3;

type OpenModal = 'ebs' | 'images' | 'snapshots' | 'imds' | null;

function ManageButton({ title, onManage }: { title: string; onManage: () => void }) {
  return (
    <Button ariaLabel={`Manage ${title}`} onClick={onManage}>
      Manage
    </Button>
  );
}

/** A section header, with Manage in its actions unless the section puts it below its values. */
function SectionHeader({
  title,
  description,
  onManage,
}: {
  title: string;
  description: string;
  onManage?: () => void;
}) {
  return (
    <Header
      variant="h2"
      info={<InfoLink topic={title} />}
      description={description}
      actions={onManage && <ManageButton title={title} onManage={onManage} />}
    >
      {title}
    </Header>
  );
}

function ManageEbsEncryptionModal({
  enabled,
  onDismiss,
}: {
  enabled: boolean;
  onDismiss: () => void;
}) {
  const { value: checked, setValue: setChecked, isChanged } = useEditedValue(enabled);
  return (
    <SettingsModal
      header="Manage EBS encryption"
      sectionName="EBS encryption"
      saveLabel="Update EBS encryption"
      value={checked}
      update={settingsApi.setEbsEncryptionByDefault}
      isSaveDisabled={!isChanged}
      onDismiss={onDismiss}
    >
      <FormField
        label="Always encrypt new EBS volumes"
        description="Encrypt new EBS volumes and snapshot copies by default."
      >
        <Checkbox checked={checked} onChange={({ detail }) => setChecked(detail.checked)}>
          Enable
        </Checkbox>
      </FormField>
    </SettingsModal>
  );
}

function ManageImageBlockModal({
  blocked,
  onDismiss,
}: {
  blocked: boolean;
  onDismiss: () => void;
}) {
  const { value: checked, setValue: setChecked, isChanged } = useEditedValue(blocked);
  return (
    <SettingsModal
      header="Manage block public access for AMIs"
      sectionName="block public access for AMIs"
      value={checked}
      update={settingsApi.setImageBlockPublicAccess}
      isSaveDisabled={!isChanged}
      onDismiss={onDismiss}
    >
      <FormField label="Public access">
        <Checkbox checked={checked} onChange={({ detail }) => setChecked(detail.checked)}>
          Block new public sharing
        </Checkbox>
      </FormField>
    </SettingsModal>
  );
}

function ManageSnapshotBlockModal({
  state,
  onDismiss,
}: {
  state: SnapshotBlockState;
  onDismiss: () => void;
}) {
  const [loaded] = useState(state);
  const [blocked, setBlocked] = useState(state !== 'unblocked');
  const [blockState, setBlockState] = useState<SnapshotBlockState>(
    state === 'unblocked' ? 'block-all-sharing' : state,
  );
  const value = blocked ? blockState : 'unblocked';
  return (
    <SettingsModal
      header="Manage block public access for EBS snapshots"
      sectionName="block public access for EBS snapshots"
      value={value}
      update={settingsApi.setSnapshotBlockPublicAccess}
      isSaveDisabled={value === loaded}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label="Public access">
          <Checkbox checked={blocked} onChange={({ detail }) => setBlocked(detail.checked)}>
            Block public access
          </Checkbox>
        </FormField>
        {blocked && (
          <RadioGroup
            ariaLabel="Block public access"
            value={blockState}
            items={[
              {
                value: 'block-all-sharing',
                label: 'Block all public access',
                description: 'Block all public sharing of your snapshots.',
              },
              {
                value: 'block-new-sharing',
                label: 'Block new public sharing',
                description:
                  'Block new public sharing; snapshots that are already public stay public.',
              },
            ]}
            onChange={({ detail }) => setBlockState(detail.value as SnapshotBlockState)}
          />
        )}
      </SpaceBetween>
    </SettingsModal>
  );
}

function preferenceOptions<Value extends string>(
  labels: Readonly<Record<Value, string>>,
): SelectProps.Option[] {
  return [
    { value: NO_PREFERENCE_VALUE, label: NO_PREFERENCE },
    ...Object.entries<string>(labels).map(([value, label]) => ({ value, label })),
  ];
}

function PreferenceSelect<Value extends string>({
  label,
  value,
  labels,
  onChange,
}: {
  label: string;
  value: Value | null;
  labels: Readonly<Record<Value, string>>;
  onChange: (value: Value | null) => void;
}) {
  const options = preferenceOptions(labels);
  const controlId = `imds-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <FormField label={label} controlId={controlId}>
      <Select
        controlId={controlId}
        options={options}
        selectedOption={options.find((option) => option.value === (value ?? '')) ?? null}
        onChange={({ detail }) => onChange((detail.selectedOption.value || null) as Value | null)}
      />
    </FormField>
  );
}

function ManageImdsDefaultsModal({
  defaults,
  onDismiss,
}: {
  defaults: InstanceMetadataDefaults;
  onDismiss: () => void;
}) {
  const [loaded] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [hopLimit, setHopLimit] = useState(
    defaults.httpPutResponseHopLimit === null ? '' : String(defaults.httpPutResponseHopLimit),
  );
  const hopLimitValue = Number(hopLimit);
  const hopLimitError =
    hopLimit.trim() === '' ||
    (Number.isInteger(hopLimitValue) &&
      hopLimitValue >= MIN_HOP_LIMIT &&
      hopLimitValue <= MAX_HOP_LIMIT)
      ? undefined
      : `Enter a number from ${MIN_HOP_LIMIT} to ${MAX_HOP_LIMIT}, or leave it empty.`;
  const value = changedFields(loaded, {
    ...draft,
    httpPutResponseHopLimit: hopLimit.trim() === '' ? null : hopLimitValue,
  });

  return (
    <SettingsModal
      header="Manage IMDS defaults"
      sectionName="IMDS defaults"
      value={value}
      update={settingsApi.setInstanceMetadataDefaults}
      isSaveDisabled={Boolean(hopLimitError) || Object.keys(value).length === 0}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Set the IMDS defaults at the account level for new instance launches in this Region.
        </Box>
        <PreferenceSelect
          label="Instance metadata service"
          value={draft.httpEndpoint}
          labels={ENABLED_LABELS}
          onChange={(httpEndpoint) => setDraft({ ...draft, httpEndpoint })}
        />
        <PreferenceSelect
          label="Metadata version"
          value={draft.httpTokens}
          labels={HTTP_TOKENS_LABELS}
          onChange={(httpTokens) => setDraft({ ...draft, httpTokens })}
        />
        <PreferenceSelect
          label="Enforce IMDSv2"
          value={draft.httpTokensEnforced}
          labels={ENABLED_LABELS}
          onChange={(httpTokensEnforced) => setDraft({ ...draft, httpTokensEnforced })}
        />
        <PreferenceSelect
          label="Access to tags in metadata"
          value={draft.instanceMetadataTags}
          labels={ENABLED_LABELS}
          onChange={(instanceMetadataTags) => setDraft({ ...draft, instanceMetadataTags })}
        />
        <FormField
          label="Metadata response hop limit"
          constraintText={
            hopLimitError
              ? undefined
              : `${MIN_HOP_LIMIT} to ${MAX_HOP_LIMIT}. Leave empty for ${NO_PREFERENCE}.`
          }
          errorText={hopLimitError}
          controlId="imds-hop-limit"
        >
          <Input
            controlId="imds-hop-limit"
            type="number"
            inputMode="numeric"
            value={hopLimit}
            placeholder={NO_PREFERENCE}
            invalid={Boolean(hopLimitError)}
            onChange={({ detail }) => setHopLimit(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </SettingsModal>
  );
}

function DataProtectionSections({ settings }: { settings: DataProtectionSettings }) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const imds = settings.instanceMetadataDefaults;
  const snapshotState = snapshotBlockState(settings.snapshotBlockPublicAccessState);
  const closeModal = () => setOpenModal(null);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <SectionHeader
            title="EBS encryption"
            description="Manage the default encryption option of all new EBS volumes and copies of snapshots created in your account."
          />
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            items={[
              {
                label: 'Always encrypt new EBS volumes',
                value: settings.ebsEncryptionByDefault ? (
                  <StatusIndicator type="success">Enabled</StatusIndicator>
                ) : (
                  <StatusIndicator type="error">Disabled</StatusIndicator>
                ),
              },
              {
                label: 'Default encryption key',
                value: (
                  <CopyableValue label="Default encryption key" value={DEFAULT_EBS_KEY_ALIAS} />
                ),
              },
            ]}
          />
          <Alert type="info">
            {/* The console's "Choose another region" sentence is left out: the emulator has one */}
            The settings above only apply to the {REGION_NAME} region. You can only launch instance
            types that support EBS encryption once you enable account level encryption.
          </Alert>
          <ManageButton title="EBS encryption" onManage={() => setOpenModal('ebs')} />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <SectionHeader
            title="Block public access for AMIs"
            description="Block public access for AMIs at the account level to prevent the public sharing of your AMIs in this Region."
            onManage={() => setOpenModal('images')}
          />
        }
      >
        <KeyValuePairs
          items={[
            {
              label: 'Public access',
              value: (
                <SpaceBetween size="xxxs">
                  <span>{imageBlockLabel(settings.imageBlockPublicAccessState)}</span>
                  <Box variant="small">
                    There are currently no publicly shared AMIs in this Region.
                  </Box>
                </SpaceBetween>
              ),
            },
          ]}
        />
      </Container>
      <Container
        header={
          <SectionHeader
            title="Block public access for EBS snapshots"
            description="Block public access at the account level to prevent the public sharing of your snapshots in this Region."
            onManage={() => setOpenModal('snapshots')}
          />
        }
      >
        <KeyValuePairs
          items={[
            {
              label: 'Public access',
              value: (
                <SpaceBetween size="xxxs">
                  <span>{SNAPSHOT_BLOCK_LABELS[snapshotState]}</span>
                  <Box variant="small">{SNAPSHOT_BLOCK_DESCRIPTIONS[snapshotState]}</Box>
                </SpaceBetween>
              ),
            },
          ]}
        />
      </Container>
      <Container
        header={
          <SectionHeader
            title="IMDS defaults"
            description="Set the IMDS defaults at the account level for new instance launches in this Region."
            onManage={() => setOpenModal('imds')}
          />
        }
      >
        <SpaceBetween size="m">
          <KeyValuePairs
            columns={IMDS_COLUMNS}
            items={[
              {
                label: 'Instance metadata service',
                value: preferenceLabel(imds.httpEndpoint, ENABLED_LABELS),
              },
              {
                label: 'Enforce IMDSv2',
                value: preferenceLabel(imds.httpTokensEnforced, ENABLED_LABELS),
              },
              {
                label: 'Metadata version',
                value: preferenceLabel(imds.httpTokens, HTTP_TOKENS_LABELS),
              },
              {
                label: 'Access to tags in metadata',
                value: preferenceLabel(imds.instanceMetadataTags, ENABLED_LABELS),
              },
              {
                label: 'Metadata response hop limit',
                value: hopLimitLabel(imds.httpPutResponseHopLimit),
              },
            ]}
          />
          <Box variant="small">
            The IMDS default settings only apply to the {REGION_NAME} Region.
          </Box>
        </SpaceBetween>
      </Container>
      {openModal === 'ebs' && (
        <ManageEbsEncryptionModal
          enabled={settings.ebsEncryptionByDefault}
          onDismiss={closeModal}
        />
      )}
      {openModal === 'images' && (
        <ManageImageBlockModal
          blocked={settings.imageBlockPublicAccessState === 'block-new-sharing'}
          onDismiss={closeModal}
        />
      )}
      {openModal === 'snapshots' && (
        <ManageSnapshotBlockModal state={snapshotState} onDismiss={closeModal} />
      )}
      {openModal === 'imds' && <ManageImdsDefaultsModal defaults={imds} onDismiss={closeModal} />}
    </SpaceBetween>
  );
}

/** The captured "Data protection and security" tab, without Lifecycle Manager and host management. */
export function DataProtectionTab() {
  const settings = useDataProtectionSettings();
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
  return <DataProtectionSections settings={settings.data} />;
}
