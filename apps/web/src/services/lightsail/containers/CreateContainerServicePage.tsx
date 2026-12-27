import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useHealth } from '../../../api/queries';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { LocationSection } from '../components/LocationSection';
import { lightsailPaths } from '../lightsail-paths';
import { useContainerPowers, useRegion } from '../lightsail-queries';
import { CapacityFields } from './CapacityFields';
import { formatCapacity, formatMonthlyCost } from './containers-format';
import { useContainerServices, useCreateContainerService } from './containers-queries';
import type { ContainerPowerName } from './containers-types';
import {
  defaultPowerName,
  nextServiceName,
  serviceNameError,
} from './create-container-service-form';
import { DeploymentFields } from './DeploymentFields';
import {
  type DeploymentDraft,
  newDeploymentDraft,
  toDeploymentInput,
  validateDeploymentDraft,
} from './deployment-form';
import { useSubmitOnce } from '../components/use-submit-once';

const CAPACITY_TITLE = 'Choose your container service capacity';
const DEPLOYMENT_TITLE = 'Set up your first deployment';
const DEFAULT_EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';

/**
 * "Create a container service" (captured; the console's older library becomes Cloudscape). The
 * deployment fields behind "Set up deployment" were built without a capture.
 */
export function CreateContainerServicePage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-container-service');
  const powers = useContainerPowers();
  const region = useRegion();
  const health = useHealth();
  const services = useContainerServices();
  const createService = useCreateContainerService();
  const submitOnce = useSubmitOnce(createService);

  const [power, setPower] = useState<ContainerPowerName | null>(null);
  const [scale, setScale] = useState(1);
  const [deployment, setDeployment] = useState<DeploymentDraft | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);

  const existingNames = (services.data ?? []).map((service) => service.name);
  const effectiveName = name ?? nextServiceName(existingNames);
  const effectivePower = power ?? defaultPowerName(powers.data ?? []);
  const selectedPower = powers.data?.find((candidate) => candidate.name === effectivePower);
  const nameError = serviceNameError(effectiveName.trim(), existingNames);
  const deploymentErrors = deployment ? validateDeploymentDraft(deployment) : null;
  const emulatorEndpoint = health.data?.endpoint ?? DEFAULT_EMULATOR_ENDPOINT;
  const regionName = region.data?.name ?? 'us-east-1';

  // No <form> element: the deployment fields have buttons that would submit it
  function submit(): void {
    setSubmitted(true);
    if (nameError || deploymentErrors) return;
    const serviceName = effectiveName.trim();
    submitOnce(
      {
        serviceName,
        power: effectivePower,
        scale,
        tags: [],
        ...(deployment ? { deployment: toDeploymentInput(deployment) } : {}),
      },
      {
        onSuccess: () => {
          flash.reportSuccess(`Created the container service ${serviceName}.`);
          navigate(lightsailPaths.containerService(serviceName));
        },
        onError: (error) =>
          flash.reportFailure(error, `Failed to create the container service ${serviceName}`),
      },
    );
  }

  function renderContent() {
    if (powers.error) {
      return (
        <ResourceErrorAlert
          error={powers.error}
          resourceLabel="the container service powers"
          onRetry={() => void powers.refetch()}
        />
      );
    }
    if (!powers.data) return <LoadingState text="Loading container service options" />;

    return (
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createService.isPending} onClick={submit}>
              Create container service
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection title="Container service location" resourceLabel="container service" />
          <Container
            header={
              <Header
                variant="h2"
                description="The power specifies the memory, vCPUs, and base cost of each node in your container service. The scale specifies the number of compute nodes in your container service."
                info={<InfoLink topic={CAPACITY_TITLE} />}
              >
                {CAPACITY_TITLE}
              </Header>
            }
          >
            <SpaceBetween size="l">
              <CapacityFields
                powers={powers.data}
                power={effectivePower}
                onPowerChange={setPower}
                scale={scale}
                onScaleChange={setScale}
              />
              {selectedPower && (
                <Box variant="p">
                  {`Your container service will cost ${formatMonthlyCost(selectedPower.price, scale)} per month.`}
                </Box>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="A deployment specifies the containers you want to launch on your container service, and their configuration."
                info={<InfoLink topic={DEPLOYMENT_TITLE} />}
                actions={
                  deployment && (
                    <Button onClick={() => setDeployment(null)}>Remove deployment</Button>
                  )
                }
              >
                {DEPLOYMENT_TITLE}
              </Header>
            }
          >
            {deployment ? (
              <DeploymentFields
                draft={deployment}
                onChange={setDeployment}
                errors={isSubmitted ? deploymentErrors : null}
              />
            ) : (
              <Link variant="primary" onFollow={() => setDeployment(newDeploymentDraft())}>
                Set up deployment
              </Link>
            )}
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The name of your container service must be unique within each AWS Region in your Lightsail account. It must also be lower-case, and DNS-compliant."
              >
                Identify your service
              </Header>
            }
          >
            <SpaceBetween size="m">
              <FormField
                label="Container service name"
                constraintText="1 to 63 lower-case letters, numbers and hyphens, starting and ending with a letter or number."
                errorText={isSubmitted ? nameError : undefined}
              >
                <Input value={effectiveName} onChange={({ detail }) => setName(detail.value)} />
              </FormField>
              <SpaceBetween size="xxs">
                <Box variant="p">
                  The emulator serves your container service at its own URL once it is created:
                </Box>
                <Box variant="code">
                  {`${emulatorEndpoint}/lightsail-container-service/${regionName}/${effectiveName.trim() || '<name>'}/<id>`}
                </Box>
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Summary</Header>}>
            <SpaceBetween size="s">
              {selectedPower && (
                <Box variant="p">
                  {`Your container service will cost ${formatMonthlyCost(selectedPower.price, scale)} per month.`}
                </Box>
              )}
              <Box variant="p">Your container service configuration:</Box>
              <StatusIndicator type="success">
                {formatCapacity(effectivePower, scale, selectedPower)}
              </StatusIndicator>
              <Alert type="warning">
                It might take a few minutes for your container service to be available for use.
              </Alert>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A container service is a compute resource to which you can deploy containers."
        >
          Create a container service
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
