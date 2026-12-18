import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EditSettingButton } from '../components/EditSettingButton';
import { SettingsSection } from '../components/SettingsSection';
import type { PublicAccessBlock, Section } from '../s3-types';
import { PUBLIC_ACCESS_DESCRIPTION } from './permission-descriptions';
import {
  BLOCK_ALL_PUBLIC_ACCESS_LABEL,
  BLOCK_NOTHING,
  blocksAllPublicAccess,
  PUBLIC_ACCESS_SETTINGS,
} from './public-access-settings';

function IndividualSettings({ settings }: { settings: PublicAccessBlock }) {
  return (
    <SpaceBetween size="s">
      {PUBLIC_ACCESS_SETTINGS.map((setting) => (
        <Checkbox
          key={setting.id}
          checked={settings[setting.id]}
          disabled
          description={setting.description}
        >
          {setting.label}
        </Checkbox>
      ))}
    </SpaceBetween>
  );
}

interface PublicAccessSectionProps {
  bucketName: string;
  section: Section<PublicAccessBlock | null>;
}

export function PublicAccessSection({ bucketName, section }: PublicAccessSectionProps) {
  const settings = section.status === 'ok' ? (section.value ?? BLOCK_NOTHING) : null;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={PUBLIC_ACCESS_DESCRIPTION}
          actions={
            <EditSettingButton
              bucketName={bucketName}
              settingId="bpa"
              settingName="Block public access (bucket settings)"
            />
          }
        >
          Block public access (bucket settings)
        </Header>
      }
      footer={
        settings && (
          <ExpandableSection
            variant="footer"
            headerText="Individual Block Public Access settings for this bucket"
          >
            <IndividualSettings settings={settings} />
          </ExpandableSection>
        )
      }
    >
      <SettingsSection section={section}>
        {(value) => (
          <SpaceBetween size="xxs">
            <Box>{BLOCK_ALL_PUBLIC_ACCESS_LABEL}</Box>
            {blocksAllPublicAccess(value ?? BLOCK_NOTHING) ? (
              <StatusIndicator type="success">On</StatusIndicator>
            ) : (
              <StatusIndicator type="warning">Off</StatusIndicator>
            )}
          </SpaceBetween>
        )}
      </SettingsSection>
    </Container>
  );
}
