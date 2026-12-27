import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useFormFlash } from '../../../shell/use-form-flash';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { toTagInputs } from '../components/lightsail-tags';
import { LightsailTagsField, OLDER_FORM_TAGS_DESCRIPTION } from '../components/LightsailTagsField';
import { LocationSection } from '../components/LocationSection';
import { lightsailPaths, SNAPSHOT_SEARCH_PARAM } from '../lightsail-paths';
import { useDisks } from '../lightsail-queries';
import {
  DISK_SIZE_TILES_GB,
  diskSizeError,
  formatDiskPrice,
  formatDiskSize,
  MIN_DISK_SIZE_GB,
  nextDiskName,
  resourceNameError,
} from './storage-format';
import { useCreateDisk, useDiskSnapshot } from './storage-queries';
import type { DiskSnapshotSummary } from './storage-types';
import { useSubmitOnce } from '../components/use-submit-once';

const TITLE = 'Create an additional storage disk';
const SIZE_TITLE = 'Choose your disk size';
const CUSTOM_SIZE = 'custom';
const DEFAULT_ZONE = 'us-east-1a';
// Snapshots belong to the Region, so their zone is this placeholder
const ALL_ZONES = 'all';

function SnapshotSection({ snapshot }: { snapshot: DiskSnapshotSummary }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The new disk starts with the data of this snapshot. It must be at least as large as the snapshot."
        >
          Disk snapshot
        </Header>
      }
    >
      <SpaceBetween size="m">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Snapshot name', value: snapshot.name },
            { label: 'Source disk', value: snapshot.fromDiskName ?? EMPTY_VALUE },
            {
              label: 'Size',
              value: snapshot.sizeInGb === null ? EMPTY_VALUE : formatDiskSize(snapshot.sizeInGb),
            },
          ]}
        />
        {snapshot.state !== 'completed' && (
          <Alert type="info">
            The snapshot is still being created. You can create the disk once it is completed.
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** The first size tile that fits the snapshot, or the custom size when none does. */
function initialSize(minimumGb: number): { tile: string; custom: string } {
  const tile = DISK_SIZE_TILES_GB.find((size) => size >= minimumGb);
  return tile === undefined
    ? { tile: CUSTOM_SIZE, custom: String(minimumGb) }
    : { tile: String(tile), custom: '' };
}

interface CreateDiskFormProps {
  snapshot: DiskSnapshotSummary | null;
  existingNames: readonly string[];
}

function CreateDiskForm({ snapshot, existingNames }: CreateDiskFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-disk-form');
  const createDisk = useCreateDisk();
  const submitOnce = useSubmitOnce(createDisk);
  const minimumGb = Math.max(snapshot?.sizeInGb ?? MIN_DISK_SIZE_GB, MIN_DISK_SIZE_GB);
  const snapshotZone = snapshot?.location.availabilityZone;
  const [zone, setZone] = useState(
    snapshotZone && snapshotZone !== ALL_ZONES ? snapshotZone : DEFAULT_ZONE,
  );
  const [sizeTile, setSizeTile] = useState(() => initialSize(minimumGb).tile);
  const [customSize, setCustomSize] = useState(() => initialSize(minimumGb).custom);
  const [diskName, setDiskName] = useState<string | null>(null);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setSubmitted] = useState(false);

  const name = diskName ?? nextDiskName(existingNames);
  const isCustom = sizeTile === CUSTOM_SIZE;
  const sizeError = isCustom ? diskSizeError(customSize, minimumGb) : null;
  const sizeInGb = isCustom ? Number(customSize) : Number(sizeTile);
  const isTaken = existingNames.some((existing) => existing.toLowerCase() === name.toLowerCase());
  const nameError =
    resourceNameError(name.trim(), 'disk') ??
    (isTaken ? `A disk named ${name.trim()} already exists.` : null);
  const tagErrors = validateTags(tags);
  const isSnapshotPending = snapshot !== null && snapshot.state !== 'completed';

  function submit(): void {
    setSubmitted(true);
    if (sizeError || nameError || tagErrors.some(Boolean) || isSnapshotPending) return;
    const trimmed = name.trim();
    submitOnce(
      {
        diskName: trimmed,
        availabilityZone: zone,
        sizeInGb,
        diskSnapshotName: snapshot?.name,
        tags: toTagInputs(tags),
      },
      {
        onSuccess: () => {
          flash.reportSuccess(`Created the disk ${trimmed}.`);
          navigate(lightsailPaths.storage);
        },
        onError: (error) => flash.reportFailure(error, `Failed to create disk ${trimmed}`),
      },
    );
  }

  return (
    <Form
      actions={
        <DoubleClickGuard>
          <Button
            variant="primary"
            disabled={isSnapshotPending}
            loading={createDisk.isPending}
            onClick={submit}
          >
            Create disk
          </Button>
        </DoubleClickGuard>
      }
    >
      <SpaceBetween size="l">
        <LocationSection
          title="New disk location"
          resourceLabel="disk"
          zone={zone}
          onZoneChange={setZone}
        />
        {snapshot && <SnapshotSection snapshot={snapshot} />}
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic={SIZE_TITLE} />}
              description="Block storage costs 0.10 USD per allocated GB per month."
            >
              {SIZE_TITLE}
            </Header>
          }
        >
          <SpaceBetween size="m">
            <Tiles
              ariaLabel="Disk size"
              value={sizeTile}
              onChange={({ detail }) => setSizeTile(detail.value)}
              columns={3}
              items={[
                ...DISK_SIZE_TILES_GB.map((size) => ({
                  value: String(size),
                  label: formatDiskSize(size),
                  description:
                    size < minimumGb ? 'Smaller than the snapshot' : formatDiskPrice(size),
                  disabled: size < minimumGb,
                })),
                { value: CUSTOM_SIZE, label: 'Custom', description: 'Variable Pricing' },
              ]}
            />
            {isCustom && (
              <FormField
                label="Custom size (GB)"
                constraintText={`A whole number from ${minimumGb.toLocaleString('en-US')} to 16,384 GB.`}
                errorText={isSubmitted ? sizeError : null}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={customSize}
                  onChange={({ detail }) => setCustomSize(detail.value)}
                />
              </FormField>
            )}
          </SpaceBetween>
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              description="Your Lightsail storage disks must all have unique names."
            >
              Identify your disk
            </Header>
          }
        >
          <FormField
            label="Disk name"
            constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
            errorText={isSubmitted ? nameError : null}
          >
            <Input value={name} onChange={({ detail }) => setDiskName(detail.value)} />
          </FormField>
        </Container>
        <LightsailTagsField
          title="Tagging options"
          description={OLDER_FORM_TAGS_DESCRIPTION}
          tags={tags}
          onChange={setTags}
          keyErrors={
            isSubmitted ? Object.fromEntries(tagErrors.map((error, index) => [index, error])) : {}
          }
        />
        <Box variant="p">
          {sizeError
            ? 'Enter a size to see the estimated cost of this disk.'
            : `Your estimated cost for this ${formatDiskSize(sizeInGb)} disk will be ${formatDiskPrice(sizeInGb)} per month.`}
        </Box>
      </SpaceBetween>
    </Form>
  );
}

