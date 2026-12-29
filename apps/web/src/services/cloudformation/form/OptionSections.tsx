import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import './option-sections.css';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { ServiceRoleSelect } from '../../../components/ServiceRoleField';
import { TagsEditor } from '../../../components/TagsEditor';
import { iamPaths } from '../../iam/iam-paths';
import { snsPaths } from '../../sns/sns-paths';
import { useTopics } from '../../sns/sns-queries';
import type { StackDetail, TemplateSummary } from '../cloudformation-types';
import { ArnLink } from '../components/StackSettings';
import { CAPABILITIES_URL, FAILURE_OPTIONS_URL } from '../documentation';
import {
  DELETE_ALL,
  DELETE_NEW_RESOURCES_DESCRIPTION,
  DELETE_NEW_RESOURCES_ITEMS,
  DELETE_NEW_RESOURCES_LABEL,
  PRESERVE,
  PRESERVE_DESCRIPTION,
  ROLL_BACK,
  ROLL_BACK_DESCRIPTION,
  USE_POLICY,
} from '../failure-options';
import { needsDisabledRollback } from '../stack-status';
import { ArnListField } from './ArnListField';
import { FILE_UPLOAD_STRINGS } from './file-upload-strings';
import {
  MAX_ALARMS,
  MAX_TOPICS,
  type OptionErrors,
  type PolicySource,
  type StackOptions,
} from './stack-options';

const ACTIVATED = 'activated';
const DEACTIVATED = 'deactivated';
const EXAMPLE_ALARM_ARN = 'arn:aws:cloudwatch:us-east-1:123456789012:alarm:MyAlarmName';

const ACKNOWLEDGEMENTS: Readonly<Record<string, string>> = {
  CAPABILITY_IAM: 'I acknowledge that AWS CloudFormation might create IAM resources.',
  CAPABILITY_NAMED_IAM:
    'I acknowledge that AWS CloudFormation might create IAM resources with custom names.',
  CAPABILITY_AUTO_EXPAND:
    'I acknowledge that AWS CloudFormation might require the following capability: CAPABILITY_AUTO_EXPAND',
};

export interface OptionSectionProps {
  options: StackOptions;
  /** Empty until the user has tried to leave the step. */
  errors: OptionErrors;
  onChange: (changes: Partial<StackOptions>) => void;
}

function OptionalLabel({ children }: { children: string }) {
  return (
    <>
      {children} - <i>optional</i>
    </>
  );
}

export function TagsFields({ options, errors, onChange }: OptionSectionProps) {
  return (
    <TagsEditor
      tags={options.tags}
      keyErrors={errors.tags}
      empty="No tags associated with the stack."
      additionalInfo={(remaining) => `You can add ${remaining} more tag(s)`}
      onChange={(tags) => onChange({ tags })}
    />
  );
}

/** The role select with its refresh button. Without a role, CloudFormation uses your own rights. */
function RoleSelect({ options, errors, onChange }: OptionSectionProps) {
  const queryClient = useQueryClient();
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <div className="cloudformation-role-select">
        <ServiceRoleSelect
          roleArn={options.roleArn}
          serviceId="cloudformation"
          servicePrincipal="cloudformation.amazonaws.com"
          isLabelHidden
          placeholder="Choose an existing role"
          errorText={errors.role}
          onChange={(roleArn) => onChange({ roleArn })}
        />
      </div>
      <Button
        iconName="refresh"
        ariaLabel="Refresh roles"
        onClick={() =>
          void queryClient.invalidateQueries({ queryKey: serviceRolesQueryKey('cloudformation') })
        }
      />
      {options.roleArn && <Button onClick={() => onChange({ roleArn: null })}>Clear</Button>}
      <Button href={iamPaths.createRole} target="_blank" iconName="external" iconAlign="right">
        Create new role
      </Button>
    </SpaceBetween>
  );
}

interface PermissionsSectionProps extends OptionSectionProps {
  stack: StackDetail | null;
}

