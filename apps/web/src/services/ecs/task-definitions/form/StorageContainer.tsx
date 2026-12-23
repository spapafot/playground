import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import {
  BIND_MOUNT_LABEL,
  formatVolumeType,
  LAUNCH_VOLUME_LABEL,
} from '../task-definitions-format';
import { errorAt, FormSection, hasErrorUnder, qualified } from './form-section';
import type {
  FormErrors,
  MountPointDraft,
  TaskDefinitionFormValues,
  VolumeDraft,
  VolumeFromDraft,
} from './task-definition-form-model';

const AMOUNT_GRID: GridProps.ElementDefinition[] = [{ colspan: { default: 12, s: 4 } }];

const VOLUME_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: BIND_MOUNT_LABEL, label: BIND_MOUNT_LABEL },
  {
    value: LAUNCH_VOLUME_LABEL,
    label: LAUNCH_VOLUME_LABEL,
    description: 'Run task creates an EBS volume for each task.',
  },
];

interface StorageContainerProps {
  values: TaskDefinitionFormValues;
  errors: FormErrors;
  onChange: (changes: Partial<TaskDefinitionFormValues>) => void;
}

function options(names: string[]) {
  return names.filter((name) => name !== '').map((name) => ({ value: name, label: name }));
}

function selected(name: string) {
  return name ? { value: name, label: name } : null;
}

