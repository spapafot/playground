import Box from '@cloudscape-design/components/box';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { RouterLink } from '../components/RouterLink';

export function NotFoundPage() {
  return (
    <ContentLayout header={<Header variant="h1">Page not found</Header>}>
      <Box variant="p">
        This page does not exist. Go back to <RouterLink href="/">Console Home</RouterLink>.
      </Box>
    </ContentLayout>
  );
}
