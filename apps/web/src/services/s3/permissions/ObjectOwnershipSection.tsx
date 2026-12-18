import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { EditSettingButton } from '../components/EditSettingButton';
import { SettingsSection } from '../components/SettingsSection';
import { formatOwnership } from '../s3-format';
import type { ObjectOwnership, Section } from '../s3-types';
import { ACLS_DISABLED_OWNERSHIP } from './object-ownership';
import { OWNERSHIP_DESCRIPTION } from './permission-descriptions';

const ACLS_DISABLED_TEXT =
  'ACLs are disabled. All objects in this bucket are owned by this account. Access to this ' +
  'bucket and its objects is specified using only policies.';
const ACLS_ENABLED_TEXT =
  'ACLs are enabled. Objects in this bucket can be owned by other AWS accounts. Access to this ' +
  'bucket and its objects can be specified using ACLs.';

interface ObjectOwnershipSectionProps {
  bucketName: string;
  section: Section<ObjectOwnership | null>;
}

export function ObjectOwnershipSection({ bucketName, section }: ObjectOwnershipSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={OWNERSHIP_DESCRIPTION}
          actions={
            <EditSettingButton
              bucketName={bucketName}
              settingId="oo"
              settingName="Object Ownership"
            />
          }
        >
          Object Ownership
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(value) => {
          const ownership = value ?? ACLS_DISABLED_OWNERSHIP;
          return (
            <KeyValuePairs
              items={[
                {
                  label: 'Object Ownership',
                  value: (
                    <>
                      <div>{formatOwnership(ownership)}</div>
                      <Box variant="small">
                        {ownership === ACLS_DISABLED_OWNERSHIP
                          ? ACLS_DISABLED_TEXT
                          : ACLS_ENABLED_TEXT}
                      </Box>
                    </>
                  ),
                },
              ]}
            />
          );
        }}
      </SettingsSection>
    </Container>
  );
}
