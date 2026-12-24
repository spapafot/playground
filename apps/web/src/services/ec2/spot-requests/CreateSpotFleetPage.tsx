import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { downloadTextFile } from '../../../utils/download-text-file';
import { lookupStatusProps } from '../components/network-select-status';
import { toSubnetOption } from '../components/SubnetSelect';
import { VpcSelect } from '../components/VpcSelect';
import { useAmiProducts } from '../images/images-queries';
import type { ImageSummary } from '../images/images-types';
import { BrowseAmisModal } from '../launch/BrowseAmisModal';
import { defaultImageOf } from '../launch/image-choices';
import { supportsArchitecture } from '../launch/instance-type-options';
import { SourceTemplateFields } from '../launch/SourceTemplateFields';
import { useSourceTemplate } from '../launch/use-source-template';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { useSubnets, useVpcs } from '../shared/network-queries';
import { RequestDetailsSection, TargetCapacitySection } from './FleetRequestFields';
import { InstanceTypesMultiselect } from './InstanceTypesMultiselect';
import { ManualLaunchFields } from './ManualLaunchFields';
import {
  EMPTY_SPOT_FLEET_DRAFT,
  toSpotFleetInput,
  toSpotPools,
  validateSpotFleet,
  type LaunchParametersMode,
  type SpotFleetContext,
  type SpotFleetDraft,
} from './spot-fleet-draft';
import type { CreateSpotFleetInput, SpotAllocationStrategy } from './spot-request-types';
import { spotRequestsApi } from './spot-requests-api';
import { spotRequestPaths } from './spot-requests-paths';
import { useSpotRequestChange } from './spot-requests-queries';

const NO_PREFERENCE = 'No preference (balance across all Availability Zones)';
const SUMMARY_COLUMNS = 3;

const LAUNCH_MODES = [
  {
    value: 'manual',
    label: 'Manually configure launch parameters',
    description: 'Select an AMI and configure optional parameters.',
  },
  {
    value: 'template',
    label: 'Use a launch template',
    description: 'Use a launch template to quickly set instance launch parameters.',
  },
];

const ALLOCATION_STRATEGIES = [
  {
    value: 'priceCapacityOptimized',
    label: 'Price capacity optimized (recommended)',
    description:
      'Request the lowest priced Spot Instances from your most available pools. This is the best strategy for balancing instance price and interruption risk.',
  },
  {
    value: 'capacityOptimized',
    label: 'Capacity optimized',
    description:
      'Request Spot Instances from your most available pools. This strategy has the lowest risk of interruption.',
  },
  {
    value: 'diversified',
    label: 'Diversified across all pools',
    description: 'Request Spot Instances evenly across all your available pools.',
  },
];

function capacityText({ targetCapacity, inVcpus }: SpotFleetDraft): string {
  const unit = inVcpus ? 'vCPU' : 'instance';
  return `${targetCapacity || '-'} ${unit}${targetCapacity === '1' ? '' : 's'}`;
}

/** The source template only names what to launch, so nothing is copied into the form. */
function keepTemplate(): void {}

