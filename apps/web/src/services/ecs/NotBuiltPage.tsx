import Box from '@cloudscape-design/components/box';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

/** Stands in for an ECS page until its area is built; no route keeps it once ECS ships. */
export function NotBuiltPage() {
  return (
    <ContentLayout header={<Header variant="h1">Elastic Container Service</Header>}>
      <Box>This page is not built yet.</Box>
    </ContentLayout>
  );
}
