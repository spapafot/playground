import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

/**
 * Stands in for an area's pages until its builder replaces it, so every registered route
 * imports cleanly. No placeholder is left once the build is done.
 */
export function PlaceholderPage() {
  return (
    <ContentLayout header={<Header variant="h1">Lightsail</Header>}>
      <Alert type="info" header="Being built">
        This Lightsail page is being built on this branch.
      </Alert>
    </ContentLayout>
  );
}
