import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { useSubnets } from '../../ec2/shared/network-queries';
import { AutoScalingSection } from '../auto-scaling/AutoScalingSection';
import {
  fromServiceAutoScaling,
  hasAutoScalingErrors,
  isEditablePolicy,
  NO_AUTO_SCALING_ERRORS,
  toAutoScalingInput,
  validateAutoScaling,
  type AutoScalingValues,
  type ServiceAutoScaling,
} from '../auto-scaling/auto-scaling-model';
import { useAutoScaling, useSaveAutoScaling } from '../auto-scaling/auto-scaling-queries';
import { splitTaskDefinition } from '../clusters/clusters-format';
import {
  useCluster,
  useService,
  useTaskDefinition,
  useTaskDefinitionRevisions,
  useUpdateService,
} from '../clusters/clusters-queries';
import type { ServiceDetail } from '../clusters/clusters-types';
import { activeRevisions } from '../clusters/workload-form-model';
import { ecsPaths } from '../ecs-paths';
import { launchVolumeName, serviceVolumeWarning } from '../launch-volume/launch-volume-model';
import { validateGracePeriod } from '../load-balancing/load-balancing-model';
import {
  UpdateLoadBalancingSection,
  type LoadBalancingChange,
} from '../load-balancing/UpdateLoadBalancingSection';
import { useLoadBalancingForm } from '../load-balancing/use-load-balancing-form';
import { ServiceConnectSection } from '../service-connect/ServiceConnectSection';
import { useServiceConnectForm } from '../service-connect/use-service-connect-form';
import { ServiceDiscoverySection } from '../service-discovery/ServiceDiscoverySection';
import { isDiscoveryNameTaken } from '../service-discovery/service-discovery-model';
import { useServiceDiscoveryForm } from '../service-discovery/use-service-discovery-form';
import { DeploymentSection } from './DeploymentSection';
import {
  fromDeploymentSettings,
  hasDeploymentErrors,
  toDeploymentInput,
  validateDeployment,
  type DeploymentValues,
} from './service-form-model';

interface UpdateServiceFormProps {
  cluster: string;
  service: ServiceDetail;
  /** null while the service has no auto scaling. */
  currentAutoScaling: ServiceAutoScaling | null;
}

