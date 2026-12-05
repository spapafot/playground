import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useContainerPowers } from '../lightsail-queries';
import { CapacityFields } from './CapacityFields';
import {
  DEFAULT_POWER,
  formatMonthlyCost,
  formatNodes,
  formatPowerName,
  isPowerName,
} from './containers-format';
import { isContainerServiceTransitional, useUpdateContainerService } from './containers-queries';
import type { ContainerPowerName, ContainerServiceDetail } from './containers-types';

interface CapacityDraft {
  power: ContainerPowerName;
  scale: number;
}

/** The Capacity tab (built without a capture): "Change capacity" with the create form's fields. */
export function CapacityTab({ service }: { service: ContainerServiceDetail }) {
  const powers = useContainerPowers();
  const updateService = useUpdateContainerService();
  const { notify } = useNotifications();
  const reportError = useReportError();
  // Null until the user changes something, so a refetch after the save shows the stored values
  const [draft, setDraft] = useState<CapacityDraft | null>(null);

  const current: CapacityDraft = {
    power: isPowerName(service.power) ? service.power : DEFAULT_POWER,
    scale: service.scale,
  };
  const shown = draft ?? current;
  const isChanged = shown.power !== current.power || shown.scale !== current.scale;
  const selectedPower = powers.data?.find((power) => power.name === shown.power);
  const isBusy = isContainerServiceTransitional(service.state);

  function save(): void {
    const update = {
      ...(shown.power === current.power ? {} : { power: shown.power }),
      ...(shown.scale === current.scale ? {} : { scale: shown.scale }),
    };
    updateService.mutate(
      { name: service.name, update },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Changing the capacity of ${service.name} to ${formatPowerName(shown.power)} ${formatNodes(shown.scale)}.`,
          });
          setDraft(null);
        },
        onError: (error) => reportError(error, `Failed to change the capacity of ${service.name}`),
      },
    );
  }

  if (powers.error) {
    return (
      <ResourceErrorAlert
        error={powers.error}
        resourceLabel="the container service powers"
        onRetry={() => void powers.refetch()}
      />
    );
  }
  if (!powers.data) return <LoadingState text="Loading container service powers" />;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The power specifies the memory, vCPUs, and base cost of each node in your container service. The scale specifies the number of compute nodes in your container service."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!isChanged} onClick={() => setDraft(null)}>
                Reset
              </Button>
              <Button
                variant="primary"
                disabled={!isChanged || isBusy}
                loading={updateService.isPending}
                onClick={save}
              >
                Save
              </Button>
            </SpaceBetween>
          }
        >
          Change capacity
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isBusy && (
          <Alert type="info">
            The capacity can be changed once the container service has finished its current change.
          </Alert>
        )}
        <CapacityFields
          powers={powers.data}
          power={shown.power}
          onPowerChange={(power) => setDraft({ ...shown, power })}
          scale={shown.scale}
          onScaleChange={(scale) => setDraft({ ...shown, scale })}
        />
        {selectedPower && (
          <Box variant="p">
            {`Your container service will cost ${formatMonthlyCost(selectedPower.price, shown.scale)} per month.`}
          </Box>
        )}
      </SpaceBetween>
    </Container>
  );
}
