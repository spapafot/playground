import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles from '@cloudscape-design/components/tiles';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isChangedSinceOpened, isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { FormWizard } from '../../../../components/FormWizard';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications } from '../../../../shell/notifications';
import { LightsailNotFound } from '../../components/LightsailNotFound';
import { useSubmitOnce } from '../../components/use-submit-once';
import { formatPrice } from '../../lightsail-format';
import { lightsailPaths } from '../../lightsail-paths';
import { useBlueprints, useBundles } from '../../lightsail-queries';
import type { BlueprintSummary, InstanceBundle } from '../../lightsail-types';
import { useLoadBalancers } from '../../networking/networking-queries';
import { bundlesFor } from '../create/create-instance-model';
import {
  ipv6OnlyProblem,
  NETWORK_TYPES,
  networkTypeLabel,
  type NetworkTypeId,
  networkTypeOf,
  planTypeOf,
} from '../create/instance-plan-types';
import { formatIpAddressType, orDash } from '../instances-format';
import { useInstance, useSetInstanceIpAddressType, useStaticIps } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';

const PAGE_TITLE = 'Change networking type';
const RESOURCES_STEP = 1;

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  submitButton: 'Confirm changes',
};

/** The plan of the same size and type with the other networking type. AWS moves to it. */
function counterpartOf(
  bundles: readonly InstanceBundle[],
  current: InstanceBundle | undefined,
  networkType: NetworkTypeId,
): InstanceBundle | undefined {
  if (!current) return undefined;
  return bundles.find(
    (bundle) =>
      bundle.name === current.name &&
      planTypeOf(bundle) === planTypeOf(current) &&
      networkTypeOf(bundle) === networkType,
  );
}

function addressChanges(from: string | null, to: NetworkTypeId): string {
  if (to === 'ipv6') return 'The public and the private IPv4 address are removed.';
  return from === 'ipv6'
    ? 'The instance gets a new public IPv4 address and a private one.'
    : 'The instance gets a public IPv6 address.';
}

interface NetworkingTypeWizardProps {
  instance: InstanceDetail;
  bundles: readonly InstanceBundle[];
  blueprint: BlueprintSummary | null;
  staticIpName: string | null;
  loadBalancerNames: readonly string[];
}