/**
 * "Create an additional storage disk" (captured; the console's older library becomes
 * Cloudscape). With ?snapshot=<name> it creates the disk from that disk snapshot instead.
 */
export function CreateDiskPage() {
  const [searchParams] = useSearchParams();
  const snapshotName = searchParams.get(SNAPSHOT_SEARCH_PARAM);
  const disks = useDisks();
  const snapshot = useDiskSnapshot(snapshotName);

  function renderContent() {
    if (snapshotName !== null && isNotFound(snapshot.error)) {
      return (
        <NotFoundState
          title="Snapshot not found"
          message={`The disk snapshot ${snapshotName} does not exist in this Region.`}
          backHref={lightsailPaths.storage}
          backText="Go to Storage"
        />
      );
    }
    const failed = [disks, ...(snapshotName === null ? [] : [snapshot])].find(
      (query) => query.error,
    );
    if (failed?.error) {
      return (
        <ResourceErrorAlert
          error={failed.error}
          resourceLabel={failed === disks ? 'disks' : 'the disk snapshot'}
          onRetry={() => void failed.refetch()}
        />
      );
    }
    if (!disks.data || (snapshotName !== null && !snapshot.data)) {
      return <LoadingState text="Loading disk options" />;
    }
    return (
      <CreateDiskForm
        snapshot={snapshotName === null ? null : (snapshot.data ?? null)}
        existingNames={disks.data.map((disk) => disk.name)}
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{TITLE}</Header>}>{renderContent()}</ContentLayout>
  );
}
