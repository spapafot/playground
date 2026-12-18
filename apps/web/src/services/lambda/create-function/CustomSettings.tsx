import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { ToggleCard } from '../components/ToggleCard';
import {
  blockedReason,
  isSettingOn,
  type FunctionDraft,
  type SettingId,
} from './create-function-form';

interface Setting {
  id: SettingId;
  label: string;
  description: string;
  isFixedAtCreation?: boolean;
}

const TOP_SETTINGS: Setting[] = [
  {
    id: 'durable',
    label: 'Durable execution',
    description: 'Build resilient, stateful applications with automatic failure recovery.',
    isFixedAtCreation: true,
  },
  {
    id: 'capacityProvider',
    label: 'EC2 capacity provider',
    description:
      "Run Lambda on your preferred EC2 instance types instead of Lambda's serverless compute (default).",
    isFixedAtCreation: true,
  },
];

const ADDITIONAL_SETTINGS: { title: string; settings: Setting[] }[] = [
  {
    title: 'General',
    settings: [
      {
        id: 'arm64',
        label: 'ARM64 architecture',
        description: 'Use ARM64 instead of x86_64 (default).',
      },
      {
        id: 'customRole',
        label: 'Custom execution role',
        description:
          'Use custom execution role instead of new role with basic Lambda permissions (default).',
      },
    ],
  },
  {
    title: 'Networking',
    settings: [
      { id: 'functionUrl', label: 'Function URL', description: 'Assign HTTP(S) endpoints.' },
      {
        id: 'tenantIsolation',
        label: 'Tenant isolation mode',
        description:
          'Guarantee separate execution environments for each tenant invoking the function.',
        isFixedAtCreation: true,
      },
      {
        id: 'vpc',
        label: 'VPC',
        description: 'Connect to a VPC to securely access private resources.',
      },
    ],
  },
  {
    title: 'Security & governance',
    settings: [
      {
        id: 'codeSigning',
        label: 'Code signing',
        description: 'Ensure only trusted code is deployed.',
      },
      {
        id: 'kms',
        label: 'Encryption with AWS KMS',
        description: 'Use your own KMS key to encrypt deployment package.',
      },
      { id: 'tags', label: 'Tags', description: 'Organize your function using labels.' },
    ],
  },
];

interface CustomSettingsProps {
  draft: FunctionDraft;
  onToggle: (setting: SettingId, isOn: boolean) => void;
}

function SettingCards({
  settings,
  draft,
  onToggle,
}: CustomSettingsProps & { settings: Setting[] }) {
  return (
    <ColumnLayout columns={2}>
      {settings.map((setting) => (
        <ToggleCard
          key={setting.id}
          label={setting.label}
          description={setting.description}
          checked={isSettingOn(draft, setting.id)}
          disabledReason={blockedReason(draft, setting.id)}
          isFixedAtCreation={setting.isFixedAtCreation}
          onChange={(isOn) => onToggle(setting.id, isOn)}
        />
      ))}
    </ColumnLayout>
  );
}

/** "Custom settings": each toggle adds a container with its fields below. */
export function CustomSettings({ draft, onToggle }: CustomSettingsProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Custom settings" />}>
          Custom settings
        </Header>
      }
      footer={
        <Box variant="small" color="text-body-secondary">
          <Icon name="lock-private" /> Settings marked with this icon cannot be added or removed
          after the function is created. All other settings can be changed later.
        </Box>
      }
    >
      <SpaceBetween size="m">
        <SettingCards settings={TOP_SETTINGS} draft={draft} onToggle={onToggle} />
        <ExpandableSection
          headerText="Additional settings"
          headerDescription="Customize your function architecture, execution role, HTTP(S) endpoints, tenant isolation mode, VPC, code signing, KMS key, and tags."
        >
          <SpaceBetween size="l">
            {ADDITIONAL_SETTINGS.map(({ title, settings }) => (
              <SpaceBetween key={title} size="s">
                <Header variant="h3" info={<InfoLink topic={title} />}>
                  {title}
                </Header>
                <SettingCards settings={settings} draft={draft} onToggle={onToggle} />
              </SpaceBetween>
            ))}
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