function NetworkingTypeWizard({
  instance,
  bundles,
  blueprint,
  staticIpName,
  loadBalancerNames,
}: NetworkingTypeWizardProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  // Kept while the user reads the steps, and taken over again once a save was refused for it
  const [openedType, setOpenedType] = useState(instance.ipAddressType);
  const [hasConflict, setHasConflict] = useState(false);
  if (hasConflict && openedType !== instance.ipAddressType) setOpenedType(instance.ipAddressType);
  const setIpAddressType = useSetInstanceIpAddressType(openedType);
  const submitOnce = useSubmitOnce(setIpAddressType);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [hasTriedStep, setTriedStep] = useState(false);
  const [picked, setPicked] = useState<NetworkTypeId | null>(null);

  const currentType = formatIpAddressType(openedType);
  const currentBundle = bundles.find((bundle) => bundle.bundleId === instance.bundleId);
  const noIpv6OnlyReason = currentBundle
    ? ipv6OnlyProblem(bundles, planTypeOf(currentBundle), blueprint)
    : null;
  const isPossible = (type: NetworkTypeId) =>
    type !== openedType && !(type === 'ipv6' && noIpv6OnlyReason);
  const networkType =
    picked && isPossible(picked)
      ? picked
      : (NETWORK_TYPES.find(({ id }) => isPossible(id))?.id ?? null);
  const blockingStaticIp = networkType === 'ipv6' ? staticIpName : null;
  const counterpart = networkType ? counterpartOf(bundles, currentBundle, networkType) : undefined;

  function stepError(stepIndex: number): string | null {
    if (networkType === null) return 'This instance has no other networking type.';
    if (stepIndex >= RESOURCES_STEP && blockingStaticIp) {
      return `Detach the static IP ${blockingStaticIp} first.`;
    }
    return null;
  }

  function changeStep({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    const isForward = requestedStepIndex > activeStepIndex;
    if (isForward && stepError(activeStepIndex)) {
      setTriedStep(true);
      return;
    }
    setTriedStep(false);
    setIpAddressType.reset();
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    setTriedStep(true);
    if (networkType === null || stepError(activeStepIndex)) return;
    submitOnce(
      { name: instance.name, ipAddressType: networkType },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Changed the networking type of ${instance.name} to ${networkTypeLabel(networkType)}.`,
          });
          navigate(lightsailPaths.instance(instance.name, 'networking'));
        },
        // The other type may be the one to change to now, so the user chooses again
        onError: (error) => {
          if (!isChangedSinceOpened(error)) return;
          setHasConflict(true);
          setPicked(null);
          setActiveStepIndex(0);
        },
      },
    );
  }

  const errorText =
    (hasTriedStep ? stepError(activeStepIndex) : null) ??
    setIpAddressType.error?.message ??
    undefined;

  return (
    <FormWizard
      i18nStrings={I18N_STRINGS}
      activeStepIndex={activeStepIndex}
      onNavigate={({ detail }) => changeStep(detail)}
      onCancel={() => navigate(lightsailPaths.instance(instance.name, 'networking'))}
      onSubmit={submit}
      isLoadingNextStep={setIpAddressType.isPending}
      steps={[
        {
          title: 'Select networking type',
          errorText,
          content: (
            <Container header={<Header variant="h2">Networking type</Header>}>
              <SpaceBetween size="m">
                <FormField
                  label="Select networking type"
                  description={`The current networking type is ${currentType}.`}
                  stretch
                >
                  <Tiles
                    ariaLabel="Select networking type"
                    value={networkType}
                    onChange={({ detail }) => setPicked(detail.value as NetworkTypeId)}
                    items={NETWORK_TYPES.map(({ id, label, description }) => ({
                      value: id,
                      label,
                      description,
                      disabled: !isPossible(id),
                    }))}
                  />
                </FormField>
                {noIpv6OnlyReason && openedType !== 'ipv6' && (
                  <StatusIndicator type="warning">{noIpv6OnlyReason}</StatusIndicator>
                )}
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: 'Review resources',
          errorText,
          content: (
            <Container
              header={
                <Header
                  variant="h2"
                  description="The resources that use the network of this instance."
                >
                  Attached resources
                </Header>
              }
            >
              <SpaceBetween size="l">
                {blockingStaticIp && (
                  <Alert type="warning" header="A static IP is attached">
                    An IPv6-only instance can have no static IP. Detach {blockingStaticIp} on the{' '}
                    <RouterLink href={lightsailPaths.instance(instance.name, 'networking')}>
                      Networking tab
                    </RouterLink>{' '}
                    before you change the networking type.
                  </Alert>
                )}
                <KeyValuePairs
                  columns={2}
                  items={[
                    {
                      label: 'Static IP address',
                      value: staticIpName ? (
                        <RouterLink href={lightsailPaths.staticIp(staticIpName)}>
                          {staticIpName}
                        </RouterLink>
                      ) : (
                        orDash(null)
                      ),
                    },
                    {
                      label: 'Load balancer',
                      value:
                        loadBalancerNames.length > 0 ? loadBalancerNames.join(', ') : orDash(null),
                    },
                  ]}
                />
                {loadBalancerNames.length > 0 && (
                  <Box color="text-body-secondary">The instance stays attached to it.</Box>
                )}
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: 'Confirm changes',
          errorText,
          content: (
            <Container header={<Header variant="h2">Changes to {instance.name}</Header>}>
              <SpaceBetween size="l">
                <KeyValuePairs
                  columns={3}
                  items={[
                    {
                      label: 'Networking type',
                      value: networkType
                        ? `${currentType} to ${networkTypeLabel(networkType)}`
                        : currentType,
                    },
                    {
                      label: 'Pricing',
                      value: currentBundle
                        ? `${formatPrice(currentBundle.price)} USD per month`
                        : orDash(instance.bundleId),
                    },
                    {
                      label: 'Resource changes',
                      value: networkType ? addressChanges(openedType, networkType) : orDash(null),
                    },
                  ]}
                />
                {counterpart && counterpart.bundleId !== currentBundle?.bundleId && (
                  <Alert type="info" header="The emulator keeps the plan">
                    On AWS the instance moves to the {networkTypeLabel(networkTypeOf(counterpart))}{' '}
                    plan of the same size, for {formatPrice(counterpart.price)} USD per month. Here
                    its plan and price stay as they are.
                  </Alert>
                )}
              </SpaceBetween>
            </Container>
          ),
        },
      ]}
    />
  );
}

/**
 * "Change networking type" (built without a capture; the steps and buttons are those of the AWS
 * docs): dual-stack or IPv6-only, the attached resources, then what changes.
 */
export function ChangeNetworkingTypePage() {
  const { name = '' } = useParams();
  const instance = useInstance(name);
  const bundles = useBundles();
  const blueprints = useBlueprints();
  const staticIps = useStaticIps();
  const loadBalancers = useLoadBalancers();
  const queries = [instance, bundles, blueprints, staticIps, loadBalancers];
  const opened = freshData(instance);
  const openedStaticIps = freshData(staticIps);

  if (isNotFound(instance.error)) {
    return (
      <LightsailNotFound
        title="Instance not found"
        message={`The instance ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.instances}
        backText="View instances"
      />
    );
  }

  const error = queries.find((query) => query.error)?.error;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the networking of the instance"
          onRetry={() => queries.forEach((query) => void query.refetch())}
        />
      );
    }
    if (!opened || !openedStaticIps || !bundles.data || !blueprints.data || !loadBalancers.data) {
      return <LoadingState text="Loading the networking of the instance" />;
    }
    const blueprint =
      blueprints.data.find((candidate) => candidate.blueprintId === opened.blueprintId) ?? null;
    const currentBundle = bundles.data.find((bundle) => bundle.bundleId === opened.bundleId);
    return (
      <NetworkingTypeWizard
        instance={opened}
        bundles={bundlesFor(
          bundles.data,
          blueprint?.platform ?? currentBundle?.supportedPlatforms[0] ?? null,
        )}
        blueprint={blueprint}
        staticIpName={
          openedStaticIps.find((staticIp) => staticIp.attachedTo === opened.name)?.name ?? null
        }
        loadBalancerNames={loadBalancers.data
          .filter((loadBalancer) =>
            loadBalancer.instanceHealthSummary.some(
              (health) => health.instanceName === opened.name,
            ),
          )
          .map((loadBalancer) => loadBalancer.name)}
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{PAGE_TITLE}</Header>}>
      {renderContent()}
    </ContentLayout>
  );
}
