import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { ImageSummary } from '../images/images-types';
import {
  NOT_APPLICABLE,
  changeVolumeType,
  iopsConstraint,
  limitsOf,
  throughputConstraint,
} from '../volumes/volume-type-limits';
import type { VolumeTypeName } from '../volumes/volumes-types';
import { defaultRootVolume, hasEbsRoot, type RootVolumeDraft } from './launch-draft';
import type { LaunchSectionProps } from './launch-fields';

/** st1 and sc1 cannot be boot volumes, so the root volume offers the other types. */
const ROOT_TYPE_OPTIONS: SelectProps.Option[] = ['gp3', 'gp2', 'io1', 'io2', 'standard'].map(
  (value) => ({ value, label: value }),
);
const YES_NO_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];
const ENCRYPTED_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Encrypted' },
  { value: 'false', label: 'Not encrypted' },
];
const ADVANCED_COLUMNS = 3;

interface StorageSectionProps extends LaunchSectionProps {
  image: ImageSummary | undefined;
}

/** "Root volume, 3000 IOPS, Not encrypted": the IOPS part only where the type has IOPS. */
function rootVolumeText(rootVolume: RootVolumeDraft): string {
  const limits = limitsOf(rootVolume.volumeType);
  const parts = [
    'Root volume',
    ...(limits.iops ? [`${rootVolume.iops} IOPS`] : []),
    rootVolume.encrypted ? 'Encrypted' : 'Not encrypted',
  ];
  return parts.join(', ');
}

function VolumeFields({
  rootVolume,
  onChange,
  errors,
  encryptionLocked,
}: {
  rootVolume: RootVolumeDraft;
  onChange: (rootVolume: RootVolumeDraft) => void;
  errors: LaunchSectionProps['errors']['rootVolume'];
  encryptionLocked: boolean;
}) {
  const limits = limitsOf(rootVolume.volumeType);
  return (
    <ColumnLayout columns={ADVANCED_COLUMNS}>
      <FormField label="Size (GiB)" controlId="launch-root-size" errorText={errors?.size}>
        <Input
          controlId="launch-root-size"
          type="number"
          inputMode="numeric"
          value={rootVolume.size}
          invalid={Boolean(errors?.size)}
          onChange={({ detail }) => onChange({ ...rootVolume, size: detail.value })}
        />
      </FormField>
      <FormField label="Volume type" controlId="launch-root-type">
        <Select
          controlId="launch-root-type"
          options={ROOT_TYPE_OPTIONS}
          selectedOption={
            ROOT_TYPE_OPTIONS.find((option) => option.value === rootVolume.volumeType) ?? null
          }
          onChange={({ detail }) =>
            onChange({
              ...rootVolume,
              ...changeVolumeType(rootVolume, detail.selectedOption.value as VolumeTypeName),
              size: rootVolume.size,
            })
          }
        />
      </FormField>
      <FormField
        label="IOPS"
        controlId="launch-root-iops"
        constraintText={errors?.iops ? undefined : iopsConstraint(limits)}
        errorText={errors?.iops}
      >
        <Input
          controlId="launch-root-iops"
          type={limits.iops ? 'number' : 'text'}
          inputMode="numeric"
          disabled={!limits.iops}
          value={limits.iops ? rootVolume.iops : NOT_APPLICABLE}
          invalid={Boolean(errors?.iops)}
          onChange={({ detail }) => onChange({ ...rootVolume, iops: detail.value })}
        />
      </FormField>
      <FormField
        label="Throughput"
        controlId="launch-root-throughput"
        constraintText={errors?.throughput ? undefined : throughputConstraint(limits)}
        errorText={errors?.throughput}
      >
        <Input
          controlId="launch-root-throughput"
          type={limits.throughput ? 'number' : 'text'}
          inputMode="numeric"
          disabled={!limits.throughput}
          value={limits.throughput ? rootVolume.throughput : NOT_APPLICABLE}
          invalid={Boolean(errors?.throughput)}
          onChange={({ detail }) => onChange({ ...rootVolume, throughput: detail.value })}
        />
      </FormField>
      <FormField label="Delete on termination" controlId="launch-root-delete">
        <Select
          controlId="launch-root-delete"
          options={YES_NO_OPTIONS}
          selectedOption={
            YES_NO_OPTIONS.find(
              (option) => option.value === String(rootVolume.deleteOnTermination),
            ) ?? null
          }
          onChange={({ detail }) =>
            onChange({ ...rootVolume, deleteOnTermination: detail.selectedOption.value === 'true' })
          }
        />
      </FormField>
      <FormField
        label="Encrypted"
        controlId="launch-root-encrypted"
        constraintText={
          encryptionLocked ? 'To enable hibernation, the root volume is encrypted.' : undefined
        }
      >
        <Select
          controlId="launch-root-encrypted"
          disabled={encryptionLocked}
          options={ENCRYPTED_OPTIONS}
          selectedOption={
            ENCRYPTED_OPTIONS.find((option) => option.value === String(rootVolume.encrypted)) ??
            null
          }
          onChange={({ detail }) =>
            onChange({ ...rootVolume, encrypted: detail.selectedOption.value === 'true' })
          }
        />
      </FormField>
    </ColumnLayout>
  );
}