export function CreateSpotFleetPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const createFleet = useSpotRequestChange(spotRequestsApi.createFleet);
  const downloadConfig = useMutation<Record<string, unknown>, ApiError, CreateSpotFleetInput>({
    mutationFn: spotRequestsApi.getFleetConfig,
    onSuccess: (config) =>
      downloadTextFile('config.json', JSON.stringify(config, null, 2), 'application/json'),
  });
  const [draft, setDraft] = useState<SpotFleetDraft>(() => ({
    ...EMPTY_SPOT_FLEET_DRAFT,
    // The action of a launch template brings its ID along
    mode: searchParams.has('launchTemplateId') ? 'template' : 'manual',
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSearchingImage, setIsSearchingImage] = useState(false);
  const { source, setSource, template, problem } = useSourceTemplate(
    {
      launchTemplateId: searchParams.get('launchTemplateId'),
      version: searchParams.get('version'),
    },
    keepTemplate,
  );
  const { images, products } = useAmiProducts('public');
  const instanceTypes = useInstanceTypes();
  const vpcs = useVpcs();
  const subnets = useSubnets(draft.vpcId ?? undefined);

  const version = template.data?.versions.find(
    (item) => String(item.versionNumber) === source.version,
  );
  const types = instanceTypes.data?.instanceTypes ?? [];
  // The form starts on the console's default AMI until another one is chosen
  const image = draft.image ?? defaultImageOf(products) ?? null;
  const fleet: SpotFleetDraft = { ...draft, image };
  const context: SpotFleetContext = {
    template:
      source.launchTemplateId && version
        ? {
            launchTemplateId: source.launchTemplateId,
            version: String(version.versionNumber),
            data: version.data,
          }
        : null,
    types,
    isDefaultVpc:
      draft.vpcId === null ||
      Boolean(vpcs.data?.find((vpc) => vpc.vpcId === draft.vpcId)?.isDefault),
    now: new Date(),
  };
  const allErrors = validateSpotFleet(fleet, context);
  const errors = hasSubmitted ? allErrors : {};
  const tagErrors = validateEc2Tags(draft.tags);

  const isManual = draft.mode === 'manual';
  const templateType = types.find((type) => type.instanceType === version?.data.instanceType);
  const architecture = isManual
    ? (image?.architecture ?? null)
    : (templateType?.architecture?.split(/,\s*/).at(-1) ?? null);
  const isOffered = useCallback(
    (type: InstanceTypeSummary) => supportsArchitecture(type, architecture),
    [architecture],
  );
  const subnetOptions = (subnets.data ?? []).map((subnet) => ({
    ...toSubnetOption(subnet),
    label: `${subnet.availabilityZone ?? '-'} (${subnet.subnetId})`,
  }));

  const change = useCallback(
    (changes: Partial<SpotFleetDraft>) => setDraft((current) => ({ ...current, ...changes })),
    [],
  );

  function chooseImage(chosen: ImageSummary): void {
    const runsImage = (name: string) => {
      const type = types.find((item) => item.instanceType === name);
      return Boolean(type && supportsArchitecture(type, chosen.architecture));
    };
    change({ image: chosen, instanceTypes: draft.instanceTypes.filter(runsImage) });
    setIsSearchingImage(false);
  }

  /** Shows the errors of the form, or hands over what it asks for. */
  function withValidInput(use: (input: CreateSpotFleetInput) => void): void {
    setHasSubmitted(true);
    if (Object.values(allErrors).some(Boolean) || tagErrors.some(Boolean)) return;
    use(toSpotFleetInput(fleet, context));
  }

  function launch(input: CreateSpotFleetInput): void {
    createFleet.mutate(input, {
      onSuccess: (requestId) => {
        notify({
          type: 'success',
          content: `Successfully created the Spot Fleet request ${requestId}`,
        });
        navigate(spotRequestPaths.detail(requestId));
      },
    });
  }

  return (
    <>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          withValidInput(launch);
        }}
      >
        <Form
          errorText={(createFleet.error ?? downloadConfig.error)?.message}
          header={
            <Header
              variant="h1"
              info={<InfoLink topic="Create Spot Fleet request" />}
              description="Create a Spot Fleet request by using predefined launch parameters or manually selecting instance types."
            >
              Create Spot Fleet request
            </Header>
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                variant="link"
                formAction="none"
                onClick={() => navigate(spotRequestPaths.list)}
              >
                Cancel
              </Button>
              <Button
                formAction="none"
                iconName="download"
                loading={downloadConfig.isPending}
                onClick={() => withValidInput((input) => downloadConfig.mutate(input))}
              >
                JSON config
              </Button>
              <Button variant="primary" loading={createFleet.isPending}>
                Launch
              </Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Launch parameters</Header>}>
              <SpaceBetween size="l">
                <RadioGroup
                  ariaLabel="Launch parameters"
                  value={draft.mode}
                  items={LAUNCH_MODES}
                  onChange={({ detail }) => change({ mode: detail.value as LaunchParametersMode })}
                />
                {isManual ? (
                  <SpaceBetween size="l">
                    {images.error && (
                      <ResourceErrorAlert
                        error={images.error}
                        resourceLabel="AMIs"
                        onRetry={() => void images.refetch()}
                      />
                    )}
                    <ManualLaunchFields
                      draft={fleet}
                      errors={errors}
                      onChange={change}
                      onSearchImage={() => setIsSearchingImage(true)}
                    />
                  </SpaceBetween>
                ) : (
                  <SourceTemplateFields
                    templateLabel="Launch template"
                    value={source}
                    templateError={problem.template ?? errors.template}
                    versionError={problem.version}
                    onChange={setSource}
                  />
                )}
              </SpaceBetween>
            </Container>
            <RequestDetailsSection draft={draft} errors={errors} onChange={change} />
            <TargetCapacitySection draft={draft} errors={errors} onChange={change} />
            <Container header={<Header variant="h2">Network</Header>}>
              <SpaceBetween size="l">
                <FormField label="Network" controlId="fleet-vpc">
                  <VpcSelect
                    controlId="fleet-vpc"
                    selectedVpcId={draft.vpcId}
                    selectDefault
                    onChange={(vpcId) => change({ vpcId, subnetIds: [], securityGroupIds: [] })}
                  />
                </FormField>
                <FormField
                  label="Availability Zone"
                  description={
                    isManual
                      ? 'You can select multiple Availability Zones to launch your Spot Instances.'
                      : 'Without a choice, the fleet uses the subnet of a default Availability Zone.'
                  }
                  controlId="fleet-subnets"
                  errorText={errors.subnets}
                >
                  <Multiselect
                    controlId="fleet-subnets"
                    filteringType="auto"
                    placeholder={NO_PREFERENCE}
                    empty="No subnets found"
                    options={subnetOptions}
                    selectedOptions={subnetOptions.filter((option) =>
                      draft.subnetIds.includes(option.value ?? ''),
                    )}
                    deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                    onChange={({ detail }) =>
                      change({
                        subnetIds: detail.selectedOptions.flatMap((option) => option.value ?? []),
                      })
                    }
                    {...lookupStatusProps(subnets, 'Loading subnets')}
                  />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container header={<Header variant="h2">Instance type requirements</Header>}>
              <FormField
                label="Instance types"
                description={
                  isManual
                    ? 'The fleet launches any of these instance types.'
                    : 'They replace the instance type of the launch template. Leave it empty to use that one.'
                }
                controlId="fleet-instance-types"
                errorText={errors.instanceTypes}
              >
                <InstanceTypesMultiselect
                  controlId="fleet-instance-types"
                  selectedTypes={draft.instanceTypes}
                  isOffered={isOffered}
                  invalid={Boolean(errors.instanceTypes)}
                  onChange={(chosen) => change({ instanceTypes: chosen })}
                />
              </FormField>
            </Container>
            <Container header={<Header variant="h2">Allocation strategy</Header>}>
              <FormField
                label="Spot allocation strategy"
                description="The allocation strategy determines which of your available pools to request Spot Instances from."
              >
                <RadioGroup
                  ariaLabel="Spot allocation strategy"
                  value={draft.allocationStrategy}
                  items={ALLOCATION_STRATEGIES}
                  onChange={({ detail }) =>
                    change({ allocationStrategy: detail.value as SpotAllocationStrategy })
                  }
                />
              </FormField>
            </Container>
            <Container
              header={
                <Header variant="h2" description="The tags of the Spot Fleet request.">
                  Tags - <i>optional</i>
                </Header>
              }
            >
              <TagsEditor
                tags={draft.tags}
                keyErrors={hasSubmitted ? tagErrors : {}}
                onChange={(tags) => change({ tags })}
              />
            </Container>
            <Container header={<Header variant="h2">Your fleet request at a glance</Header>}>
              <KeyValuePairs
                columns={SUMMARY_COLUMNS}
                items={[
                  {
                    label: 'Total target capacity',
                    value: capacityText(draft),
                  },
                  {
                    label: 'Instance types',
                    value:
                      draft.instanceTypes.join(', ') ||
                      (isManual ? '-' : (version?.data.instanceType ?? '-')),
                  },
                  { label: 'Spot pools', value: toSpotPools(fleet, context).length },
                ]}
              />
            </Container>
          </SpaceBetween>
        </Form>
      </form>
      {isSearchingImage && (
        <BrowseAmisModal
          products={products}
          loading={images.isPending}
          selectedImageId={image?.imageId ?? null}
          initialSearch=""
          onSelect={chooseImage}
          onDismiss={() => setIsSearchingImage(false)}
        />
      )}
    </>
  );
}
