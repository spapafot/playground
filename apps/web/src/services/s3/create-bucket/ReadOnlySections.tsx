import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import {
  BLOCK_ALL_PUBLIC_ACCESS_LABEL,
  PUBLIC_ACCESS_SETTINGS,
} from '../permissions/public-access-settings';
import { DEFAULT_ENCRYPTION_DESCRIPTION } from '../properties/property-descriptions';
import { formatEncryptionType } from '../s3-format';
import type { EncryptionType } from '../s3-types';

/*
 * The emulator API does not take these settings at bucket creation, so the sections show the
 * console's defaults with the controls disabled.
 */

const TILE_COLUMNS = 2;
const ACLS_DISABLED = 'acls-disabled';
const DEFAULT_ENCRYPTION_TYPE: EncryptionType = 'AES256';
const ENCRYPTION_TYPES: EncryptionType[] = ['AES256', 'aws:kms', 'aws:kms:dsse'];
const BUCKET_KEY_ENABLED = 'enable';

export function ObjectOwnershipSection() {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Object Ownership" />}
          description={
            'Control ownership of objects written to this bucket from other AWS accounts and ' +
            'the use of access control lists (ACLs). Object ownership determines who can ' +
            'specify access to objects.'
          }
        >
          Object Ownership
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Tiles
          value={ACLS_DISABLED}
          columns={TILE_COLUMNS}
          ariaLabel="Object Ownership"
          items={[
            {
              value: ACLS_DISABLED,
              label: 'ACLs disabled (recommended)',
              description:
                'All objects in this bucket are owned by this account. Access to this bucket ' +
                'and its objects is specified using only policies.',
              disabled: true,
            },
            {
              value: 'acls-enabled',
              label: 'ACLs enabled',
              description:
                'Objects in this bucket can be owned by other AWS accounts. Access to this ' +
                'bucket and its objects can be specified using ACLs.',
              disabled: true,
            },
          ]}
        />
        <div>
          <Box variant="awsui-key-label">Object Ownership</Box>
          <div>Bucket owner enforced</div>
        </div>
      </SpaceBetween>
    </Container>
  );
}

export function BlockPublicAccessSection() {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Public access is granted to buckets and objects through access control lists ' +
            '(ACLs), bucket policies, access point policies, or all. In order to ensure that ' +
            'public access to this bucket and its objects is blocked, turn on Block all public ' +
            'access. These settings apply only to this bucket and its access points. AWS ' +
            'recommends that you turn on Block all public access, but before applying any of ' +
            'these settings, ensure that your applications will work correctly without public ' +
            'access. If you require some level of public access to this bucket or objects ' +
            'within, you can customize the individual settings below to suit your specific ' +
            'storage use cases.'
          }
        >
          Block Public Access settings for this bucket
        </Header>
      }
    >
      <SpaceBetween size="s">
        <Checkbox
          checked
          disabled
          description={
            'Turning this setting on is the same as turning on all four settings below. Each ' +
            'of the following settings are independent of one another.'
          }
        >
          {BLOCK_ALL_PUBLIC_ACCESS_LABEL}
        </Checkbox>
        <Box margin={{ left: 'xl' }}>
          <SpaceBetween size="s">
            {PUBLIC_ACCESS_SETTINGS.map((setting) => (
              <Checkbox key={setting.id} checked disabled description={setting.description}>
                {setting.label}
              </Checkbox>
            ))}
          </SpaceBetween>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

export function DefaultEncryptionSection() {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Default encryption" />}
          description={DEFAULT_ENCRYPTION_DESCRIPTION}
        >
          Default encryption
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Encryption type" info={<InfoLink topic="Encryption type" />}>
          <RadioGroup
            value={DEFAULT_ENCRYPTION_TYPE}
            ariaLabel="Encryption type"
            items={ENCRYPTION_TYPES.map((type) => ({
              value: type,
              label: formatEncryptionType(type),
              disabled: true,
            }))}
          />
        </FormField>
        <FormField
          label="Bucket Key"
          description={
            'Using an S3 Bucket Key for SSE-KMS reduces encryption costs by lowering calls to ' +
            "AWS KMS. S3 Bucket Keys aren't supported for DSSE-KMS."
          }
        >
          <RadioGroup
            value={BUCKET_KEY_ENABLED}
            ariaLabel="Bucket Key"
            items={[
              { value: 'disable', label: 'Disable', disabled: true },
              { value: BUCKET_KEY_ENABLED, label: 'Enable', disabled: true },
            ]}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
