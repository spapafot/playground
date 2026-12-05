import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { SettingsSection } from '../components/SettingsSection';
import type { Section, TagMap } from '../s3-types';
import { UserDefinedTagsTable } from './UserDefinedTagsTable';

const TAGS_DESCRIPTION =
  'You can use tags to track storage costs, organize general purpose buckets, and specify ' +
  'permissions for a general purpose bucket. AWS-generated tags are created by AWS and are ' +
  'read-only.';

interface TagsSectionProps {
  bucketName: string;
  section: Section<TagMap>;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function TagsSection({ bucketName, section, isRefreshing, onRefresh }: TagsSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={TAGS_DESCRIPTION}>
          Tags
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(tags) => (
          <UserDefinedTagsTable
            bucketName={bucketName}
            tags={tags}
            isRefreshing={isRefreshing}
            onRefresh={onRefresh}
          />
        )}
      </SettingsSection>
    </Container>
  );
}
