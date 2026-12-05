import Box from '@cloudscape-design/components/box';

/** A statement identifier in the console's code font, quoted as captured. */
export function SidText({ sid }: { sid: string }) {
  return (
    <Box variant="code" display="inline">
      &apos;{sid}&apos;
    </Box>
  );
}
