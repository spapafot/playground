import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tiles from '@cloudscape-design/components/tiles';

import { isAuroraEngine } from '../rds-format';
import { enabledText, instanceClassSpecs, yesNo } from './create-format';
import { useSubnetGroupOptions } from './create-queries';
import { easyCreateForm, easySizes, type Template } from './database-form';
import { useDefaultEngineVersion } from './fields/EngineFields';
import type { VersionFieldProps } from './fields/field-props';
import { CredentialsFields, IdentifierField, MasterUsernameField } from './fields/SettingsFields';
import { resourceKindOf } from './sections/DatabaseSections';

const SIZE_LABELS: Record<Template, string> = {
  production: 'Production',
  'dev-test': 'Dev/Test',
  sandbox: 'Sandbox',
};

function sizeDescription(instanceClass: string, allocatedStorage: number | null) {
  const specs = instanceClassSpecs(instanceClass);
  const lines = [
    instanceClass,
    ...(specs ? [`${specs.vcpus} vCPUs`, `${specs.memoryGib} GiB RAM`] : []),
    ...(allocatedStorage === null ? [] : [`${allocatedStorage} GiB`]),
  ];
  return (
    <>
      {lines.map((line) => (
        <Box key={line} variant="small" display="block">
          {line}
        </Box>
      ))}
    </>
  );
}

interface DefaultSetting {
  configuration: string;
  value: string;
  editable: string;
}

function defaultSettings(props: VersionFieldProps, vpcLabel: string): DefaultSetting[] {
  const form = easyCreateForm(props.form);
  const aurora = isAuroraEngine(form.engine);
  const family = props.version?.parameterGroupFamily;
  const major = props.version?.majorVersion;
  const rows: DefaultSetting[] = [
    { configuration: 'Encryption', value: 'Enabled', editable: 'No' },
    { configuration: 'VPC', value: vpcLabel, editable: 'No' },
  ];
  if (!aurora && major) {
    rows.push({
      configuration: 'Option group',
      value: `default:${form.engine}-${major.replace('.', '-')}`,
      editable: 'No',
    });
  }
  rows.push(
    { configuration: 'Multi-AZ', value: 'No', editable: 'Yes' },
    { configuration: 'Subnet group', value: 'default', editable: 'Yes' },
    { configuration: 'Automatic backups', value: 'Enabled', editable: 'Yes' },
    { configuration: 'VPC security group', value: 'default', editable: 'Yes' },
    {
      configuration: 'Publicly accessible',
      value: yesNo(form.publiclyAccessible),
      editable: 'Yes',
    },
    { configuration: 'Database port', value: form.port, editable: 'Yes' },
    {
      configuration: aurora ? 'DB cluster identifier' : 'DB instance identifier',
      value: form.identifier || '-',
      editable: 'Yes',
    },
    { configuration: 'DB engine version', value: form.engineVersion || '-', editable: 'Yes' },
  );
  if (family) {
    rows.push({ configuration: 'DB parameter group', value: `default.${family}`, editable: 'Yes' });
  }
  rows.push(
    { configuration: 'Monitoring type', value: 'Database Insights - Standard', editable: 'Yes' },
    {
      configuration: 'Database counter metrics',
      value: enabledText(form.performanceInsights),
      editable: 'Yes',
    },
    {
      configuration: 'Maintenance',
      value: 'Auto minor version upgrade enabled',
      editable: 'Yes',
    },
    {
      configuration: 'Delete protection',
      value: enabledText(form.deletionProtection),
      editable: 'Yes',
    },
  );
  return rows;
}

/** Easy create: the instance size, the identifier and the credentials, then the defaults. */
export function EasyCreateSections(props: VersionFieldProps) {
  const { form, update } = props;
  const kind = resourceKindOf(form.engine);
  // Easy create shows no version picker: it uses the default, which its table lists
  useDefaultEngineVersion(props);
  const sizes = easySizes(form.engine);
  const selected = sizes.some((size) => size.template === form.template)
    ? form.template
    : sizes[0]?.template;
  // Easy create uses the default subnet group, so its VPC is the one the table names
  const vpcId = useSubnetGroupOptions().data?.find((group) => group.name === 'default')?.vpcId;
  const vpcLabel = vpcId ? `Default VPC (${vpcId})` : 'Default VPC';
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration</Header>}>
        <SpaceBetween size="l">
          <FormField label="DB instance size" stretch>
            <Tiles
              ariaLabel="DB instance size"
              value={selected ?? null}
              items={sizes.map((size) => ({
                value: size.template,
                label: SIZE_LABELS[size.template],
                description: sizeDescription(size.instanceClass, size.allocatedStorage),
              }))}
              onChange={({ detail }) => update({ template: detail.value as Template })}
            />
          </FormField>
          <IdentifierField {...props} kind={kind} />
          <MasterUsernameField {...props} />
          <CredentialsFields {...props} mode="create" />
        </SpaceBetween>
      </Container>
      <ExpandableSection variant="container" headerText="View default settings for Easy create">
        <SpaceBetween size="m">
          <Box>
            Easy create sets the following configurations to their default values, some of which can
            be changed later. If you want to change any of these settings now, use Standard create.
          </Box>
          <Table
            variant="embedded"
            items={defaultSettings(props, vpcLabel)}
            trackBy="configuration"
            columnDefinitions={[
              { id: 'configuration', header: 'Configuration', cell: (row) => row.configuration },
              { id: 'value', header: 'Value', cell: (row) => row.value },
              {
                id: 'editable',
                header: 'Editable after database is created',
                cell: (row) => row.editable,
              },
            ]}
          />
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
