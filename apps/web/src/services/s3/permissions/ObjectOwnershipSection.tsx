import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { SettingsSection } from '../components/SettingsSection';
import { formatOwnership } from '../s3-format';
import type { Section } from '../s3-types';

/** S3 applies this rule to every bucket that has no explicit ownership controls. */
const DEFAULT_OWNERSHIP = 'BucketOwnerEnforced';

const ACLS_DISABLED_TEXT =
  'ACLs are disabled. All objects in this bucket are owned by this account. Access to this ' +
  'bucket and its objects is specified using only policies.';
const ACLS_ENABLED_TEXT =
  'ACLs are enabled. Objects in this bucket can be owned by other AWS accounts. Access to this ' +
  'bucket and its objects can be specified using ACLs.';

export function ObjectOwnershipSection({ section }: { section: Section<string | null> }) {
  return (
    <Container
      header={
        <Header variant="h2" actions={<Button disabled>Edit</Button>}>
          Object Ownership
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(value) => {
          const ownership = value ?? DEFAULT_OWNERSHIP;
          return (
            <KeyValuePairs
              items={[
                {
                  label: 'Object Ownership',
                  value: (
                    <>
                      <div>{formatOwnership(ownership)}</div>
                      <Box variant="small">
                        {ownership === DEFAULT_OWNERSHIP ? ACLS_DISABLED_TEXT : ACLS_ENABLED_TEXT}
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
