import Box from '@cloudscape-design/components/box';

/** The console's empty table state on these pages: one bold line, no description or button. */
export function BoldEmptyState({ title }: { title: string }) {
  return (
    <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
      <Box variant="strong" color="inherit">
        {title}
      </Box>
    </Box>
  );
}
