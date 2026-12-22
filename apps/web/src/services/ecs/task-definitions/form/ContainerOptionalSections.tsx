import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { BulkEditEnvironmentModal } from './BulkEditEnvironmentModal';
import { errorAt, FormSection, hasErrorUnder, qualified } from './form-section';
import {
  FIXED_LOG_OPTION_KEYS,
  MAX_ENVIRONMENT_FILES,
  type ContainerDraft,
  type FormErrors,
  type HealthCheckDraft,
  type ValueType,
} from './task-definition-form-model';

const PLAIN_VALUE_OPTION = { value: 'value', label: 'Value' };
const VALUE_TYPE_OPTIONS = [PLAIN_VALUE_OPTION, { value: 'valueFrom', label: 'ValueFrom' }];
const DEPENDENCY_CONDITIONS = ['START', 'COMPLETE', 'SUCCESS', 'HEALTHY'];
const ULIMIT_NAMES = [
  'core',
  'cpu',
  'data',
  'fsize',
  'locks',
  'memlock',
  'msgqueue',
  'nice',
  'nofile',
  'nproc',
  'rss',
  'rtprio',
  'rttime',
  'sigpending',
  'stack',
];
const CLOUDWATCH_PRICING_URL = 'https://aws.amazon.com/cloudwatch/pricing/';
const DOCKER_RUN_REFERENCE_URL = 'https://docs.docker.com/reference/cli/docker/container/run/';

interface ContainerOptionalSectionsProps {
  container: ContainerDraft;
  path: string;
  containerNames: string[];
  errors: FormErrors;
  onChange: (changes: Partial<ContainerDraft>) => void;
}

function valueTypeOption(valueType: ValueType) {
  return VALUE_TYPE_OPTIONS.find((option) => option.value === valueType) ?? PLAIN_VALUE_OPTION;
}

/** Replaces one row of a list field. */
function replaceAt<Item>(items: Item[], index: number, changes: Partial<Item>): Item[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...changes } : item));
}

function removeAt<Item>(items: Item[], index: number): Item[] {
  return items.filter((_item, itemIndex) => itemIndex !== index);
}