export function PermissionsSection({ stack, ...section }: PermissionsSectionProps) {
  const { options, onChange } = section;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Specify an existing AWS Identity and Access Management (IAM) service role that CloudFormation can assume."
        >
          {stack ? 'Permissions' : <OptionalLabel>Permissions</OptionalLabel>}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField
          stretch
          label={stack ? 'IAM role' : <OptionalLabel>IAM role</OptionalLabel>}
          description="Choose the IAM role for CloudFormation to use for all operations performed on the stack."
        >
          {stack ? (
            <Tiles
              value={options.changesRole ? 'change' : 'keep'}
              items={[
                { value: 'keep', label: 'Use existing role' },
                { value: 'change', label: 'Change IAM role' },
              ]}
              onChange={({ detail }) => onChange({ changesRole: detail.value === 'change' })}
            />
          ) : (
            <RoleSelect {...section} />
          )}
        </FormField>
        {stack && options.changesRole && <RoleSelect {...section} />}
        {stack && !options.changesRole && (
          <Box color="text-body-secondary">
            {stack.roleArn ? <ArnLink arn={stack.roleArn} /> : 'The stack has no IAM role.'}
          </Box>
        )}
      </SpaceBetween>
    </Container>
  );
}

interface DeploymentSectionProps extends OptionSectionProps {
  stack: StackDetail | null;
  /** A change set asks for it when it is executed. */
  hidesDeletion?: boolean;
}

