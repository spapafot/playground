import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { SettingsSection } from '../components/SettingsSection';
import type { PublicAccessBlock, Section } from '../s3-types';
import { BLOCK_ALL_PUBLIC_ACCESS_LABEL, PUBLIC_ACCESS_SETTINGS } from './public-access-settings';

const DESCRIPTION =
  'Public access is granted to buckets and objects through access control lists (ACLs), bucket ' +
  'policies, access point policies, or all. In order to ensure that public access to all your ' +
  'S3 buckets and objects is blocked, turn on Block all public access. These settings apply ' +
  'only to this bucket and its access points. AWS recommends that you turn on Block all public ' +
  'access, but before applying any of these settings, ensure that your applications will work ' +
  'correctly without public access. If you require some level of public access to your buckets ' +
  'or objects within, you can customize the individual settings below to suit your specific ' +
  'storage use cases.';

/** A bucket without a configuration blocks nothing. */
const NOT_CONFIGURED: PublicAccessBlock = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

function blocksAllPublicAccess(settings: PublicAccessBlock): boolean {
  return PUBLIC_ACCESS_SETTINGS.every((setting) => settings[setting.id]);
}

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

export function PublicAccessSection({ section }: { section: Section<PublicAccessBlock | null> }) {
  const settings = section.status === 'ok' ? (section.value ?? NOT_CONFIGURED) : null;

  return (
    <Container
      header={
        <Header variant="h2" description={DESCRIPTION} actions={<Button disabled>Edit</Button>}>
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
            {blocksAllPublicAccess(value ?? NOT_CONFIGURED) ? (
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
