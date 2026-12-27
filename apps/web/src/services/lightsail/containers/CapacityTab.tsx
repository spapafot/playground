import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useFormFlash } from '../../../shell/use-form-flash';
import { reapplyFields } from '../../../utils/edited-form';
import { useStoredForm } from '../components/use-stored-form';
import { useContainerPowers } from '../lightsail-queries';
import { CapacityFields } from './CapacityFields';
import { DEFAULT_POWER, formatMonthlyCost, isPowerName } from './containers-format';
import { isContainerServiceTransitional, useUpdateContainerService } from './containers-queries';
import type { ContainerPowerName, ContainerServiceDetail } from './containers-types';

interface CapacityValues {
  power: ContainerPowerName;
  scale: number;
  /** What the fields were filled from. */
  stored: Pick<ContainerServiceDetail, 'power' | 'scale'>;
}

/** The user chose the power and the scale for the price that both make together. */
function reapplyCapacity(
  opened: CapacityValues,
  current: CapacityValues,
  reopened: CapacityValues,
): CapacityValues {
  return reapplyFields(opened, current, reopened, [['power', 'scale']]);
}

/** The Capacity tab (built without a capture): "Change capacity" with the create form's fields. */
export function CapacityTab({ service }: { service: ContainerServiceDetail }) {
  const powers = useContainerPowers();
  const updateService = useUpdateContainerService();
  const flash = useFormFlash('lightsail-capacity');
  const form = useStoredForm(
    {
      power: isPowerName(service.power) ? service.power : DEFAULT_POWER,
      scale: service.scale,
      stored: { power: service.power, scale: service.scale },
    },
    reapplyCapacity,
  );
  const { values: shown, change, isChanged } = form;
  const selectedPower = powers.data?.find((power) => power.name === shown.power);
  const isBusy = isContainerServiceTransitional(service.state);

  function save(): void {
    updateService.mutate(
      {
        name: service.name,
        update: {
          ...(shown.power !== form.opened.power && { power: shown.power }),
          ...(shown.scale !== form.opened.scale && { scale: shown.scale }),
          loaded: form.opened.stored,
        },
      },
      {
        onSuccess: () => {
          flash.reportSuccess(`Changing the capacity of ${service.name}.`);
          form.markSaved(shown);
        },
        onError: (error) => {
          if (form.reloadAfter(error)) return;
          flash.reportFailure(error, `Failed to change the capacity of ${service.name}`);
        },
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
              <Button disabled={!isChanged} onClick={() => change(form.opened)}>
                Reset
              </Button>
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!isChanged || isBusy}
                  loading={updateService.isPending}
                  onClick={save}
                >
                  Save
                </Button>
              </DoubleClickGuard>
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
          onPowerChange={(power) => change({ power })}
          scale={shown.scale}
          onScaleChange={(scale) => change({ scale })}
        />
        {selectedPower && (
          <Box variant="p">
            {`Your container service will cost ${formatMonthlyCost(selectedPower.price, shown.scale)} per month.`}
          </Box>
        )}
        {form.hasConflict && (
          <ChangedElsewhereAlert setting="The capacity">
            {`Saving again replaces the power ${service.power ?? EMPTY_VALUE} with a scale of ${service.scale}.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Container>
  );
}