export function DeploymentSection({
  options,
  onChange,
  stack,
  hidesDeletion = false,
}: DeploymentSectionProps) {
  const isForced = stack !== null && needsDisabledRollback(stack);
  return (
    <Container header={<Header variant="h2">Stack deployment options</Header>}>
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Behavior on provisioning failure"
          description={
            <>
              Specify the roll back behavior for a stack failure.{' '}
              <Link href={FAILURE_OPTIONS_URL} external fontSize="inherit">
                Learn more
              </Link>
            </>
          }
          constraintText={
            isForced
              ? `The stack is in the status ${stack.status}. CloudFormation updates it only with Disable rollback.`
              : undefined
          }
        >
          <RadioGroup
            value={options.disableRollback ? PRESERVE : ROLL_BACK}
            items={[
              {
                value: ROLL_BACK,
                label: 'Roll back all resources',
                description: ROLL_BACK_DESCRIPTION,
                disabled: isForced,
              },
              { value: PRESERVE, label: 'Disable rollback', description: PRESERVE_DESCRIPTION },
            ]}
            onChange={({ detail }) => onChange({ disableRollback: detail.value === PRESERVE })}
          />
        </FormField>
        {!hidesDeletion && (
          <FormField
            stretch
            label={DELETE_NEW_RESOURCES_LABEL}
            description={DELETE_NEW_RESOURCES_DESCRIPTION}
          >
            <RadioGroup
              value={options.deletesNewResources ? DELETE_ALL : USE_POLICY}
              items={DELETE_NEW_RESOURCES_ITEMS}
              onChange={({ detail }) =>
                onChange({ deletesNewResources: detail.value === DELETE_ALL })
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

interface PolicyFieldsProps extends OptionSectionProps {
  /** For a stack that exists, which can't lose its policy: it can only get another one. */
  isExistingStack: boolean;
}

export function PolicyFields({ options, errors, onChange, isExistingStack }: PolicyFieldsProps) {
  const [file, setFile] = useState<File | null>(null);

  async function readFile(chosen: File | null): Promise<void> {
    setFile(chosen);
    onChange({ stackPolicy: chosen ? await chosen.text() : '' });
  }

  return (
    <SpaceBetween size="m">
      <FormField
        stretch
        label={<OptionalLabel>Stack policy</OptionalLabel>}
        description="A stack policy is a JSON document that defines the update actions that can be performed on designated resources"
      >
        <Tiles
          value={options.policySource}
          items={[
            {
              value: 'keep',
              label: isExistingStack ? 'Use existing stack policy' : 'No stack policy',
            },
            { value: 'text', label: 'Enter stack policy' },
            { value: 'file', label: 'Upload a file' },
          ]}
          onChange={({ detail }) => {
            const policySource = detail.value as PolicySource;
            setFile(null);
            onChange(
              policySource === 'file' ? { policySource, stackPolicy: '' } : { policySource },
            );
          }}
        />
      </FormField>
      {options.policySource === 'text' && (
        <FormField stretch label="Stack policy document">
          <JsonEditor
            value={options.stackPolicy}
            ariaLabel="Stack policy document"
            errorText={errors.stackPolicy}
            onChange={(stackPolicy) => onChange({ stackPolicy })}
          />
        </FormField>
      )}
      {options.policySource === 'file' && (
        <FormField label="Stack policy file" errorText={errors.stackPolicy}>
          <FileUpload
            value={file ? [file] : []}
            i18nStrings={FILE_UPLOAD_STRINGS}
            constraintText="JSON formatted file"
            accept=".json,.txt"
            onChange={({ detail }) => void readFile(detail.value[0] ?? null)}
          />
        </FormField>
      )}
      {options.policySource === 'file' && options.stackPolicy && (
        <JsonBlock text={options.stackPolicy} label="Stack policy of the file" />
      )}
    </SpaceBetween>
  );
}

export function RollbackFields({ options, errors, onChange }: OptionSectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label={<OptionalLabel>Monitoring time</OptionalLabel>}
        description="Number of minutes after the operation completes that CloudFormation should continue monitoring the specified alarms."
        constraintText="From 0 to 180 minutes. The stack stays in progress for this time."
        errorText={errors.monitoringTime}
      >
        <Input
          value={options.monitoringTime}
          inputMode="numeric"
          placeholder="10 Minutes"
          onChange={({ detail }) => onChange({ monitoringTime: detail.value })}
        />
      </FormField>
      <ArnListField
        label={<OptionalLabel>CloudWatch alarm</OptionalLabel>}
        itemLabel="CloudWatch alarm ARN"
        values={options.alarmArns}
        maxValues={MAX_ALARMS}
        addButtonText="Add CloudWatch alarm ARN"
        errorText={errors.alarmArns}
        onChange={(alarmArns) => onChange({ alarmArns })}
        renderControl={(value, onValueChange, label) => (
          <Input
            value={value}
            ariaLabel={label}
            placeholder={EXAMPLE_ALARM_ARN}
            onChange={({ detail }) => onValueChange(detail.value)}
          />
        )}
      />
    </SpaceBetween>
  );
}

export function NotificationFields({ options, errors, onChange }: OptionSectionProps) {
  const { data: topics, error, isPending, refetch } = useTopics();
  const topicOptions = (topics ?? []).map(({ arn, name }) => ({
    value: arn,
    label: arn,
    filteringTags: [name],
  }));
  return (
    <SpaceBetween size="m">
      <ArnListField
        label={<OptionalLabel>SNS topic ARN</OptionalLabel>}
        itemLabel="SNS topic ARN"
        values={options.topicArns}
        maxValues={MAX_TOPICS}
        addButtonText="Add SNS topic"
        errorText={errors.topicArns}
        onChange={(topicArns) => onChange({ topicArns })}
        renderControl={(value, onValueChange, label) => (
          <Select
            selectedOption={value ? { value, label: value } : null}
            options={topicOptions}
            ariaLabel={label}
            filteringType="auto"
            placeholder="Choose an SNS topic"
            empty="No topics"
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading topics"
            errorText="The topics could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => void refetch()}
            onChange={({ detail }) => onValueChange(detail.selectedOption.value ?? '')}
          />
        )}
      />
      <Button href={snsPaths.createTopic} target="_blank" iconName="external" iconAlign="right">
        Create new SNS topic
      </Button>
    </SpaceBetween>
  );
}

export function CreationFields({ options, errors, onChange }: OptionSectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Timeout"
        description="The number of minutes before a stack creation times out."
        errorText={errors.timeout}
      >
        <Input
          value={options.timeout}
          inputMode="numeric"
          placeholder="Minutes"
          onChange={({ detail }) => onChange({ timeout: detail.value })}
        />
      </FormField>
      <FormField
        label="Termination protection"
        description="Prevents the stack from being accidentally deleted. Once created, you can update this through stack actions."
      >
        <RadioGroup
          value={options.terminationProtection ? ACTIVATED : DEACTIVATED}
          items={[
            { value: DEACTIVATED, label: 'Deactivated' },
            { value: ACTIVATED, label: 'Activated' },
          ]}
          onChange={({ detail }) => onChange({ terminationProtection: detail.value === ACTIVATED })}
        />
      </FormField>
    </SpaceBetween>
  );
}

export function NestedStacksFields({ options, onChange }: OptionSectionProps) {
  return (
    <RadioGroup
      ariaLabel="Change sets for nested stacks"
      value={options.includesNestedStacks ? ACTIVATED : DEACTIVATED}
      items={[
        {
          value: ACTIVATED,
          label: 'Activated',
          description: 'Creates a change set for all nested stacks specified in the template.',
        },
        {
          value: DEACTIVATED,
          label: 'Deactivated',
          description: 'Create a change set only on the target stack.',
        },
      ]}
      onChange={({ detail }) => onChange({ includesNestedStacks: detail.value === ACTIVATED })}
    />
  );
}

interface ExpandableOptionsProps {
  title: string;
  description?: string;
  /** Opens the section, so that an error in it is not hidden. */
  hasError?: boolean;
  isInitiallyExpanded?: boolean;
  children: ReactNode;
}

export function ExpandableOptions({
  title,
  description,
  hasError = false,
  isInitiallyExpanded = false,
  children,
}: ExpandableOptionsProps) {
  const [isExpanded, setIsExpanded] = useState(isInitiallyExpanded);
  return (
    <ExpandableSection
      variant="container"
      headerText={<OptionalLabel>{title}</OptionalLabel>}
      headerDescription={description}
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      {children}
    </ExpandableSection>
  );
}

interface CapabilitiesSectionProps extends OptionSectionProps {
  summary: TemplateSummary;
}

/** The rights that the user has to accept, which are only those that the template needs. */
export function CapabilitiesSection({
  summary,
  options,
  errors,
  onChange,
}: CapabilitiesSectionProps) {
  const { capabilities, capabilitiesReason, transforms } = summary;
  if (capabilities.length === 0) return null;
  const needsIam = capabilities.some((name) => name.endsWith('IAM'));

  function acknowledge(name: string, isAccepted: boolean): void {
    const others = options.acknowledged.filter((accepted) => accepted !== name);
    onChange({ acknowledged: isAccepted ? [...others, name] : others });
  }

  return (
    <SpaceBetween size="m">
      <Header variant="h2">Capabilities</Header>
      <Alert type="info" header={capabilitiesReason ?? 'The template requires capabilities'}>
        <SpaceBetween size="s">
          {needsIam && (
            <Box>
              This template contains Identity and Access Management (IAM) resources that might
              provide entities access to make changes to your AWS account. Check that you want to
              create each of these resources and that they have the minimum required permissions.{' '}
              <Link href={CAPABILITIES_URL} external>
                Learn more
              </Link>
            </Box>
          )}
          {transforms.length > 0 && (
            <Box>
              This template has transforms ({transforms.join(', ')}). They can add resources that
              the template does not show.
            </Box>
          )}
          <FormField errorText={errors.capabilities}>
            {capabilities.map((name) => (
              <Checkbox
                key={name}
                checked={options.acknowledged.includes(name)}
                onChange={({ detail }) => acknowledge(name, detail.checked)}
              >
                <b>
                  {ACKNOWLEDGEMENTS[name] ??
                    `I acknowledge that AWS CloudFormation might require ${name}.`}
                </b>
              </Checkbox>
            ))}
          </FormField>
        </SpaceBetween>
      </Alert>
    </SpaceBetween>
  );
}
