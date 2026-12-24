import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../components/network-select-status';
import { formatValue } from '../ec2-format';
import { wholeNumberError } from '../shared/whole-number';
import { InstanceTypesMultiselect } from './InstanceTypesMultiselect';
import { MAX_FLEET_CAPACITY } from './spot-fleet-draft';
import { spotRequestPaths } from './spot-requests-paths';
import { usePlacementScores, useScoredRegions } from './spot-requests-queries';

/** EC2 scores up to ten Regions in one call. */
const MAX_REGIONS = 10;
const HOME_REGION = 'us-east-1';
const UNITS = [
  { value: 'instances', label: 'instances' },
  { value: 'vcpus', label: 'vCPUs' },
];

function regionsError(regions: readonly string[]): string | null {
  if (regions.length === 0) return 'Select at least one Region.';
  return regions.length > MAX_REGIONS ? `Select up to ${MAX_REGIONS} Regions.` : null;
}

export function SpotPlacementScorePage() {
  const navigate = useNavigate();
  const scores = usePlacementScores();
  const regionList = useScoredRegions();
  const [targetCapacity, setTargetCapacity] = useState('1');
  const [inVcpus, setInVcpus] = useState(false);
  const [instanceTypes, setInstanceTypes] = useState<string[]>([]);
  const [regions, setRegions] = useState([HOME_REGION]);
  const [perZone, setPerZone] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const errors = {
    targetCapacity: wholeNumberError(targetCapacity, 1, MAX_FLEET_CAPACITY),
    instanceTypes: instanceTypes.length > 0 ? null : 'Select at least one instance type.',
    regions: regionsError(regions),
  };
  const shown = (error: string | null) => (hasSubmitted ? error : undefined);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    scores.mutate({
      targetCapacity: Number(targetCapacity),
      inVcpus,
      instanceTypes,
      regions,
      perZone,
    });
  }

  return (
    <SpaceBetween size="l">
      <form onSubmit={submit}>
        <Form
          errorText={scores.error?.message}
          header={
            <Header
              variant="h1"
              info={<InfoLink topic="Spot placement score" />}
              description="How likely a Spot request is to succeed in a Region or an Availability Zone, from 1 to 10. A score of 10 means that it is highly likely, but not guaranteed."
            >
              Spot placement score
            </Header>
          }
          actions={
            <FormActions
              submitLabel="Calculate placement scores"
              isSubmitting={scores.isPending}
              onCancel={() => navigate(spotRequestPaths.list)}
            />
          }
        >
          <Container header={<Header variant="h2">Compute requirements</Header>}>
            <SpaceBetween size="l">
              <FormField label="Target capacity" errorText={shown(errors.targetCapacity)}>
                <SpaceBetween direction="horizontal" size="xs">
                  <Input
                    type="number"
                    inputMode="numeric"
                    ariaLabel="Target capacity"
                    value={targetCapacity}
                    onChange={({ detail }) => setTargetCapacity(detail.value)}
                  />
                  <Select
                    controlId="score-capacity-unit"
                    ariaLabel="Unit of the target capacity"
                    options={UNITS}
                    selectedOption={UNITS[inVcpus ? 1 : 0] ?? null}
                    onChange={({ detail }) => setInVcpus(detail.selectedOption.value === 'vcpus')}
                  />
                </SpaceBetween>
              </FormField>
              <FormField
                label="Instance types"
                description="Select at least three, because a request that takes fewer types scores low."
                controlId="score-instance-types"
                errorText={shown(errors.instanceTypes)}
              >
                <InstanceTypesMultiselect
                  controlId="score-instance-types"
                  selectedTypes={instanceTypes}
                  invalid={Boolean(shown(errors.instanceTypes))}
                  onChange={setInstanceTypes}
                />
              </FormField>
              <FormField
                label="Regions to evaluate"
                controlId="score-regions"
                errorText={shown(errors.regions)}
              >
                <Multiselect
                  controlId="score-regions"
                  filteringType="auto"
                  placeholder="Select Regions"
                  options={(regionList.data ?? []).map((region) => ({
                    value: region,
                    label: region,
                  }))}
                  selectedOptions={regions.map((region) => ({ value: region, label: region }))}
                  deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                  onChange={({ detail }) =>
                    setRegions(detail.selectedOptions.flatMap((option) => option.value ?? []))
                  }
                  {...lookupStatusProps(regionList, 'Loading Regions')}
                />
              </FormField>
              <Checkbox
                checked={perZone}
                description="For a request that must start all its instances in one zone."
                onChange={({ detail }) => setPerZone(detail.checked)}
              >
                Provide placement scores per Availability Zone
              </Checkbox>
            </SpaceBetween>
          </Container>
        </Form>
      </form>
      {scores.data && (
        <Table
          items={scores.data}
          trackBy={(score) => `${score.region} ${score.availabilityZoneId ?? ''}`}
          header={<Header variant="h2">Placement scores</Header>}
          columnDefinitions={[
            {
              id: 'region',
              header: 'Region',
              cell: (score) => score.region,
              isRowHeader: true,
            },
            {
              id: 'zone',
              header: 'Availability Zone ID',
              cell: (score) => formatValue(score.availabilityZoneId),
            },
            { id: 'score', header: 'Placement score', cell: (score) => `${score.score}/10` },
          ]}
          empty={
            <EmptyState
              title="No placement scores"
              description="No Region or Availability Zone is likely to have the capacity."
            />
          }
        />
      )}
    </SpaceBetween>
  );
}
