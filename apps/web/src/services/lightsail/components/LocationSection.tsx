import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { formatPlace, zoneLetter } from '../lightsail-format';
import { useRegion } from '../lightsail-queries';

export const CHANGE_ZONE_TEXT = 'Change AWS Region and Availability Zone';

interface LocationSectionProps {
  /** The container's title, for example "Instance location" or "New disk location". */
  title: string;
  /** The resource in "You are creating this <resource> in ...", for example "instance". */
  resourceLabel: string;
  /** The chosen zone for zonal resources; omit for Region-wide ones (buckets, containers). */
  zone?: string;
  onZoneChange?: (zone: string) => void;
}

/**
 * The location block at the top of every create form. The emulator serves one Region, so the
 * console's Region picker is read-only here and only the zone can change; Region-wide
 * resources have no button at all.
 */
export function LocationSection({
  title,
  resourceLabel,
  zone,
  onZoneChange,
}: LocationSectionProps) {
  const region = useRegion();
  const [isModalOpen, setModalOpen] = useState(false);
  const [draftZone, setDraftZone] = useState(zone ?? '');

  const regionName = region.data?.name ?? '';
  const displayName = region.data?.displayName ?? regionName;
  const isZonal = zone !== undefined && onZoneChange !== undefined;

  function openModal(): void {
    setDraftZone(zone ?? '');
    setModalOpen(true);
  }

  function confirmZone(): void {
    if (draftZone) onZoneChange?.(draftZone);
    setModalOpen(false);
  }

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={title} />}>
          {title}
        </Header>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">
          {region.data
            ? `You are creating this ${resourceLabel} in ${formatPlace(displayName, regionName, isZonal ? zone : undefined)}`
            : 'Loading location...'}
        </Box>
        {isZonal && (
          <Box>
            {/* Create forms wrap this section in a <form>; Cloudscape buttons submit by default */}
            <Button formAction="none" onClick={openModal} disabled={!region.data}>
              {CHANGE_ZONE_TEXT}
            </Button>
          </Box>
        )}
      </SpaceBetween>
      <Modal
        visible={isModalOpen}
        header={CHANGE_ZONE_TEXT}
        onDismiss={() => setModalOpen(false)}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" formAction="none" onClick={confirmZone}>
                Confirm
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="AWS Region"
            description="The emulator serves one Region, so it cannot be changed."
          >
            <Input value={`${displayName} (${regionName})`} readOnly ariaLabel="AWS Region" />
          </FormField>
          <FormField label="Availability Zone">
            <Tiles
              value={draftZone}
              onChange={({ detail }) => setDraftZone(detail.value)}
              columns={3}
              items={(region.data?.availabilityZones ?? []).map((zoneName) => ({
                value: zoneName,
                label: `Zone ${zoneLetter(zoneName)}`,
                description: zoneName,
              }))}
            />
          </FormField>
        </SpaceBetween>
      </Modal>
    </Container>
  );
}
