import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import type { TableClass } from '../../dynamodb-types';
import { CapacitySettingsFields } from '../capacity/CapacitySettingsFields';
import { DELETION_PROTECTION_DESCRIPTION } from '../table-texts';
import type { CreateTableErrors, CreateTableValues, SettingsMode } from './create-table-model';

import '../tables.css';

const SETTINGS_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'default',
    label: 'Default settings',
    description:
      "The fastest way to create your table. You can modify most of these settings after your table has been created. To modify these settings now, choose 'Customize settings'.",
  },
  {
    value: 'customize',
    label: 'Customize settings',
    description: 'Use these advanced features to make DynamoDB work better for your needs.',
  },
];

const TABLE_CLASS_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'STANDARD',
    label: 'DynamoDB Standard',
    description:
      'The default general-purpose table class. Recommended for the vast majority of tables that store frequently accessed data, with throughput (reads and writes) as the dominant table cost.',
  },
  {
    value: 'STANDARD_INFREQUENT_ACCESS',
    label: 'DynamoDB Standard-IA',
    description:
      'Helps you reduce your DynamoDB total costs for tables that store infrequently accessed data such as logs, old social media posts, e-commerce order history, and past gaming achievements.',
  },
];

interface DefaultSetting {
  setting: string;
  value: string;
  editable: string;
}

const DEFAULT_SETTINGS: DefaultSetting[] = [
  { setting: 'Table class', value: 'DynamoDB Standard', editable: 'Yes' },
  { setting: 'Capacity mode', value: 'On-demand', editable: 'Yes' },
  { setting: 'Maximum read capacity units (RCU)', value: '-', editable: 'Yes' },
  { setting: 'Maximum write capacity units (WCU)', value: '-', editable: 'Yes' },
  { setting: 'Local secondary indexes (LSI)', value: '-', editable: 'No' },
  { setting: 'Global secondary indexes (GSI)', value: '-', editable: 'Yes' },
  { setting: 'Encryption key management', value: 'AWS-owned key', editable: 'Yes' },
  { setting: 'Deletion protection', value: 'Off', editable: 'Yes' },
  { setting: 'Resource-based policy', value: 'Not active', editable: 'Yes' },
];

interface SectionProps {
  values: CreateTableValues;
  errors: CreateTableErrors;
  onChange: (changes: Partial<CreateTableValues>) => void;
}

function DefaultSettingsTable() {
  return (
    <SpaceBetween size="m">
      <hr className="lc-ddb-divider" />
      <Table
        variant="embedded"
        items={DEFAULT_SETTINGS}
        trackBy="setting"
        header={
          <Header
            variant="h2"
            description="These are the default settings for your new table. You can change some of these settings after creating the table."
          >
            Default table settings
          </Header>
        }
        columnDefinitions={[
          { id: 'setting', header: 'Setting', cell: (row) => row.setting, isRowHeader: true },
          { id: 'value', header: 'Value', cell: (row) => row.value },
          { id: 'editable', header: 'Editable after creation', cell: (row) => row.editable },
        ]}
      />
    </SpaceBetween>
  );
}

export function TableSettingsSection({ values, onChange }: Omit<SectionProps, 'errors'>) {
  return (
    <Container header={<Header variant="h2">Table settings</Header>}>
      <SpaceBetween size="l">
        <Tiles
          ariaLabel="Table settings"
          columns={2}
          value={values.settingsMode}
          items={SETTINGS_TILES}
          onChange={({ detail }) => onChange({ settingsMode: detail.value as SettingsMode })}
        />
        {values.settingsMode === 'default' && <DefaultSettingsTable />}
      </SpaceBetween>
    </Container>
  );
}

/** The containers "Customize settings" adds between Table settings and Tags. */
export function CustomizedSettingsSections({ values, errors, onChange }: SectionProps) {
  // A fragment would count as one child of the page's SpaceBetween and lose the gaps
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Table class" />}>
            Table class
          </Header>
        }
      >
        <Tiles
          ariaLabel="Table class"
          columns={2}
          value={values.tableClass}
          items={TABLE_CLASS_TILES}
          onChange={({ detail }) => onChange({ tableClass: detail.value as TableClass })}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Read/write capacity settings" />}>
            Read/write capacity settings
          </Header>
        }
      >
        <CapacitySettingsFields
          values={values.capacity}
          errors={errors.capacity}
          onChange={(changes) => onChange({ capacity: { ...values.capacity, ...changes } })}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Deletion protection" />}>
            Deletion protection
          </Header>
        }
      >
        <Checkbox
          checked={values.deletionProtection}
          description={DELETION_PROTECTION_DESCRIPTION}
          onChange={({ detail }) => onChange({ deletionProtection: detail.checked })}
        >
          Turn on deletion protection
        </Checkbox>
      </Container>
    </SpaceBetween>
  );
}
