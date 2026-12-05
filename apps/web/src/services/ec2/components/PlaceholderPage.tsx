import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

interface PlaceholderPageProps {
  title: string;
}

/**
 * Stands in for an EC2 page until its area is built, so every lazy route resolves from the
 * start. Delete it once no page uses it.
 */
export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <SpaceBetween size="m">
      <Header variant="h1">{title}</Header>
      <Box>This page is being built.</Box>
    </SpaceBetween>
  );
}
