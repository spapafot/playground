import Box from '@cloudscape-design/components/box';
import Spinner from '@cloudscape-design/components/spinner';

/** Centered spinner for pages that cannot render anything until their resource is loaded. */
export function LoadingState({ text }: { text: string }) {
  return (
    <Box textAlign="center" padding={{ vertical: 'xl' }}>
      <Spinner size="large" />
      <Box variant="p" color="text-status-inactive">
        {text}
      </Box>
    </Box>
  );
}
