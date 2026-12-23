import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { AutoScalingSection } from '../auto-scaling/AutoScalingSection';
import {
  DEFAULT_AUTO_SCALING,
  hasAutoScalingErrors,
  NO_AUTO_SCALING_ERRORS,
  toAutoScalingInput,
  validateAutoScaling,
  type AutoScalingValues,
} from '../auto-scaling/auto-scaling-model';
import { useCreateService } from '../clusters/clusters-queries';
import { RequireCluster } from '../clusters/RequireCluster';
import { TagsSection } from '../clusters/TagsSection';
import { useWorkloadForm } from '../clusters/use-workload-form';
import {
  ClusterSelectField,
  ComputeConfiguration,
  NetworkingSection,
  TaskDefinitionFields,
} from '../clusters/WorkloadSections';
import { ecsPaths } from '../ecs-paths';
import { launchVolumeName, serviceVolumeWarning } from '../launch-volume/launch-volume-model';
import { LoadBalancingSection } from '../load-balancing/LoadBalancingSection';
import { useLoadBalancingForm } from '../load-balancing/use-load-balancing-form';
import { ServiceConnectSection } from '../service-connect/ServiceConnectSection';
import { useServiceConnectForm } from '../service-connect/use-service-connect-form';
import { ServiceDiscoverySection } from '../service-discovery/ServiceDiscoverySection';
import { isDiscoveryNameTaken } from '../service-discovery/service-discovery-model';
import { useServiceDiscoveryForm } from '../service-discovery/use-service-discovery-form';
import { DeploymentSection } from './DeploymentSection';
import {
  DEFAULT_DEPLOYMENT,
  hasDeploymentErrors,
  SERVICE_NAME_CONSTRAINT,
  toDeploymentInput,
  validateDeployment,
  validateServiceName,
  type DeploymentValues,
} from './service-form-model';

const NAME_TAKEN_CODE = 'ServiceAlreadyExistsException';

/**
 * Create service, built without a capture: a replica service on Fargate with a rolling
 * deployment. VPC Lattice and volumes are left out.
 */
export function CreateServicePage() {
  const { cluster = '' } = useParams();
  return (
    <RequireCluster clusterName={cluster}>
      <CreateServiceForm />
    </RequireCluster>
  );
}

