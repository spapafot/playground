import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CONTAINER_PROTOCOLS } from './containers-format';
import type { ContainerProtocol } from './containers-types';
import {
  type ContainerDraft,
  type ContainerErrors,
  type DeploymentDraft,
  type DeploymentErrors,
  emptyContainerDraft,
  endpointPortOptions,
  removeContainer,
} from './deployment-form';

const NO_ENDPOINT = 'none';
const DEFAULT_PROTOCOL: ContainerProtocol = 'HTTP';

interface DeploymentFieldsProps {
  draft: DeploymentDraft;
  onChange: (draft: DeploymentDraft) => void;
  /** validateDeploymentDraft's answer, once the form was submitted. */
  errors: DeploymentErrors | null;
}

function entryLabel(container: ContainerDraft, index: number): string {
  return container.name.trim() || `Container entry ${index + 1}`;
}

interface ContainerEntryProps {
  container: ContainerDraft;
  index: number;
  errors: ContainerErrors | undefined;
  onChange: (container: ContainerDraft) => void;
  onRemove: (() => void) | null;
}

/** One container of the deployment (built without a capture). */
function ContainerEntry({ container, index, errors, onChange, onRemove }: ContainerEntryProps) {
  function update(changes: Partial<ContainerDraft>): void {
    onChange({ ...container, ...changes });
  }

  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            onRemove && (
              <Button onClick={onRemove} ariaLabel={`Remove ${entryLabel(container, index)}`}>
                Remove container entry
              </Button>
            )
          }
        >
          {`Container entry ${index + 1}`}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Container name"
          constraintText="1 to 53 lower-case letters, numbers and hyphens, unique in the deployment."
          errorText={errors?.name}
        >
          <Input
            value={container.name}
            placeholder="my-container"
            onChange={({ detail }) => update({ name: detail.value })}
          />
        </FormField>
        <FormField
          label="Image"
          description="An image from a public registry, for example nginx:latest."
          errorText={errors?.image}
        >
          <Input
            value={container.image}
            placeholder="nginx:latest"
            onChange={({ detail }) => update({ image: detail.value })}
          />
        </FormField>
        <FormField
          label="Launch command - optional"
          description="The command the container runs instead of the image's default. Quote the parts that hold spaces."
          errorText={errors?.command}
        >
          <Input
            value={container.command}
            placeholder='nginx -g "daemon off;"'
            onChange={({ detail }) => update({ command: detail.value })}
          />
        </FormField>
        <SpaceBetween size="xs">
          <Box variant="awsui-key-label">Environment variables - optional</Box>
          <AttributeEditor
            items={container.environment}
            addButtonText="Add environment variable"
            removeButtonText="Remove"
            empty="No environment variables."
            definition={[
              {
                label: 'Key',
                control: (variable, variableIndex) => (
                  <Input
                    value={variable.key}
                    placeholder="Enter key"
                    onChange={({ detail }) =>
                      update({
                        environment: container.environment.map((current, currentIndex) =>
                          currentIndex === variableIndex
                            ? { ...current, key: detail.value }
                            : current,
                        ),
                      })
                    }
                  />
                ),
                errorText: (_variable, variableIndex) => errors?.environmentKeys[variableIndex],
              },
              {
                label: 'Value',
                control: (variable, variableIndex) => (
                  <Input
                    value={variable.value}
                    placeholder="Enter value"
                    onChange={({ detail }) =>
                      update({
                        environment: container.environment.map((current, currentIndex) =>
                          currentIndex === variableIndex
                            ? { ...current, value: detail.value }
                            : current,
                        ),
                      })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              update({ environment: [...container.environment, { key: '', value: '' }] })
            }
            onRemoveButtonClick={({ detail }) =>
              update({
                environment: container.environment.filter(
                  (_variable, variableIndex) => variableIndex !== detail.itemIndex,
                ),
              })
            }
          />
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box variant="awsui-key-label">Open ports - optional</Box>
          <AttributeEditor
            items={container.ports}
            addButtonText="Add open port"
            removeButtonText="Remove"
            empty="No open ports."
            definition={[
              {
                label: 'Port',
                control: (port, portIndex) => (
                  <Input
                    value={port.port}
                    type="number"
                    inputMode="numeric"
                    placeholder="80"
                    onChange={({ detail }) =>
                      update({
                        ports: container.ports.map((current, currentIndex) =>
                          currentIndex === portIndex ? { ...current, port: detail.value } : current,
                        ),
                      })
                    }
                  />
                ),
                errorText: (_port, portIndex) => errors?.ports[portIndex],
              },
              {
                label: 'Protocol',
                control: (port, portIndex) => (
                  <Select
                    selectedOption={{ value: port.protocol, label: port.protocol }}
                    options={CONTAINER_PROTOCOLS.map((protocol) => ({
                      value: protocol,
                      label: protocol,
                    }))}
                    onChange={({ detail }) =>
                      update({
                        ports: container.ports.map((current, currentIndex) =>
                          currentIndex === portIndex
                            ? {
                                ...current,
                                protocol: (detail.selectedOption.value ??
                                  DEFAULT_PROTOCOL) as ContainerProtocol,
                              }
                            : current,
                        ),
                      })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              update({ ports: [...container.ports, { port: '', protocol: DEFAULT_PROTOCOL }] })
            }
            onRemoveButtonClick={({ detail }) =>
              update({
                ports: container.ports.filter((_port, portIndex) => portIndex !== detail.itemIndex),
              })
            }
          />
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

function PublicEndpointFields({ draft, onChange, errors }: DeploymentFieldsProps) {
  const endpointContainer =
    draft.endpointIndex === null ? undefined : draft.containers[draft.endpointIndex];
  const containerOptions = [
    { value: NO_ENDPOINT, label: 'None' },
    ...draft.containers.map((container, index) => ({
      value: String(index),
      label: entryLabel(container, index),
    })),
  ];
  const selectedContainer =
    containerOptions.find((option) => option.value === String(draft.endpointIndex)) ??
    containerOptions[0] ??
    null;
  const portOptions = endpointPortOptions(endpointContainer).map((port) => ({
    value: port,
    label: port,
  }));

  return (
    <Container
      header={
        <Header
          variant="h3"
          description="The container and port that serve your container service's public URL. Only HTTP and HTTPS ports can be the public endpoint."
        >
          Public endpoint
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Container">
          <Select
            selectedOption={selectedContainer}
            options={containerOptions}
            onChange={({ detail }) => {
              const value = detail.selectedOption.value ?? NO_ENDPOINT;
              const endpointIndex = value === NO_ENDPOINT ? null : Number(value);
              const firstPort =
                endpointIndex === null
                  ? ''
                  : (endpointPortOptions(draft.containers[endpointIndex])[0] ?? '');
              onChange({ ...draft, endpointIndex, endpointPort: firstPort });
            }}
          />
        </FormField>
        {endpointContainer && (
          <SpaceBetween size="l">
            <FormField label="Port" errorText={errors?.endpointPort}>
              <Select
                selectedOption={
                  portOptions.find((option) => option.value === draft.endpointPort) ?? null
                }
                options={portOptions}
                placeholder="Choose a port"
                empty="No HTTP or HTTPS ports are open on this container."
                onChange={({ detail }) =>
                  onChange({ ...draft, endpointPort: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
            <FormField
              label="Health check path"
              description="The path on the container that the health check requests."
              errorText={errors?.healthCheckPath}
            >
              <Input
                value={draft.healthCheckPath}
                onChange={({ detail }) => onChange({ ...draft, healthCheckPath: detail.value })}
              />
            </FormField>
            <FormField
              label="Success codes"
              constraintText="HTTP codes from 200 to 499: one code, several (200,202) or a range (200-299)."
              errorText={errors?.successCodes}
            >
              <Input
                value={draft.successCodes}
                onChange={({ detail }) => onChange({ ...draft, successCodes: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

/**
 * The deployment form (built without a capture): container entries with name, image, launch
 * command, environment variables and open ports, then the public endpoint and its health check.
 */
export function DeploymentFields({ draft, onChange, errors }: DeploymentFieldsProps) {
  function updateContainer(index: number, container: ContainerDraft): void {
    onChange({
      ...draft,
      containers: draft.containers.map((current, currentIndex) =>
        currentIndex === index ? container : current,
      ),
    });
  }

  return (
    <SpaceBetween size="l">
      {draft.containers.map((container, index) => (
        <ContainerEntry
          // Entries have no id of their own; the position is stable until one is removed
          key={index}
          container={container}
          index={index}
          errors={errors?.containers[index]}
          onChange={(changed) => updateContainer(index, changed)}
          onRemove={
            draft.containers.length > 1 ? () => onChange(removeContainer(draft, index)) : null
          }
        />
      ))}
      <Box>
        <Button
          iconName="add-plus"
          onClick={() =>
            onChange({ ...draft, containers: [...draft.containers, emptyContainerDraft()] })
          }
        >
          Add container entry
        </Button>
      </Box>
      <PublicEndpointFields draft={draft} onChange={onChange} errors={errors} />
    </SpaceBetween>
  );
}
