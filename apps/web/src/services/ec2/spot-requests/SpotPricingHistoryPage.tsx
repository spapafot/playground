import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { MetricChart } from '../../../components/MetricChart';
import { InstanceTypeSelect } from '../components/InstanceTypeSelect';
import { DEFAULT_INSTANCE_TYPE } from '../launch/launch-draft';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { toPriceSeries } from './spot-price-series';
import type { SpotPlatform } from './spot-request-types';
import { useSpotPrices } from './spot-requests-queries';

const MS_PER_DAY = 86_400_000;
const CHART_HEIGHT = 320;
const PRICE_DIGITS = 4;
const FIELD_COLUMNS = 3;
const DEFAULT_RANGE = { value: '7', label: '1 week' };
const RANGES = [
  { value: '1', label: '1 day' },
  DEFAULT_RANGE,
  { value: '30', label: '1 month' },
  { value: '90', label: '3 months' },
];
const PLATFORMS: Array<{ value: SpotPlatform; label: string }> = [
  { value: 'Linux/UNIX', label: 'Linux/UNIX' },
  { value: 'Windows', label: 'Windows' },
];

function formatPrice(price: number): string {
  return `$${price.toFixed(PRICE_DIGITS)}`;
}

/** The console shows this in a dialog; as a page it can be linked. */
export function SpotPricingHistoryPage() {
  const [instanceType, setInstanceType] = useState(DEFAULT_INSTANCE_TYPE);
  const [platform, setPlatform] = useState<SpotPlatform>('Linux/UNIX');
  const [range, setRange] = useState(DEFAULT_RANGE);
  const days = Number(range.value);
  const prices = useSpotPrices({ instanceType, platform, days });
  const endTime = new Date(prices.dataUpdatedAt || Date.now());

  let status: 'loading' | 'error' | 'finished' = 'finished';
  if (prices.isPending) status = 'loading';
  else if (prices.error) status = 'error';

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Spot Instance pricing history" />}
          description={`The Spot price of an instance type in each Availability Zone. Compare it to choose where to launch. ${NO_BILLING_TEXT}`}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh pricing history"
              loading={prices.isFetching && !prices.isPending}
              onClick={() => void prices.refetch()}
            />
          }
        >
          Spot Instance pricing history
        </Header>
      }
    >
      <Container>
        <SpaceBetween size="l">
          <ColumnLayout columns={FIELD_COLUMNS}>
            <FormField label="Instance type" controlId="price-instance-type">
              <InstanceTypeSelect
                controlId="price-instance-type"
                selectedType={instanceType}
                onChange={setInstanceType}
              />
            </FormField>
            <FormField label="Platform" controlId="price-platform">
              <Select
                controlId="price-platform"
                options={PLATFORMS}
                selectedOption={PLATFORMS.find((option) => option.value === platform) ?? null}
                onChange={({ detail }) =>
                  setPlatform(detail.selectedOption.value === 'Windows' ? 'Windows' : 'Linux/UNIX')
                }
              />
            </FormField>
            <FormField label="Date range" controlId="price-range">
              <Select
                controlId="price-range"
                options={RANGES}
                selectedOption={range}
                onChange={({ detail }) =>
                  setRange(
                    RANGES.find((item) => item.value === detail.selectedOption.value) ??
                      DEFAULT_RANGE,
                  )
                }
              />
            </FormField>
          </ColumnLayout>
          <MetricChart
            ariaLabel={`Spot price of ${instanceType} by Availability Zone`}
            unit="USD per hour"
            series={toPriceSeries(prices.data ?? [])}
            startTime={new Date(endTime.getTime() - days * MS_PER_DAY)}
            endTime={endTime}
            status={status}
            errorText={prices.error?.message}
            onRecoveryClick={() => void prices.refetch()}
            valueFormatter={formatPrice}
            height={CHART_HEIGHT}
          />
        </SpaceBetween>
      </Container>
    </ContentLayout>
  );
}