function CreateServiceForm() {
  const { cluster: routeCluster = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createService = useCreateService();
  const workload = useWorkloadForm(routeCluster);
  const [serviceName, setServiceName] = useState('');
  const loadBalancing = useLoadBalancingForm({
    containers: workload.taskDefinition?.containerDefinitions ?? [],
    vpcId: workload.network.vpcId,
    subnetIds: workload.network.subnetIds ?? [],
    securityGroupIds: workload.network.securityGroupIds ?? [],
  });
  const serviceConnect = useServiceConnectForm({
    containers: workload.taskDefinition?.containerDefinitions ?? [],
    defaultNamespace: workload.defaultNamespace,
  });
  const serviceDiscovery = useServiceDiscoveryForm({
    containers: workload.taskDefinition?.containerDefinitions ?? [],
    serviceName,
    vpcId: workload.network.vpcId,
    refused: isDiscoveryNameTaken(createService.error)
      ? createService.variables?.input.serviceDiscovery
      : null,
  });
  const [deployment, setDeployment] = useState<DeploymentValues>(DEFAULT_DEPLOYMENT);
  const [autoScaling, setAutoScaling] = useState<AutoScalingValues>(DEFAULT_AUTO_SCALING);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const volumeName = launchVolumeName(workload.taskDefinition);
  const workloadErrors = workload.errors(hasSubmitted);
  const isNameTaken =
    createService.error?.code === NAME_TAKEN_CODE &&
    createService.variables?.cluster === workload.cluster &&
    createService.variables.input.serviceName === serviceName;
  const nameError = isNameTaken
    ? 'A service with this name already exists in the cluster.'
    : hasSubmitted
      ? validateServiceName(serviceName)
      : null;
  const deploymentErrors = hasSubmitted ? validateDeployment(deployment) : null;
  const autoScalingErrors = hasSubmitted
    ? validateAutoScaling(autoScaling, deployment.desiredCount)
    : NO_AUTO_SCALING_ERRORS;
  const tagErrors = hasSubmitted ? validateTags(tags) : [];

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (
      !workload.isValid() ||
      validateServiceName(serviceName) !== null ||
      hasDeploymentErrors(validateDeployment(deployment)) ||
      !loadBalancing.isValid() ||
      !serviceConnect.isValid() ||
      !serviceDiscovery.isValid() ||
      hasAutoScalingErrors(validateAutoScaling(autoScaling, deployment.desiredCount)) ||
      validateTags(tags).some((message) => message !== null)
    ) {
      return;
    }
    const cluster = workload.cluster;
    const input = {
      ...workload.toInput(),
      serviceName,
      desiredCount: Number(deployment.desiredCount),
      deployment: toDeploymentInput(deployment),
      loadBalancing: loadBalancing.toInput(),
      serviceConnect: serviceConnect.toInput(),
      serviceDiscovery: serviceDiscovery.toInput(),
      autoScaling: toAutoScalingInput(autoScaling),
      tags: toTagMap(tags),
    };
    createService.mutate(
      { cluster, input },
      {
        onSuccess: (service) => {
          notify({
            type: 'success',
            content: `Service ${service.serviceName} has been created successfully.`,
          });
          navigate(ecsPaths.service(cluster, service.serviceName));
        },
        onError: (error) => {
          if (error.code === NAME_TAKEN_CODE || isDiscoveryNameTaken(error)) {
            focusInvalidField(form);
          } else reportError(error, 'Failed to create service');
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create service" />}>
            Create service
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createService.isPending}
            onCancel={() => navigate(ecsPaths.cluster(routeCluster))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Service details" />}>
                Service details
              </Header>
            }
          >
            <SpaceBetween size="l">
              <TaskDefinitionFields
                choice={workload.choice}
                onChange={workload.setChoice}
                familyError={workloadErrors.family}
              />
              {volumeName !== null && (
                <Alert type="warning">{serviceVolumeWarning(volumeName)}</Alert>
              )}
              <FormField
                label="Service name"
                description="Assign a unique name for this service."
                constraintText={SERVICE_NAME_CONSTRAINT}
                errorText={nameError ?? undefined}
              >
                <Input
                  ariaLabel="Service name"
                  value={serviceName}
                  invalid={nameError !== null}
                  onChange={({ detail }) => setServiceName(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Environment" />}>
                Environment
              </Header>
            }
          >
            <SpaceBetween size="l">
              <ClusterSelectField value={workload.cluster} onChange={workload.setCluster} />
              <ComputeConfiguration
                values={workload.compute}
                errors={workloadErrors.compute}
                capacityProviders={workload.capacityProviders}
                onChange={workload.changeCompute}
              />
            </SpaceBetween>
          </Container>
          <DeploymentSection
            values={deployment}
            errors={deploymentErrors}
            onChange={(changes) => setDeployment((current) => ({ ...current, ...changes }))}
          />
          {workload.showsNetwork && (
            <NetworkingSection
              values={workload.network}
              onChange={workload.changeNetwork}
              subnetError={workloadErrors.subnets}
            />
          )}
          <ServiceConnectSection
            form={serviceConnect}
            errors={serviceConnect.errors(hasSubmitted)}
          />
          <ServiceDiscoverySection
            form={serviceDiscovery}
            errors={serviceDiscovery.errors(hasSubmitted)}
          />
          {workload.showsNetwork && (
            <LoadBalancingSection
              form={loadBalancing}
              errors={loadBalancing.errors(hasSubmitted)}
            />
          )}
          <AutoScalingSection
            values={autoScaling}
            errors={autoScalingErrors}
            onChange={(changes) => setAutoScaling((current) => ({ ...current, ...changes }))}
          />
          <TagsSection
            description="Tags help you to identify and organize your services."
            tags={tags}
            keyErrors={tagErrors}
            onChange={setTags}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
