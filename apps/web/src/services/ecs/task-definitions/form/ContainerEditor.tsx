import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../../components/InfoLink';
import { ContainerOptionalSections } from './ContainerOptionalSections';
import { errorAt, FormSection, hasErrorUnder } from './form-section';
import {
  NAME_CONSTRAINT,
  type ContainerDraft,
  type FormErrors,
  type PortMappingDraft,
} from './task-definition-form-model';

const NAME_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, s: 5 } },
  { colspan: { default: 12, s: 2 } },
];
const IMAGE_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, s: 7 } },
  { colspan: { default: 12, s: 3 } },
];
const ESSENTIAL_YES = { value: 'yes', label: 'Yes' };
const ESSENTIAL_NO = { value: 'no', label: 'No' };
const PROTOCOL_OPTIONS = [
  { value: 'tcp', label: 'TCP' },
  { value: 'udp', label: 'UDP' },
];
const APP_PROTOCOL_OPTIONS = [
  { value: 'http', label: 'HTTP' },
  { value: 'http2', label: 'HTTP2' },
  { value: 'grpc', label: 'GRPC' },
];

export interface ContainerEditorProps {
  container: ContainerDraft;
  index: number;
  /** Every container's name, for the startup dependencies. */
  containerNames: string[];
  errors: FormErrors;
  canRemove: boolean;
  onChange: (changes: Partial<ContainerDraft>) => void;
  onRemove: () => void;
  onBrowseImages: () => void;
}