/**
 * "Configure storage" (launch) or "Storage (volumes)" (templates): the root volume only, because
 * the emulator creates no other volume at launch.
 */
export function StorageSection({ mode, draft, onChange, errors, image }: StorageSectionProps) {
  const [isAdvanced, setIsAdvanced] = useState(false);
  const { rootVolume } = draft;
  const encryptionLocked = draft.hibernation === true;
  const volumeTitle = image ? 'Volume 1 (AMI Root)' : 'Volume 1';
  const showAdvanced =
    isAdvanced || Boolean(errors.rootVolume?.iops || errors.rootVolume?.throughput);
  const updateVolume = (next: RootVolumeDraft) => onChange({ rootVolume: next });

  if (mode === 'template') {
    return (
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Storage (volumes)" />}>
            Storage (volumes)
          </Header>
        }
      >
        {rootVolume ? (
          <SpaceBetween size="m">
            <Header
              variant="h3"
              actions={
                <Button formAction="none" onClick={() => onChange({ rootVolume: null })}>
                  Remove
                </Button>
              }
            >
              {volumeTitle}
            </Header>
            <VolumeFields
              rootVolume={rootVolume}
              onChange={updateVolume}
              errors={errors.rootVolume}
              encryptionLocked={encryptionLocked}
            />
          </SpaceBetween>
        ) : (
          <SpaceBetween size="m">
            <Box>
              No volume details are currently included in this template. Add a new volume to include
              it in the launch template
            </Box>
            <Button
              formAction="none"
              onClick={() =>
                onChange({
                  rootVolume: { ...defaultRootVolume(image), encrypted: encryptionLocked || false },
                })
              }
            >
              Add new volume
            </Button>
          </SpaceBetween>
        )}
      </Container>
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Configure storage" />}
          actions={
            rootVolume && (
              <Link onFollow={() => setIsAdvanced(!showAdvanced)}>
                {showAdvanced ? 'Simple' : 'Advanced'}
              </Link>
            )
          }
        >
          Configure storage
        </Header>
      }
    >
      {!rootVolume || !hasEbsRoot(image) ? (
        <Box>The selected AMI has an instance store root volume, which cannot be configured.</Box>
      ) : showAdvanced ? (
        <ExpandableSection headerText={volumeTitle} defaultExpanded>
          <VolumeFields
            rootVolume={rootVolume}
            onChange={updateVolume}
            errors={errors.rootVolume}
            encryptionLocked={encryptionLocked}
          />
        </ExpandableSection>
      ) : (
        <FormField errorText={errors.rootVolume?.size} stretch>
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Box>1x</Box>
            <Input
              type="number"
              inputMode="numeric"
              ariaLabel={`Storage size for ${rootVolume.deviceName}`}
              value={rootVolume.size}
              invalid={Boolean(errors.rootVolume?.size)}
              onChange={({ detail }) => updateVolume({ ...rootVolume, size: detail.value })}
            />
            <Box>GiB</Box>
            <Select
              ariaLabel="Volume type"
              options={ROOT_TYPE_OPTIONS}
              selectedOption={
                ROOT_TYPE_OPTIONS.find((option) => option.value === rootVolume.volumeType) ?? null
              }
              onChange={({ detail }) =>
                updateVolume({
                  ...rootVolume,
                  ...changeVolumeType(rootVolume, detail.selectedOption.value as VolumeTypeName),
                  size: rootVolume.size,
                })
              }
            />
            <Box>{rootVolumeText(rootVolume)}</Box>
          </SpaceBetween>
        </FormField>
      )}
    </Container>
  );
}
