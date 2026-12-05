import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateResource, useRestResources } from '../apigateway-queries';
import type { RestResource } from '../apigateway-types';
import {
  buildResourceTree,
  childPath,
  PROXY_RESOURCE_NAME,
  validateResourceName,
} from './rest-api-model';

interface CreateResourceFormProps {
  apiId: string;
  resources: RestResource[];
  initialParentId: string;
}

function CreateResourceForm({ apiId, resources, initialParentId }: CreateResourceFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createResource = useCreateResource(apiId);
  const [isProxy, setIsProxy] = useState(false);
  const [parentId, setParentId] = useState(initialParentId);
  const [name, setName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const parent = resources.find((resource) => resource.id === parentId);
  const nameError = hasSubmitted ? validateResourceName(name, isProxy) : undefined;
  const parentOptions = buildResourceTree(resources).map(({ resource }) => ({
    value: resource.id,
    label: resource.path,
  }));

  function toggleProxy(checked: boolean): void {
    setIsProxy(checked);
    if (checked && !name.trim()) setName(PROXY_RESOURCE_NAME);
    if (!checked && name === PROXY_RESOURCE_NAME) setName('');
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!parent || validateResourceName(name, isProxy)) return;
    const pathPart = name.trim();
    createResource.mutate(
      { parentId: parent.id, pathPart },
      {
        onSuccess: (created) => {
          notify({
            type: 'success',
            content: `Resource ${childPath(parent.path, pathPart)} created successfully.`,
          });
          navigate(apigatewayPaths.restResource(apiId, created.id));
        },
        onError: (error) => reportError(error, 'Failed to create resource'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create resource</Header>}
        actions={
          <FormActions
            submitLabel="Create resource"
            isSubmitting={createResource.isPending}
            onCancel={() => navigate(apigatewayPaths.restResource(apiId, initialParentId))}
          />
        }
      >
        <Container header={<Header variant="h2">Resource details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Proxy resource"
              info={<InfoLink topic="Proxy resource" />}
              description="Proxy resources handle requests to all sub-resources. To create a proxy resource use a path parameter that ends with a plus sign, for example {proxy+}."
            >
              <Toggle
                checked={isProxy}
                ariaLabel="Proxy resource"
                onChange={({ detail }) => toggleProxy(detail.checked)}
              />
            </FormField>
            <SpaceBetween direction="horizontal" size="l">
              <FormField label="Resource path">
                <Select
                  selectedOption={parent ? { value: parent.id, label: parent.path } : null}
                  options={parentOptions}
                  ariaLabel="Resource path"
                  onChange={({ detail }) => setParentId(detail.selectedOption.value ?? parentId)}
                />
              </FormField>
              <FormField
                label="Resource name"
                errorText={nameError}
                constraintText="Use letters, numbers and -._~, or a path parameter in braces such as {id}."
              >
                <Input
                  value={name}
                  placeholder="my-resource"
                  ariaLabel="Resource name"
                  ariaRequired
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture, from the console's Create resource page. */
export function CreateResourcePage() {
  const { apiId = '', resourceId = '' } = useParams();
  const { data: resources, error, isPending, refetch } = useRestResources(apiId);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="resources" onRetry={() => void refetch()} />
    );
  }
  if (isPending) {
    return <LoadingState text="Loading resources" />;
  }
  return <CreateResourceForm apiId={apiId} resources={resources} initialParentId={resourceId} />;
}
