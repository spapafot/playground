import Box from '@cloudscape-design/components/box';

/** The console's empty state of a list that shows only a bold title ("No event found"). */
export function TitleOnlyEmptyState({ title }: { title: string }) {
  return (
    <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
      <Box variant="strong" color="inherit">
        {title}
      </Box>
    </Box>
  );
}