/** "Container - <n>", one expandable container per container definition, as captured. */
export function ContainerEditor({
  container,
  index,
  containerNames,
  errors,
  canRemove,
  onChange,
  onRemove,
  onBrowseImages,
}: ContainerEditorProps) {
  const path = `containers.${index}`;
  const title = `Container - ${index + 1}`;

  function changePort(portIndex: number, changes: Partial<PortMappingDraft>): void {
    onChange({
      portMappings: container.portMappings.map((mapping, mappingIndex) =>
        mappingIndex === portIndex ? { ...mapping, ...changes } : mapping,
      ),
    });
  }

  return (
    <FormSection
      variant="container"
      header={title}
      info={<InfoLink topic="Container" />}
      defaultExpanded
      hasError={hasErrorUnder(errors, path)}
      actions={
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          {container.essential && <Badge>Essential container</Badge>}
          <Button
            formAction="none"
            ariaLabel={`Remove container - ${index + 1}`}
            disabled={!canRemove}
            onClick={onRemove}
          >
            Remove
          </Button>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Container details"
          description="Specify a name, container image, and whether the container should be marked as essential. Each task definition must have at least one essential container."
          stretch
        >
          <SpaceBetween size="m">
            <Grid gridDefinition={NAME_GRID}>
              <FormField
                label="Name"
                constraintText={NAME_CONSTRAINT}
                errorText={errorAt(errors, `${path}.name`)}
              >
                <Input
                  value={container.name}
                  placeholder="wordpress"
                  ariaLabel={`${title} name`}
                  invalid={errorAt(errors, `${path}.name`) !== undefined}
                  onChange={({ detail }) => onChange({ name: detail.value })}
                />
              </FormField>
              <FormField label="Essential container">
                <Select
                  selectedOption={container.essential ? ESSENTIAL_YES : ESSENTIAL_NO}
                  options={[ESSENTIAL_YES, ESSENTIAL_NO]}
                  ariaLabel={`${title} essential container`}
                  onChange={({ detail }) =>
                    onChange({ essential: detail.selectedOption.value === 'yes' })
                  }
                />
              </FormField>
            </Grid>
            <Grid gridDefinition={IMAGE_GRID}>
              <FormField
                label="Image URI"
                constraintText="Up to 255 letters (uppercase and lowercase), numbers, hyphens, underscores, colons, periods, forward slashes, and number signs are allowed."
                errorText={errorAt(errors, `${path}.image`)}
              >
                <Input
                  value={container.image}
                  placeholder="repository-uri/image:tag"
                  ariaLabel={`${title} image URI`}
                  invalid={errorAt(errors, `${path}.image`) !== undefined}
                  onChange={({ detail }) => onChange({ image: detail.value })}
                />
              </FormField>
              <FormField label={<span aria-hidden="true">&nbsp;</span>}>
                <Button formAction="none" onClick={onBrowseImages}>
                  Browse ECR images
                </Button>
              </FormField>
            </Grid>
          </SpaceBetween>
        </FormField>
        <FormField
          label="Private registry"
          info={<InfoLink topic="Private registry" />}
          description="Store credentials in Secrets Manager, and then use the credentials to reference images in private registries."
          errorText={errorAt(errors, `${path}.credentialsParameter`)}
          stretch
        >
          <SpaceBetween size="s">
            <Toggle
              checked={container.privateRegistry}
              onChange={({ detail }) => onChange({ privateRegistry: detail.checked })}
            >
              Private registry authentication
            </Toggle>
            {container.privateRegistry && (
              <FormField label="Secrets Manager ARN or name">
                <Input
                  value={container.credentialsParameter}
                  placeholder="arn:aws:secretsmanager:region:account-id:secret:name"
                  onChange={({ detail }) => onChange({ credentialsParameter: detail.value })}
                />
              </FormField>
            )}
          </SpaceBetween>
        </FormField>
        <FormField
          label="Port mappings"
          info={<InfoLink topic="Port mappings" />}
          description="Add port mappings to allow the container to access ports on the host to send or receive traffic. For port name, a default will be assigned if left blank."
          stretch
        >
          <AttributeEditor
            items={container.portMappings}
            addButtonText="Add port mapping"
            removeButtonText="Remove"
            removeButtonAriaLabel={(mapping) =>
              `Remove port mapping with port name ${mapping.name}`
            }
            empty=""
            definition={[
              {
                label: 'Container port',
                control: (mapping, portIndex) => (
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={mapping.containerPort}
                    placeholder="80"
                    ariaLabel="Container port"
                    onChange={({ detail }) =>
                      changePort(portIndex, { containerPort: detail.value })
                    }
                  />
                ),
                errorText: (_mapping, portIndex) =>
                  errorAt(errors, `${path}.portMappings.${portIndex}`),
              },
              {
                label: 'Protocol',
                control: (mapping, portIndex) => (
                  <Select
                    selectedOption={
                      PROTOCOL_OPTIONS.find((option) => option.value === mapping.protocol) ?? null
                    }
                    options={PROTOCOL_OPTIONS}
                    ariaLabel="Protocol"
                    onChange={({ detail }) =>
                      changePort(portIndex, { protocol: detail.selectedOption.value ?? 'tcp' })
                    }
                  />
                ),
              },
              {
                label: 'Port name',
                control: (mapping, portIndex) => (
                  <Input
                    value={mapping.name}
                    // Captured: the generic placeholder; an empty name gets defaultPortName on create
                    placeholder="container-port-protocol"
                    ariaLabel="Port name"
                    onChange={({ detail }) => changePort(portIndex, { name: detail.value })}
                  />
                ),
              },
              {
                label: 'App protocol',
                control: (mapping, portIndex) => (
                  <Select
                    disabled={mapping.protocol !== 'tcp'}
                    selectedOption={
                      APP_PROTOCOL_OPTIONS.find((option) => option.value === mapping.appProtocol) ??
                      null
                    }
                    options={APP_PROTOCOL_OPTIONS}
                    placeholder="-"
                    ariaLabel="App protocol"
                    onChange={({ detail }) =>
                      changePort(portIndex, { appProtocol: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              onChange({
                portMappings: [
                  ...container.portMappings,
                  { containerPort: '', protocol: 'tcp', name: '', appProtocol: 'http' },
                ],
              })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({
                portMappings: container.portMappings.filter(
                  (_mapping, mappingIndex) => mappingIndex !== detail.itemIndex,
                ),
              })
            }
          />
        </FormField>
        <FormField
          label="Read only root file system"
          info={<InfoLink topic="Read only root file system" />}
          description="When this parameter is turned on, the container is given read-only access to its root file system."
        >
          <Checkbox
            checked={container.readonlyRootFilesystem}
            onChange={({ detail }) => onChange({ readonlyRootFilesystem: detail.checked })}
          >
            Read only
          </Checkbox>
        </FormField>
        <FormField
          label={
            <>
              Resource allocation limits - <i>conditional</i>
            </>
          }
          info={<InfoLink topic="Resource allocation limits" />}
          description="Container-level CPU, GPU, and memory limits are different from task-level values. They define how much resources are allocated for the container. If container attempts to exceed the memory specified in hard limit, the container is terminated."
          stretch
        >
          <ColumnLayout columns={3}>
            <FormField
              label="CPU"
              constraintText="in vCPU"
              errorText={errorAt(errors, `${path}.cpu`)}
            >
              <Input
                type="number"
                value={container.cpu}
                placeholder="1"
                ariaLabel={`${title} CPU`}
                onChange={({ detail }) => onChange({ cpu: detail.value })}
              />
            </FormField>
            <FormField
              label="Memory hard limit"
              constraintText="in GB"
              errorText={errorAt(errors, `${path}.memoryHardLimit`)}
            >
              <Input
                type="number"
                value={container.memoryHardLimit}
                placeholder="3"
                ariaLabel={`${title} memory hard limit`}
                onChange={({ detail }) => onChange({ memoryHardLimit: detail.value })}
              />
            </FormField>
            <FormField
              label="Memory soft limit"
              constraintText="in GB"
              errorText={errorAt(errors, `${path}.memorySoftLimit`)}
            >
              <Input
                type="number"
                value={container.memorySoftLimit}
                placeholder="1"
                ariaLabel={`${title} memory soft limit`}
                onChange={({ detail }) => onChange({ memorySoftLimit: detail.value })}
              />
            </FormField>
          </ColumnLayout>
        </FormField>
        <ContainerOptionalSections
          container={container}
          path={path}
          containerNames={containerNames}
          errors={errors}
          onChange={onChange}
        />
      </SpaceBetween>
    </FormSection>
  );
}
