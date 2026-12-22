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
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { useSubnets } from '../../ec2/shared/network-queries';
import { splitTaskDefinition } from '../clusters/clusters-format';
import {
  useService,
  useTaskDefinition,
  useTaskDefinitionRevisions,
  useUpdateService,
} from '../clusters/clusters-queries';
import type { ServiceDetail } from '../clusters/clusters-types';
import { activeRevisions } from '../clusters/workload-form-model';
import { ecsPaths } from '../ecs-paths';
import { validateGracePeriod } from '../load-balancing/load-balancing-model';
import {
  UpdateLoadBalancingSection,
  type LoadBalancingChange,
} from '../load-balancing/UpdateLoadBalancingSection';
import { useLoadBalancingForm } from '../load-balancing/use-load-balancing-form';
import { DeploymentSection } from './DeploymentSection';
import {
  fromDeploymentSettings,
  hasDeploymentErrors,
  toDeploymentInput,
  validateDeployment,
  type DeploymentValues,
} from './service-form-model';

function UpdateServiceForm({ cluster, service }: { cluster: string; service: ServiceDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const revisionControlId = useId();
  const updateService = useUpdateService(cluster, service.serviceName);
  const current = splitTaskDefinition(service.taskDefinition);
  const family = current?.family ?? null;
  const revisions = useTaskDefinitionRevisions(family);
  const [revision, setRevision] = useState<number | null>(current?.revision ?? null);
  const [forceNewDeployment, setForceNewDeployment] = useState(false);
  const [deployment, setDeployment] = useState<DeploymentValues>(() =>
    fromDeploymentSettings(service.desiredCount, service.deploymentConfiguration),
  );
  const taskDefinition = useTaskDefinition(family, revision);
  const network = service.networkConfiguration;
  const subnets = useSubnets();
  const loadBalancing = useLoadBalancingForm({
    containers: taskDefinition.data?.containerDefinitions ?? [],
    vpcId:
      subnets.data?.find((subnet) => network?.subnets.includes(subnet.subnetId))?.vpcId ?? null,
    subnetIds: network?.subnets ?? [],
    securityGroupIds: network?.securityGroups ?? [],
  });
  const hasLoadBalancer = service.loadBalancers.length > 0;
  const [loadBalancingChange, setLoadBalancingChange] = useState<LoadBalancingChange>('keep');
  const [gracePeriod, setGracePeriod] = useState(
    String(service.healthCheckGracePeriodSeconds ?? 0),
  );
  const keepsLoadBalancer = hasLoadBalancer && loadBalancingChange === 'keep';
  const gracePeriodError = keepsLoadBalancer ? validateGracePeriod(gracePeriod) : undefined;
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

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (
      hasDeploymentErrors(validateDeployment(deployment)) ||
      gracePeriodError !== undefined ||
      !loadBalancing.isValid()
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
      healthCheckGracePeriodSeconds: keepsLoadBalancer ? Number(gracePeriod) : undefined,
    };
    updateService.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Service ${service.serviceName} has been updated.` });
        navigate(servicePage);
      },
      onError: (error) => reportError(error, 'Failed to update service'),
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
            isSubmitting={updateService.isPending}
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
        </SpaceBetween>
      </Form>
    </form>
  );
}

/**
 * Update service, built without a capture: the revision, a forced deployment, the desired tasks,
 * the deployment settings and load balancing. Networking and the compute options stay as created.
 */
export function UpdateServicePage() {
  const { cluster = '', service: serviceName = '' } = useParams();
  const { data: service, error, isPending, refetch } = useService(cluster, serviceName);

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
  if (isPending || !service) return <LoadingState text="Loading service" />;
  return <UpdateServiceForm cluster={cluster} service={service} />;
}