function UpdateServiceForm({ cluster, service, currentAutoScaling }: UpdateServiceFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const revisionControlId = useId();
  const updateService = useUpdateService(cluster, service.serviceName);
  const saveAutoScaling = useSaveAutoScaling(cluster, service.serviceName);
  const current = splitTaskDefinition(service.taskDefinition);
  const family = current?.family ?? null;
  const revisions = useTaskDefinitionRevisions(family);
  const [revision, setRevision] = useState<number | null>(current?.revision ?? null);
  const [forceNewDeployment, setForceNewDeployment] = useState(false);
  const [deployment, setDeployment] = useState<DeploymentValues>(() =>
    fromDeploymentSettings(service.desiredCount, service.deploymentConfiguration),
  );
  const taskDefinition = useTaskDefinition(family, revision);
  const volumeName = launchVolumeName(taskDefinition.data);
  const network = service.networkConfiguration;
  const subnets = useSubnets();
  const vpcId =
    subnets.data?.find((subnet) => network?.subnets.includes(subnet.subnetId))?.vpcId ?? null;
  const loadBalancing = useLoadBalancingForm({
    containers: taskDefinition.data?.containerDefinitions ?? [],
    vpcId,
    subnetIds: network?.subnets ?? [],
    securityGroupIds: network?.securityGroups ?? [],
    gracePeriodSeconds: service.healthCheckGracePeriodSeconds,
  });
  const clusterDetail = useCluster(cluster);
  const serviceConnect = useServiceConnectForm({
    containers: taskDefinition.data?.containerDefinitions ?? [],
    defaultNamespace: clusterDetail.data?.defaultNamespace ?? null,
    current: service.serviceConnect,
  });
  const serviceDiscovery = useServiceDiscoveryForm({
    containers: taskDefinition.data?.containerDefinitions ?? [],
    serviceName: service.serviceName,
    vpcId,
    current: service.serviceDiscovery,
    refused: isDiscoveryNameTaken(updateService.error)
      ? updateService.variables?.serviceDiscovery
      : null,
  });
  const hasLoadBalancer = service.loadBalancers.length > 0;
  const [loadBalancingChange, setLoadBalancingChange] = useState<LoadBalancingChange>('keep');
  const [gracePeriod, setGracePeriod] = useState(
    String(service.healthCheckGracePeriodSeconds ?? 0),
  );
  const keepsLoadBalancer = hasLoadBalancer && loadBalancingChange === 'keep';
  const gracePeriodError = keepsLoadBalancer ? validateGracePeriod(gracePeriod) : undefined;
  const [initialAutoScaling] = useState(() => fromServiceAutoScaling(currentAutoScaling));
  const [autoScaling, setAutoScaling] = useState<AutoScalingValues>(initialAutoScaling);
  const otherPolicyNames = (currentAutoScaling?.policies ?? [])
    .filter((policy) => !isEditablePolicy(policy))
    .map((policy) => policy.policyName);
  const autoScalingErrors = validateAutoScaling(
    autoScaling,
    deployment.desiredCount,
    otherPolicyNames,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const deploymentErrors = hasSubmitted ? validateDeployment(deployment) : null;
  const newestRevision = activeRevisions(revisions.data ?? [])[0];
  const revisionNumbers = [
    ...new Set([
      ...activeRevisions(revisions.data ?? []),
      ...(revision === null ? [] : [revision]),
    ]),
  ].sort((first, second) => second - first);
  const revisionOptions = revisionNumbers.map((number) => ({
    value: String(number),
    label: number === newestRevision ? `${number} (LATEST)` : String(number),
  }));
  const servicePage = ecsPaths.service(cluster, service.serviceName);

  function finish(): void {
    notify({ type: 'success', content: `Service ${service.serviceName} has been updated.` });
    navigate(servicePage);
  }

  function submitAutoScaling(): void {
    const input = toAutoScalingInput(autoScaling) ?? null;
    const isUnchanged =
      JSON.stringify(input) === JSON.stringify(toAutoScalingInput(initialAutoScaling) ?? null);
    if (isUnchanged) {
      finish();
      return;
    }
    saveAutoScaling.mutate(input, {
      onSuccess: finish,
      onError: (error) =>
        reportError(error, 'The service was updated, but its auto scaling was not'),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (
      hasDeploymentErrors(validateDeployment(deployment)) ||
      gracePeriodError !== undefined ||
      hasAutoScalingErrors(autoScalingErrors) ||
      !loadBalancing.isValid() ||
      !serviceConnect.isValid() ||
      !serviceDiscovery.isValid()
    ) {
      return;
    }
    const isNewRevision = family !== null && revision !== null && revision !== current?.revision;
    const input = {
      desiredCount: Number(deployment.desiredCount),
      taskDefinition: isNewRevision ? `${family}:${revision}` : undefined,
      forceNewDeployment: forceNewDeployment || undefined,
      deployment: toDeploymentInput(deployment),
      loadBalancing:
        hasLoadBalancer && loadBalancingChange === 'remove' ? null : loadBalancing.toInput(),
      serviceConnect: serviceConnect.toChange(),
      serviceDiscovery: serviceDiscovery.toChange(),
      healthCheckGracePeriodSeconds: keepsLoadBalancer ? Number(gracePeriod) : undefined,
    };
    updateService.mutate(input, {
      onSuccess: submitAutoScaling,
      onError: (error) => {
        if (isDiscoveryNameTaken(error)) focusInvalidField(form);
        else reportError(error, 'Failed to update service');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Update service" />}>
            Update {service.serviceName}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Update"
            isSubmitting={updateService.isPending || saveAutoScaling.isPending}
            onCancel={() => navigate(servicePage)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Service details</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs
                columns={3}
                items={[
                  { label: 'Task definition family', value: family ?? EMPTY_VALUE },
                  { label: 'Service name', value: service.serviceName },
                  { label: 'Service type', value: service.schedulingStrategy ?? EMPTY_VALUE },
                ]}
              />
              <FormField label="Task definition revision" controlId={revisionControlId}>
                <Select
                  controlId={revisionControlId}
                  disabled={family === null}
                  selectedOption={
                    revisionOptions.find((option) => option.value === String(revision)) ?? null
                  }
                  options={revisionOptions}
                  placeholder="Choose a revision"
                  onChange={({ detail }) => setRevision(Number(detail.selectedOption.value))}
                  {...lookupStatusProps(revisions, 'Loading revisions')}
                />
              </FormField>
              {volumeName !== null && (
                <Alert type="warning">{serviceVolumeWarning(volumeName)}</Alert>
              )}
              <Checkbox
                checked={forceNewDeployment}
                description="Starts a new deployment with the same task definition, which replaces the running tasks."
                onChange={({ detail }) => setForceNewDeployment(detail.checked)}
              >
                Force new deployment
              </Checkbox>
            </SpaceBetween>
          </Container>
          <DeploymentSection
            values={deployment}
            errors={deploymentErrors}
            onChange={(changes) => setDeployment((value) => ({ ...value, ...changes }))}
          />
          <ServiceConnectSection
            form={serviceConnect}
            errors={serviceConnect.errors(hasSubmitted)}
          />
          <ServiceDiscoverySection
            form={serviceDiscovery}
            errors={serviceDiscovery.errors(hasSubmitted)}
          />
          {network && (
            <UpdateLoadBalancingSection
              current={service.loadBalancers}
              change={loadBalancingChange}
              onChange={setLoadBalancingChange}
              gracePeriod={gracePeriod}
              gracePeriodError={hasSubmitted ? gracePeriodError : undefined}
              onGracePeriodChange={setGracePeriod}
              form={loadBalancing}
              errors={loadBalancing.errors(hasSubmitted)}
            />
          )}
          <AutoScalingSection
            values={autoScaling}
            errors={hasSubmitted ? autoScalingErrors : NO_AUTO_SCALING_ERRORS}
            onChange={(changes) => setAutoScaling((value) => ({ ...value, ...changes }))}
            otherPolicyNames={otherPolicyNames}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/**
 * Update service, built without a capture: the revision, a forced deployment, the desired tasks,
 * the deployment settings, Service Connect, service discovery, load balancing and auto scaling.
 * Networking and the compute options stay as created.
 */
export function UpdateServicePage() {
  const { cluster = '', service: serviceName = '' } = useParams();
  const { data: service, error, isPending, refetch } = useService(cluster, serviceName);
  const autoScaling = useAutoScaling(cluster, serviceName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Service not found"
        message={`The service ${serviceName} does not exist in the cluster ${cluster}.`}
        backHref={ecsPaths.cluster(cluster, 'services')}
        backText="View services"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="service" onRetry={() => void refetch()} />
    );
  }
  if (autoScaling.error) {
    return (
      <ResourceErrorAlert
        error={autoScaling.error}
        resourceLabel="service auto scaling"
        onRetry={() => void autoScaling.refetch()}
      />
    );
  }
  if (isPending || !service || autoScaling.isPending) {
    return <LoadingState text="Loading service" />;
  }
  return (
    <UpdateServiceForm cluster={cluster} service={service} currentAutoScaling={autoScaling.data} />
  );
}