/** "Storage - optional": ephemeral storage, volumes and volumes from other containers. */
export function StorageContainer({ values, errors, onChange }: StorageContainerProps) {
  const containerNames = values.containers.map((container) => container.name.trim());
  const volumeNames = values.volumes.map((volume) => volume.name.trim());

  function changeVolume(index: number, changes: Partial<VolumeDraft>): void {
    onChange({
      volumes: values.volumes.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  function changeMountPoint(index: number, changes: Partial<MountPointDraft>): void {
    onChange({
      mountPoints: values.mountPoints.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  function changeVolumeFrom(index: number, changes: Partial<VolumeFromDraft>): void {
    onChange({
      volumesFrom: values.volumesFrom.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  return (
    <FormSection
      variant="container"
      header={qualified('Storage', 'optional')}
      defaultExpanded
      hasError={['ephemeralStorage', 'volumes', 'mountPoints', 'volumesFrom'].some((prefix) =>
        hasErrorUnder(errors, prefix),
      )}
    >
      <SpaceBetween size="l">
        <FormField
          label="Ephemeral storage"
          info={<InfoLink topic="Ephemeral storage" />}
          description="The amount of ephemeral storage, in GiB, to allocate for the task. By default, your tasks hosted on AWS Fargate receive a minimum of 20 GiB of ephemeral storage."
          stretch
        >
          <Grid gridDefinition={AMOUNT_GRID}>
            <FormField
              label="Amount"
              constraintText="To specify a custom amount of ephemeral storage, specify a value between 21 GiB up to a maximum of 200 GiB."
              errorText={errorAt(errors, 'ephemeralStorage')}
            >
              <Input
                type="number"
                value={values.ephemeralStorage}
                placeholder="21"
                ariaLabel="Ephemeral storage amount"
                onChange={({ detail }) => onChange({ ephemeralStorage: detail.value })}
              />
            </FormField>
          </Grid>
        </FormField>
        <FormField
          label="Volumes"
          info={<InfoLink topic="Volumes" />}
          description="Add one or more data volumes for your task to provide additional storage for the containers in the task. For each data volume, you must add a mount point to specify where to mount the data volume in the container."
          stretch
        >
          <SpaceBetween size="m">
            <AttributeEditor
              items={values.volumes}
              addButtonText="Add volume"
              removeButtonText="Remove"
              empty=""
              definition={[
                {
                  label: 'Volume name',
                  control: (volume, index) => (
                    <Input
                      value={volume.name}
                      ariaLabel="Volume name"
                      onChange={({ detail }) => changeVolume(index, { name: detail.value })}
                    />
                  ),
                  errorText: (_volume, index) => errorAt(errors, `volumes.${index}`),
                },
                {
                  label: 'Volume type',
                  control: (volume, index) => {
                    const type = formatVolumeType(volume.base);
                    return (
                      <Select
                        // The other types of a revision (EFS, for example) are kept as they are
                        disabled={!VOLUME_TYPE_OPTIONS.some(({ value }) => value === type)}
                        selectedOption={{ value: type, label: type }}
                        options={VOLUME_TYPE_OPTIONS}
                        ariaLabel="Volume type"
                        onChange={({ detail }) =>
                          changeVolume(index, {
                            base:
                              detail.selectedOption.value === LAUNCH_VOLUME_LABEL
                                ? { configuredAtLaunch: true }
                                : {},
                          })
                        }
                      />
                    );
                  },
                },
              ]}
              onAddButtonClick={() =>
                onChange({ volumes: [...values.volumes, { name: '', base: {} }] })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  volumes: values.volumes.filter((_row, index) => index !== detail.itemIndex),
                })
              }
            />
            {values.volumes.length > 0 && (
              <FormField label="Container mount points" stretch>
                <AttributeEditor
                  items={values.mountPoints}
                  addButtonText="Add mount point"
                  removeButtonText="Remove"
                  empty=""
                  definition={[
                    {
                      label: 'Container',
                      control: (row, index) => (
                        <Select
                          selectedOption={selected(row.containerName)}
                          options={options(containerNames)}
                          placeholder="Choose a container"
                          ariaLabel="Mount point container"
                          onChange={({ detail }) =>
                            changeMountPoint(index, {
                              containerName: detail.selectedOption.value ?? '',
                            })
                          }
                        />
                      ),
                      errorText: (_row, index) => errorAt(errors, `mountPoints.${index}`),
                    },
                    {
                      label: 'Source volume',
                      control: (row, index) => (
                        <Select
                          selectedOption={selected(row.sourceVolume)}
                          options={options(volumeNames)}
                          placeholder="Choose a volume"
                          ariaLabel="Mount point source volume"
                          onChange={({ detail }) =>
                            changeMountPoint(index, {
                              sourceVolume: detail.selectedOption.value ?? '',
                            })
                          }
                        />
                      ),
                    },
                    {
                      label: 'Container path',
                      control: (row, index) => (
                        <Input
                          value={row.containerPath}
                          placeholder="/data"
                          ariaLabel="Mount point container path"
                          onChange={({ detail }) =>
                            changeMountPoint(index, { containerPath: detail.value })
                          }
                        />
                      ),
                    },
                    {
                      label: 'Read only',
                      control: (row, index) => (
                        <Checkbox
                          checked={row.readOnly}
                          ariaLabel="Mount point read only"
                          onChange={({ detail }) =>
                            changeMountPoint(index, { readOnly: detail.checked })
                          }
                        />
                      ),
                    },
                  ]}
                  onAddButtonClick={() =>
                    onChange({
                      mountPoints: [
                        ...values.mountPoints,
                        { containerName: '', sourceVolume: '', containerPath: '', readOnly: false },
                      ],
                    })
                  }
                  onRemoveButtonClick={({ detail }) =>
                    onChange({
                      mountPoints: values.mountPoints.filter(
                        (_row, index) => index !== detail.itemIndex,
                      ),
                    })
                  }
                />
              </FormField>
            )}
          </SpaceBetween>
        </FormField>
        <FormField
          label="Volumes from"
          info={<InfoLink topic="Volumes from" />}
          description="Mount data volumes from another container."
          stretch
        >
          <AttributeEditor
            items={values.volumesFrom}
            addButtonText="Add volume from"
            removeButtonText="Remove"
            empty=""
            definition={[
              {
                label: 'Container',
                control: (row, index) => (
                  <Select
                    selectedOption={selected(row.containerName)}
                    options={options(containerNames)}
                    placeholder="Choose a container"
                    ariaLabel="Volumes from container"
                    onChange={({ detail }) =>
                      changeVolumeFrom(index, { containerName: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
                errorText: (_row, index) => errorAt(errors, `volumesFrom.${index}`),
              },
              {
                label: 'Source container',
                control: (row, index) => (
                  <Select
                    selectedOption={selected(row.sourceContainer)}
                    options={options(containerNames)}
                    placeholder="Choose a container"
                    ariaLabel="Volumes from source container"
                    onChange={({ detail }) =>
                      changeVolumeFrom(index, {
                        sourceContainer: detail.selectedOption.value ?? '',
                      })
                    }
                  />
                ),
              },
              {
                label: 'Read only',
                control: (row, index) => (
                  <Checkbox
                    checked={row.readOnly}
                    ariaLabel="Volumes from read only"
                    onChange={({ detail }) => changeVolumeFrom(index, { readOnly: detail.checked })}
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              onChange({
                volumesFrom: [
                  ...values.volumesFrom,
                  { containerName: '', sourceContainer: '', readOnly: false },
                ],
              })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({
                volumesFrom: values.volumesFrom.filter((_row, index) => index !== detail.itemIndex),
              })
            }
          />
        </FormField>
      </SpaceBetween>
    </FormSection>
  );
}
