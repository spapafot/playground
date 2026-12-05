import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Grid from '@cloudscape-design/components/grid';
import Slider from '@cloudscape-design/components/slider';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { formatMemory, formatPrice, formatVcpus } from '../lightsail-format';
import type { ContainerPower } from '../lightsail-types';
import {
  formatPowerName,
  isPowerName,
  MAX_SCALE,
  MIN_SCALE,
  powerBadge,
  sortPowers,
} from './containers-format';
import type { ContainerPowerName } from './containers-types';

interface CapacityFieldsProps {
  powers: readonly ContainerPower[];
  power: ContainerPowerName;
  onPowerChange: (power: ContainerPowerName) => void;
  scale: number;
  onScaleChange: (scale: number) => void;
}

function PowerLabel({ power }: { power: ContainerPower }) {
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Badge color="blue">{powerBadge(power.name)}</Badge>
      <span>{formatPowerName(power.name)}</span>
    </SpaceBetween>
  );
}

function PowerDetails({ power }: { power: ContainerPower }) {
  return (
    <SpaceBetween size="xxxs">
      <Box>{`${formatPrice(power.price)} USD`}</Box>
      <Box variant="small">per node</Box>
      <Box>{`${formatMemory(power.ramSizeInGb)} Memory`}</Box>
      <Box>{`${formatVcpus(power.cpuCount)} Processing`}</Box>
    </SpaceBetween>
  );
}

/**
 * "Choose the power" (tiles: badge, name, price per node, memory, processing) and "Choose the
 * scale" (a slider from 1 to 20 nodes), shared by the create form and the Capacity tab.
 */
export function CapacityFields({
  powers,
  power,
  onPowerChange,
  scale,
  onScaleChange,
}: CapacityFieldsProps) {
  return (
    <SpaceBetween size="l">
      <SpaceBetween size="s">
        <Box variant="h4">Choose the power</Box>
        <Tiles
          ariaLabel="Power"
          value={power}
          onChange={({ detail }) => {
            if (isPowerName(detail.value)) onPowerChange(detail.value);
          }}
          columns={3}
          items={sortPowers(powers).map((candidate) => ({
            value: candidate.name,
            label: <PowerLabel power={candidate} />,
            description: <PowerDetails power={candidate} />,
          }))}
        />
      </SpaceBetween>
      <SpaceBetween size="s">
        <Box variant="h4">Choose the scale</Box>
        <Grid
          gridDefinition={[{ colspan: { default: 9, s: 6 } }, { colspan: { default: 3, s: 6 } }]}
        >
          <Slider
            value={scale}
            min={MIN_SCALE}
            max={MAX_SCALE}
            step={1}
            ariaLabel="Scale"
            valueFormatter={(value) => `× ${value}`}
            onChange={({ detail }) => onScaleChange(detail.value)}
          />
          <Box variant="h3" padding={{ top: 'xxs' }}>{`× ${scale}`}</Box>
        </Grid>
      </SpaceBetween>
    </SpaceBetween>
  );
}
