import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { SettingsSection } from '../components/SettingsSection';
import { s3Paths } from '../s3-paths';
import type { BucketVersioning, Section } from '../s3-types';
import { DescribedValue } from './DescribedValue';
import { MFA_DELETE_DESCRIPTION, VERSIONING_DESCRIPTION } from './property-descriptions';

interface VersioningSectionProps {
  bucketName: string;
  section: Section<BucketVersioning>;
}

export function VersioningSection({ bucketName, section }: VersioningSectionProps) {
  const navigate = useNavigate();

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={VERSIONING_DESCRIPTION}
          actions={
            <Button
              ariaLabel="Edit Bucket Versioning"
              onClick={() => navigate(s3Paths.editSetting(bucketName, 'versioning'))}
            >
              Edit
            </Button>
          }
        >
          Bucket Versioning
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(versioning) => (
          <KeyValuePairs
            items={[
              { label: 'Bucket Versioning', value: versioning.status },
              {
                label: 'Multi-factor authentication (MFA) delete',
                value: (
                  <DescribedValue description={MFA_DELETE_DESCRIPTION}>
                    {versioning.mfaDelete}
                  </DescribedValue>
                ),
              },
            ]}
          />
        )}
      </SettingsSection>
    </Container>
  );
}
