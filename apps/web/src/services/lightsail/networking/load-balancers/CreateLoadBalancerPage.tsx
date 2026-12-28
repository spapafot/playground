import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { InfoLink } from '../../../../components/InfoLink';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { type TagDraft, validateTags } from '../../../../utils/tags';
import { firstFreeName } from '../../../../utils/first-free-name';
import { LightsailTagsField } from '../../components/LightsailTagsField';
import { LocationSection } from '../../components/LocationSection';
import { toTagInputs } from '../../components/lightsail-tags';
import { resourceNameError } from '../../instances/create/create-instance-model';
import { lightsailPaths } from '../../lightsail-paths';
import {
  DEFAULT_LOAD_BALANCER_PREFIX,
  healthCheckPathError,
  parsePort,
  portError,
} from '../networking-format';
import { useCreateLoadBalancer, useLoadBalancers } from '../networking-queries';
import { useSubmitOnce } from '../../components/use-submit-once';

const TITLE = 'Create a load balancer';
const CONFIGURE_TITLE = 'Configure your load balancer';
const DEFAULT_HEALTH_CHECK_PATH = '/';
const DEFAULT_INSTANCE_PORT = '80';

/**
 * "Create a load balancer" (built without a capture): the Region-wide location, the health
 * check path and instance port, the name and tags. The console's form was not opened.
 */
export function CreateLoadBalancerPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-load-balancer');
  const loadBalancers = useLoadBalancers();
  const createLoadBalancer = useCreateLoadBalancer();
  const submitOnce = useSubmitOnce(createLoadBalancer);
  const [healthCheckPath, setHealthCheckPath] = useState(DEFAULT_HEALTH_CHECK_PATH);
  const [instancePort, setInstancePort] = useState(DEFAULT_INSTANCE_PORT);
  const [editedName, setEditedName] = useState<string | null>(null);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setSubmitted] = useState(false);

  const existingNames = (loadBalancers.data ?? []).map((loadBalancer) => loadBalancer.name);
  const loadBalancerName = editedName ?? firstFreeName(DEFAULT_LOAD_BALANCER_PREFIX, existingNames);
  const trimmedName = loadBalancerName.trim();
  const nameError =
    resourceNameError(loadBalancerName, 'Enter a load balancer name.') ??
    (existingNames.includes(trimmedName)
      ? `A load balancer named ${trimmedName} already exists.`
      : null);
  const pathError = healthCheckPathError(healthCheckPath);
  const instancePortError = portError(instancePort);
  const tagErrors = validateTags(tags);

  function submit(): void {
    setSubmitted(true);
    const port = parsePort(instancePort);
    if (nameError || pathError || port === null || tagErrors.some(Boolean)) return;
    submitOnce(
      {
        loadBalancerName: trimmedName,
        instancePort: port,
        healthCheckPath,
        tags: toTagInputs(tags),
      },
      {
        onSuccess: (loadBalancer) => {
          flash.reportSuccess(`Created the load balancer ${loadBalancer.name}.`);
          navigate(lightsailPaths.loadBalancer(loadBalancer.name));
        },
        onError: (error) =>
          flash.reportFailure(error, `Failed to create the load balancer ${trimmedName}`),
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A load balancer adds redundancy and increases capacity by distributing traffic to multiple instances. It serves HTTP on port 80; attach a certificate later to serve HTTPS."
        >
          {TITLE}
        </Header>
      }
    >
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createLoadBalancer.isPending} onClick={submit}>
              Create load balancer
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection title="Load balancer location" resourceLabel="load balancer" />
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic={CONFIGURE_TITLE} />}>
                {CONFIGURE_TITLE}
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Health check path"
                description="The load balancer checks this path on each target instance to decide where to send traffic. You can change it later."
                constraintText="Starts with /, for example / or /health. The emulator runs no health checks."
                errorText={isSubmitted ? pathError : null}
              >
                <Input
                  value={healthCheckPath}
                  onChange={({ detail }) => setHealthCheckPath(detail.value)}
                  ariaLabel="Health check path"
                />
              </FormField>
              <FormField
                label="Instance port"
                description="The port the target instances listen on. The load balancer forwards traffic to it."
                errorText={isSubmitted ? instancePortError : null}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={instancePort}
                  onChange={({ detail }) => setInstancePort(detail.value)}
                  ariaLabel="Instance port"
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" description="Your Lightsail resources must have unique names.">
                Identify your load balancer
              </Header>
            }
          >
            <FormField
              label="Load balancer name"
              constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
              errorText={isSubmitted ? nameError : null}
            >
              <Input
                value={loadBalancerName}
                onChange={({ detail }) => setEditedName(detail.value)}
                ariaLabel="Load balancer name"
              />
            </FormField>
          </Container>
          <LightsailTagsField
            tags={tags}
            onChange={setTags}
            keyErrors={isSubmitted ? tagErrors : undefined}
          />
        </SpaceBetween>
      </Form>
    </ContentLayout>
  );
}