export function ContainerOptionalSections({
  container,
  path,
  containerNames,
  errors,
  onChange,
}: ContainerOptionalSectionsProps) {
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const otherContainers = containerNames.filter((name) => name !== '' && name !== container.name);
  const remainingFiles = MAX_ENVIRONMENT_FILES - container.environmentFiles.length;

  function changeHealthCheck(changes: Partial<HealthCheckDraft>): void {
    onChange({ healthCheck: { ...container.healthCheck, ...changes } });
  }

  return (
    <SpaceBetween size="s">
      <FormSection
        header={qualified('Environment variables', 'optional')}
        defaultExpanded
        hasError={
          hasErrorUnder(errors, `${path}.environment`) ||
          hasErrorUnder(errors, `${path}.environmentFiles`)
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Environment variables"
            info={<InfoLink topic="Environment variables" />}
          >
            <Button formAction="none" onClick={() => setIsBulkEditing(true)}>
              Bulk edit
            </Button>
          </FormField>
          <FormField
            label="Add individually"
            description="Add environment variables using plain text values or secrets from AWS Secrets Manager or Parameter Store."
            stretch
          >
            <AttributeEditor
              items={container.environment}
              addButtonText="Add environment variable"
              removeButtonText="Remove"
              empty=""
              definition={[
                {
                  label: 'Key',
                  control: (row, rowIndex) => (
                    <Input
                      value={row.key}
                      placeholder="Enter key"
                      ariaLabel="Environment variable key"
                      onChange={({ detail }) =>
                        onChange({
                          environment: replaceAt(container.environment, rowIndex, {
                            key: detail.value,
                          }),
                        })
                      }
                    />
                  ),
                  errorText: (_row, rowIndex) => errorAt(errors, `${path}.environment.${rowIndex}`),
                },
                {
                  label: 'Value type',
                  control: (row, rowIndex) => (
                    <Select
                      selectedOption={valueTypeOption(row.valueType)}
                      options={VALUE_TYPE_OPTIONS}
                      ariaLabel="Environment variable value type"
                      onChange={({ detail }) =>
                        onChange({
                          environment: replaceAt(container.environment, rowIndex, {
                            valueType: detail.selectedOption.value as ValueType,
                          }),
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Value',
                  control: (row, rowIndex) => (
                    <Input
                      value={row.value}
                      placeholder={
                        row.valueType === 'valueFrom' ? 'Secret or parameter ARN' : 'Enter value'
                      }
                      ariaLabel="Environment variable value"
                      onChange={({ detail }) =>
                        onChange({
                          environment: replaceAt(container.environment, rowIndex, {
                            value: detail.value,
                          }),
                        })
                      }
                    />
                  ),
                },
              ]}
              onAddButtonClick={() =>
                onChange({
                  environment: [
                    ...container.environment,
                    { key: '', valueType: 'value', value: '' },
                  ],
                })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({ environment: removeAt(container.environment, detail.itemIndex) })
              }
            />
          </FormField>
          <FormField
            label="Add from file"
            info={<InfoLink topic="Environment files" />}
            description="Add environment variables in bulk by providing an environment file hosted on Amazon S3."
            stretch
          >
            <AttributeEditor
              items={container.environmentFiles}
              addButtonText="Add environment file"
              removeButtonText="Remove"
              disableAddButton={remainingFiles <= 0}
              additionalInfo={`You can add ${remainingFiles} more environment files.`}
              empty=""
              definition={[
                {
                  label: 'Location',
                  control: (file, fileIndex) => (
                    <Input
                      value={file}
                      placeholder="arn:aws:s3:::bucket/file.env"
                      ariaLabel="Environment file location"
                      onChange={({ detail }) =>
                        onChange({
                          environmentFiles: container.environmentFiles.map((value, index) =>
                            index === fileIndex ? detail.value : value,
                          ),
                        })
                      }
                    />
                  ),
                  errorText: (_file, fileIndex) =>
                    errorAt(errors, `${path}.environmentFiles.${fileIndex}`),
                },
              ]}
              onAddButtonClick={() =>
                onChange({ environmentFiles: [...container.environmentFiles, ''] })
              }
              onRemoveButtonClick={({ detail }) =>
                onChange({
                  environmentFiles: removeAt(container.environmentFiles, detail.itemIndex),
                })
              }
            />
          </FormField>
        </SpaceBetween>
      </FormSection>

      <FormSection
        header={qualified('Logging', 'optional')}
        defaultExpanded
        hasError={hasErrorUnder(errors, `${path}.logOptions`)}
      >
        <SpaceBetween size="l">
          <Alert type="info">
            We recommend that you use log collection for tasks running on AWS Fargate and Managed
            Instances.
          </Alert>
          <FormField
            label="Log collection"
            info={<InfoLink topic="Log collection" />}
            description={
              <>
                Configure your task to send container logs to a logging destination using a default
                configuration. See pricing information on{' '}
                <Link href={CLOUDWATCH_PRICING_URL} external fontSize="inherit">
                  Amazon CloudWatch
                </Link>
                .
              </>
            }
            stretch
          >
            <SpaceBetween size="m">
              <Checkbox
                checked={container.logCollection}
                onChange={({ detail }) => onChange({ logCollection: detail.checked })}
              >
                Use log collection
              </Checkbox>
              {container.logCollection && (
                <Box margin={{ left: 'l' }}>
                  <SpaceBetween size="m">
                    <FormField label="Destination">
                      <Select
                        onChange={() => undefined}
                        selectedOption={{ value: 'awslogs', label: 'Amazon CloudWatch' }}
                        options={[{ value: 'awslogs', label: 'Amazon CloudWatch' }]}
                      />
                    </FormField>
                    <AttributeEditor
                      items={container.logOptions}
                      addButtonText="Add log configuration option"
                      removeButtonText="Remove"
                      removeButtonAriaLabel={(option) =>
                        `Remove log configuration option: ${option.key}`
                      }
                      isItemRemovable={(option) => !FIXED_LOG_OPTION_KEYS.includes(option.key)}
                      empty=""
                      definition={[
                        {
                          label: 'Key',
                          control: (option, optionIndex) => (
                            <Input
                              value={option.key}
                              readOnly={FIXED_LOG_OPTION_KEYS.includes(option.key)}
                              ariaLabel="Log configuration key"
                              onChange={({ detail }) =>
                                onChange({
                                  logOptions: replaceAt(container.logOptions, optionIndex, {
                                    key: detail.value,
                                  }),
                                })
                              }
                            />
                          ),
                          errorText: (_option, optionIndex) =>
                            errorAt(errors, `${path}.logOptions.${optionIndex}`),
                        },
                        {
                          label: 'Value type',
                          control: (option, optionIndex) => (
                            <Select
                              selectedOption={valueTypeOption(option.valueType)}
                              options={VALUE_TYPE_OPTIONS}
                              ariaLabel="Log configuration value type"
                              onChange={({ detail }) =>
                                onChange({
                                  logOptions: replaceAt(container.logOptions, optionIndex, {
                                    valueType: detail.selectedOption.value as ValueType,
                                  }),
                                })
                              }
                            />
                          ),
                        },
                        {
                          label: 'Value',
                          control: (option, optionIndex) => (
                            <Input
                              value={option.value}
                              ariaLabel={`Log configuration value ${option.key}`}
                              onChange={({ detail }) =>
                                onChange({
                                  logOptions: replaceAt(container.logOptions, optionIndex, {
                                    value: detail.value,
                                  }),
                                })
                              }
                            />
                          ),
                        },
                      ]}
                      onAddButtonClick={() =>
                        onChange({
                          logOptions: [
                            ...container.logOptions,
                            { key: '', valueType: 'value', value: '' },
                          ],
                        })
                      }
                      onRemoveButtonClick={({ detail }) =>
                        onChange({ logOptions: removeAt(container.logOptions, detail.itemIndex) })
                      }
                    />
                  </SpaceBetween>
                </Box>
              )}
            </SpaceBetween>
          </FormField>
        </SpaceBetween>
      </FormSection>

      <FormSection
        header={qualified('Restart policy', 'optional')}
        description="Configure a container restart policy to restart individual containers locally without restarting the whole task."
        hasError={
          hasErrorUnder(errors, `${path}.ignoredExitCodes`) ||
          hasErrorUnder(errors, `${path}.restartAttemptPeriod`)
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Restart policy"
            info={<InfoLink topic="Restart policy" />}
            description="Configure container restart policy to restart a container locally"
          >
            <Toggle
              checked={container.restartPolicy}
              onChange={({ detail }) => onChange({ restartPolicy: detail.checked })}
            >
              Enable Restart policy
            </Toggle>
          </FormField>
          {container.restartPolicy && (
            <SpaceBetween size="l">
              <FormField
                label="Ignored exit codes"
                description="Exit codes that the container will not restart on."
                constraintText="Ignored exit codes must be integers separated by commas (,). The maximum number of exit codes is 50."
                errorText={errorAt(errors, `${path}.ignoredExitCodes`)}
              >
                <Input
                  value={container.ignoredExitCodes}
                  ariaLabel="Ignored exit codes"
                  onChange={({ detail }) => onChange({ ignoredExitCodes: detail.value })}
                />
              </FormField>
              <FormField
                label="Attempt reset period"
                description="Period (in seconds) after which the container is running and the number of restart attempts is reset to zero."
                constraintText="Attempt reset period must be an integer between 60 and 1800."
                errorText={errorAt(errors, `${path}.restartAttemptPeriod`)}
              >
                <Input
                  type="number"
                  value={container.restartAttemptPeriod}
                  placeholder="300"
                  ariaLabel="Attempt reset period"
                  onChange={({ detail }) => onChange({ restartAttemptPeriod: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </FormSection>

      <FormSection
        header={qualified('HealthCheck', 'optional')}
        hasError={hasErrorUnder(errors, `${path}.healthCheck`)}
      >
        <FormField label="HealthCheck" info={<InfoLink topic="HealthCheck" />} stretch>
          <SpaceBetween size="l">
            <FormField
              label="Command"
              description="Enter a comma separated list of commands that the container runs to determine if it is healthy. The list will automatically be converted into a string array in the task definition's JSON file."
              errorText={errorAt(errors, `${path}.healthCheck.command`)}
              stretch
            >
              <Input
                value={container.healthCheck.command}
                placeholder="CMD-SHELL, curl -f http://localhost/ || exit 1"
                ariaLabel="Health check command"
                onChange={({ detail }) => changeHealthCheck({ command: detail.value })}
              />
            </FormField>
            <ColumnLayout columns={2}>
              <FormField
                label="Interval"
                description="The time period in seconds between each health check validation. The valid values are between 5 and 300. The default value is 30."
                constraintText="seconds"
                errorText={errorAt(errors, `${path}.healthCheck.interval`)}
              >
                <Input
                  type="number"
                  value={container.healthCheck.interval}
                  ariaLabel="Health check interval"
                  onChange={({ detail }) => changeHealthCheck({ interval: detail.value })}
                />
              </FormField>
              <FormField
                label="Timeout"
                description="The time period in seconds to wait for a health check to succeed before it is considered a failure. The valid values are between 2 and 60. The default value is 5."
                constraintText="seconds"
                errorText={errorAt(errors, `${path}.healthCheck.timeout`)}
              >
                <Input
                  type="number"
                  value={container.healthCheck.timeout}
                  ariaLabel="Health check timeout"
                  onChange={({ detail }) => changeHealthCheck({ timeout: detail.value })}
                />
              </FormField>
              <FormField
                label="Start period"
                description="The optional grace period within which to provide containers time to bootstrap before failed health checks count towards the maximum number of retries. The valid values are between 0 and 300."
                constraintText="seconds"
                errorText={errorAt(errors, `${path}.healthCheck.startPeriod`)}
              >
                <Input
                  type="number"
                  value={container.healthCheck.startPeriod}
                  ariaLabel="Health check start period"
                  onChange={({ detail }) => changeHealthCheck({ startPeriod: detail.value })}
                />
              </FormField>
              <FormField
                label="Retries"
                description="The number of times to retry a failed health check before the container is considered unhealthy. The valid values are between 1 and 10. The default value is 3."
                errorText={errorAt(errors, `${path}.healthCheck.retries`)}
              >
                <Input
                  type="number"
                  value={container.healthCheck.retries}
                  ariaLabel="Health check retries"
                  onChange={({ detail }) => changeHealthCheck({ retries: detail.value })}
                />
              </FormField>
            </ColumnLayout>
          </SpaceBetween>
        </FormField>
      </FormSection>

      <FormSection
        header={qualified('Startup dependency ordering', 'optional')}
        hasError={hasErrorUnder(errors, `${path}.dependsOn`)}
      >
        {containerNames.length < 2 ? (
          <Alert type="info">
            You need more than one container to configure startup dependency ordering.
          </Alert>
        ) : (
          <AttributeEditor
            items={container.dependsOn}
            addButtonText="Add container dependency"
            removeButtonText="Remove"
            empty=""
            definition={[
              {
                label: 'Container name',
                control: (dependency, dependencyIndex) => (
                  <Select
                    selectedOption={
                      dependency.containerName
                        ? { value: dependency.containerName, label: dependency.containerName }
                        : null
                    }
                    options={otherContainers.map((name) => ({ value: name, label: name }))}
                    placeholder="Choose a container"
                    ariaLabel="Dependency container name"
                    onChange={({ detail }) =>
                      onChange({
                        dependsOn: replaceAt(container.dependsOn, dependencyIndex, {
                          containerName: detail.selectedOption.value ?? '',
                        }),
                      })
                    }
                  />
                ),
                errorText: (_dependency, dependencyIndex) =>
                  errorAt(errors, `${path}.dependsOn.${dependencyIndex}`),
              },
              {
                label: 'Condition',
                control: (dependency, dependencyIndex) => (
                  <Select
                    selectedOption={{ value: dependency.condition, label: dependency.condition }}
                    options={DEPENDENCY_CONDITIONS.map((condition) => ({
                      value: condition,
                      label: condition,
                    }))}
                    ariaLabel="Dependency condition"
                    onChange={({ detail }) =>
                      onChange({
                        dependsOn: replaceAt(container.dependsOn, dependencyIndex, {
                          condition: detail.selectedOption.value ?? 'START',
                        }),
                      })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              onChange({
                dependsOn: [...container.dependsOn, { containerName: '', condition: 'START' }],
              })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({ dependsOn: removeAt(container.dependsOn, detail.itemIndex) })
            }
          />
        )}
      </FormSection>

      <FormSection
        header={qualified('Container timeouts', 'optional')}
        hasError={
          hasErrorUnder(errors, `${path}.startTimeout`) ||
          hasErrorUnder(errors, `${path}.stopTimeout`)
        }
      >
        <ColumnLayout columns={2}>
          <FormField
            label="Start timeout"
            info={<InfoLink topic="Start timeout" />}
            description="Time duration (in seconds) to wait before giving up on resolving dependencies for a container."
            constraintText="Start timeout must be a natural number greater than or equal to 2."
            errorText={errorAt(errors, `${path}.startTimeout`)}
          >
            <Input
              type="number"
              value={container.startTimeout}
              placeholder="2"
              ariaLabel="Start timeout"
              onChange={({ detail }) => onChange({ startTimeout: detail.value })}
            />
          </FormField>
          <FormField
            label="Stop timeout"
            info={<InfoLink topic="Stop timeout" />}
            description="Time duration (in seconds) to wait before the container is forcefully killed if it doesn't exit normally on its own."
            constraintText="Stop timeout must be a natural number between 2 and 120."
            errorText={errorAt(errors, `${path}.stopTimeout`)}
          >
            <Input
              type="number"
              value={container.stopTimeout}
              placeholder="120"
              ariaLabel="Stop timeout"
              onChange={({ detail }) => onChange({ stopTimeout: detail.value })}
            />
          </FormField>
        </ColumnLayout>
      </FormSection>

      <FormSection header={qualified('Docker configuration', 'optional')}>
        <FormField
          label="Docker configuration"
          info={<InfoLink topic="Docker configuration" />}
          stretch
        >
          <SpaceBetween size="l">
            <FormField
              label="Entry point"
              description="The Docker ENTRYPOINT that is passed to the container. For more information, see the Docker run reference."
            >
              <Input
                value={container.entryPoint}
                placeholder="comma delimited: sh,-c"
                ariaLabel="Entry point"
                onChange={({ detail }) => onChange({ entryPoint: detail.value })}
              />
            </FormField>
            <FormField
              label="Command"
              description={
                <>
                  The Docker CMD that is passed to the container. For more information, see the{' '}
                  <Link href={DOCKER_RUN_REFERENCE_URL} external fontSize="inherit">
                    Docker run reference
                  </Link>
                  .
                </>
              }
              constraintText="Comma delimited commands and parameters"
            >
              <Textarea
                value={container.command}
                placeholder="echo,hello world"
                ariaLabel="Command"
                onChange={({ detail }) => onChange({ command: detail.value })}
              />
            </FormField>
            <FormField
              label="Working directory"
              description="The working directory for running binaries within your container."
            >
              <Input
                value={container.workingDirectory}
                placeholder="/usr/app"
                ariaLabel="Working directory"
                onChange={({ detail }) => onChange({ workingDirectory: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </FormField>
      </FormSection>

      <FormSection
        header={qualified('Resource limits (Ulimits)', 'optional')}
        hasError={hasErrorUnder(errors, `${path}.ulimits`)}
      >
        <FormField label="Ulimits" info={<InfoLink topic="Ulimits" />} stretch>
          <AttributeEditor
            items={container.ulimits}
            addButtonText="Add ulimit"
            removeButtonText="Remove"
            empty=""
            definition={[
              {
                label: 'Limit name',
                control: (ulimit, ulimitIndex) => (
                  <Select
                    selectedOption={ulimit.name ? { value: ulimit.name, label: ulimit.name } : null}
                    options={ULIMIT_NAMES.map((name) => ({ value: name, label: name }))}
                    placeholder="Choose a limit"
                    ariaLabel="Limit name"
                    onChange={({ detail }) =>
                      onChange({
                        ulimits: replaceAt(container.ulimits, ulimitIndex, {
                          name: detail.selectedOption.value ?? '',
                        }),
                      })
                    }
                  />
                ),
                errorText: (_ulimit, ulimitIndex) =>
                  errorAt(errors, `${path}.ulimits.${ulimitIndex}`),
              },
              {
                label: 'Soft limit',
                control: (ulimit, ulimitIndex) => (
                  <Input
                    type="number"
                    value={ulimit.softLimit}
                    ariaLabel="Soft limit"
                    onChange={({ detail }) =>
                      onChange({
                        ulimits: replaceAt(container.ulimits, ulimitIndex, {
                          softLimit: detail.value,
                        }),
                      })
                    }
                  />
                ),
              },
              {
                label: 'Hard limit',
                control: (ulimit, ulimitIndex) => (
                  <Input
                    type="number"
                    value={ulimit.hardLimit}
                    ariaLabel="Hard limit"
                    onChange={({ detail }) =>
                      onChange({
                        ulimits: replaceAt(container.ulimits, ulimitIndex, {
                          hardLimit: detail.value,
                        }),
                      })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              onChange({
                ulimits: [...container.ulimits, { name: '', softLimit: '', hardLimit: '' }],
              })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({ ulimits: removeAt(container.ulimits, detail.itemIndex) })
            }
          />
        </FormField>
      </FormSection>

      <FormSection
        header={qualified('Docker labels', 'optional')}
        hasError={hasErrorUnder(errors, `${path}.dockerLabels`)}
      >
        <FormField label="Key value pairs" info={<InfoLink topic="Docker labels" />} stretch>
          <AttributeEditor
            items={container.dockerLabels}
            addButtonText="Add key value pair"
            removeButtonText="Remove"
            empty=""
            definition={[
              {
                label: 'Key',
                control: (label, labelIndex) => (
                  <Input
                    value={label.key}
                    ariaLabel="Docker label key"
                    onChange={({ detail }) =>
                      onChange({
                        dockerLabels: replaceAt(container.dockerLabels, labelIndex, {
                          key: detail.value,
                        }),
                      })
                    }
                  />
                ),
                errorText: (_label, labelIndex) =>
                  errorAt(errors, `${path}.dockerLabels.${labelIndex}`),
              },
              {
                label: 'Value',
                control: (label, labelIndex) => (
                  <Input
                    value={label.value}
                    ariaLabel="Docker label value"
                    onChange={({ detail }) =>
                      onChange({
                        dockerLabels: replaceAt(container.dockerLabels, labelIndex, {
                          value: detail.value,
                        }),
                      })
                    }
                  />
                ),
              },
            ]}
            onAddButtonClick={() =>
              onChange({ dockerLabels: [...container.dockerLabels, { key: '', value: '' }] })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({ dockerLabels: removeAt(container.dockerLabels, detail.itemIndex) })
            }
          />
        </FormField>
      </FormSection>

      {isBulkEditing && (
        <BulkEditEnvironmentModal
          environment={container.environment}
          onDismiss={() => setIsBulkEditing(false)}
          onSave={(environment) => {
            onChange({ environment });
            setIsBulkEditing(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
