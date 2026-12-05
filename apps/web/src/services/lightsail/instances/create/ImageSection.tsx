import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { formatDateTime } from '../../../../utils/format';
import { formatStorage } from '../../lightsail-format';
import type { BlueprintSummary } from '../../lightsail-types';
import { orDash } from '../instances-format';
import type { InstanceSnapshotSummary } from '../instances-types';
import {
  blueprintsOf,
  formatBlueprintCount,
  PLATFORMS,
  type PlatformId,
} from './create-instance-model';

const IMAGE_TITLE = 'Pick your instance image';
const IMAGE_DESCRIPTION =
  'The instance image you pick determines the operating system and whether there are any included applications in your instance.';

interface ImageSectionProps {
  blueprints: readonly BlueprintSummary[];
  platform: PlatformId;
  onPlatformChange: (platform: PlatformId) => void;
  blueprint: BlueprintSummary | null;
  onBlueprintChange: (blueprintId: string) => void;
}

/** "Pick your instance image": the platform tiles with emulator counts, then the blueprints. */
export function ImageSection({
  blueprints,
  platform,
  onPlatformChange,
  blueprint,
  onBlueprintChange,
}: ImageSectionProps) {
  const platformBlueprints = blueprintsOf(blueprints, platform);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={IMAGE_DESCRIPTION}
          info={<InfoLink topic={IMAGE_TITLE} />}
        >
          {IMAGE_TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Box variant="h3">Select a platform</Box>
          <Tiles
            ariaLabel="Select a platform"
            value={platform}
            onChange={({ detail }) => onPlatformChange(detail.value as PlatformId)}
            columns={3}
            items={PLATFORMS.map((tile) => ({
              value: tile.id,
              label: tile.label,
              description: (
                <SpaceBetween size="xxs">
                  <Box variant="small">
                    {formatBlueprintCount(blueprintsOf(blueprints, tile.id).length)}
                  </Box>
                  <span>{tile.description}</span>
                </SpaceBetween>
              ),
            }))}
          />
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box variant="h3">Select a blueprint</Box>
          <Tiles
            ariaLabel="Select a blueprint"
            value={blueprint?.blueprintId ?? null}
            onChange={({ detail }) => onBlueprintChange(detail.value)}
            columns={4}
            items={platformBlueprints.map((candidate) => ({
              value: candidate.blueprintId,
              label: candidate.name,
              description: orDash(candidate.version),
            }))}
          />
          {blueprint && (
            <ExpandableSection headerText={`${blueprint.name} details`}>
              {orDash(blueprint.description)}
            </ExpandableSection>
          )}
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

interface SnapshotImageSectionProps {
  snapshot: InstanceSnapshotSummary;
  blueprintName: string | null;
}

/** Replaces the image section when the form creates an instance from a snapshot. */
export function SnapshotImageSection({ snapshot, blueprintName }: SnapshotImageSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The new instance starts from this snapshot's system disk and the disks it recorded."
        >
          Instance snapshot
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Snapshot name', value: snapshot.name },
          { label: 'Created from', value: orDash(snapshot.fromInstanceName) },
          { label: 'Blueprint', value: blueprintName ?? orDash(snapshot.fromBlueprintId) },
          {
            label: 'Size',
            value: snapshot.sizeInGb === null ? orDash(null) : formatStorage(snapshot.sizeInGb),
          },
          { label: 'Created', value: formatDateTime(snapshot.createdAt) },
        ]}
      />
    </Container>
  );
}
