import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { RouterLink } from '../../../../components/RouterLink';
import { ec2Paths } from '../../ec2-paths';
import { DEFAULT_VERSION, LATEST_VERSION, resolveVersion } from '../asg-format';
import {
  useLaunchTemplateOptions,
  useLaunchTemplateVersions,
} from '../auto-scaling-groups-queries';
import type { LaunchTemplateVersionSummary } from '../auto-scaling-groups-types';
import { LaunchTemplateDetails } from '../LaunchTemplateDetails';
import type { AsgWizardValues, LaunchTemplateErrors } from './asg-wizard-model';

interface LaunchTemplateStepProps {
  values: AsgWizardValues;
  errors: LaunchTemplateErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

function versionOptions(versions: readonly LaunchTemplateVersionSummary[]): SelectProps.Option[] {
  const defaultVersion = resolveVersion(versions, DEFAULT_VERSION);
  const latestVersion = resolveVersion(versions, LATEST_VERSION);
  return [
    { value: DEFAULT_VERSION, label: `Default (${defaultVersion?.versionNumber ?? '-'})` },
    { value: LATEST_VERSION, label: `Latest (${latestVersion?.versionNumber ?? '-'})` },
    ...versions.map((version) => ({
      value: String(version.versionNumber),
      label: String(version.versionNumber),
      description: version.versionDescription ?? undefined,
    })),
  ];
}

/** Step 1, as captured: the group name and the launch template with its version. */
export function LaunchTemplateStep({ values, errors, onChange }: LaunchTemplateStepProps) {
  const templates = useLaunchTemplateOptions();
  const versions = useLaunchTemplateVersions(values.launchTemplateId);
  const templateOptions: SelectProps.Option[] = (templates.data ?? []).map((template) => ({
    value: template.launchTemplateId,
    label: template.launchTemplateName ?? template.launchTemplateId,
    description: template.launchTemplateId,
  }));
  const chosenTemplate = templates.data?.find(
    (template) => template.launchTemplateId === values.launchTemplateId,
  );
  const options = versionOptions(versions.data ?? []);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Name</Header>}>
        <FormField
          label="Auto Scaling group name"
          description="Enter a name to identify the group."
          constraintText="Must be unique to this account in the current Region and no more than 255 characters."
          errorText={errors.name}
        >
          <Input
            value={values.name}
            invalid={Boolean(errors.name)}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Launch template" />}>
            Launch template
          </Header>
        }
      >
        <SpaceBetween size="l">
          <SpaceBetween size="xxs">
            <FormField
              label="Launch template"
              description="Choose a launch template that contains the instance-level settings, such as the Amazon Machine Image (AMI), instance type, key pair, and security groups."
              errorText={errors.launchTemplateId}
              secondaryControl={
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh Launch template"
                  formAction="none"
                  onClick={() => void templates.refetch()}
                />
              }
            >
              <Select
                placeholder="Select a launch template"
                filteringType="auto"
                empty="No launch templates"
                options={templateOptions}
                invalid={Boolean(errors.launchTemplateId)}
                statusType={
                  templates.isPending ? 'loading' : templates.error ? 'error' : 'finished'
                }
                loadingText="Loading launch templates"
                errorText={templates.error?.message}
                selectedOption={
                  templateOptions.find((option) => option.value === values.launchTemplateId) ?? null
                }
                onChange={({ detail }) =>
                  onChange({
                    launchTemplateId: detail.selectedOption.value ?? null,
                    launchTemplateVersion: DEFAULT_VERSION,
                  })
                }
              />
            </FormField>
            {/* The console puts the link right under the select */}
            <RouterLink href={ec2Paths.createLaunchTemplate()}>Create a launch template</RouterLink>
          </SpaceBetween>
          {values.launchTemplateId && (
            <SpaceBetween size="l">
              <FormField label="Version">
                <Select
                  options={options}
                  statusType={versions.isPending ? 'loading' : 'finished'}
                  loadingText="Loading versions"
                  selectedOption={
                    options.find((option) => option.value === values.launchTemplateVersion) ?? null
                  }
                  onChange={({ detail }) =>
                    onChange({
                      launchTemplateVersion: detail.selectedOption.value ?? DEFAULT_VERSION,
                    })
                  }
                />
              </FormField>
              <LaunchTemplateDetails
                launchTemplateId={values.launchTemplateId}
                launchTemplateName={chosenTemplate?.launchTemplateName ?? null}
                version={resolveVersion(versions.data, values.launchTemplateVersion)}
              />
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
