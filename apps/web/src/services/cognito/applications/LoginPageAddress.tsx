import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';

/** The console links to the page; the emulator refuses requests that come from another site. */
export function LoginPageAddress({ url }: { url: string }) {
  return (
    <SpaceBetween size="xxs">
      <CopyableValue label="Login page URL" value={url} />
      <Box variant="small" color="text-body-secondary">
        Copy the URL and paste it into the address bar of a new tab. The emulator refuses to open
        the page from a link on another site.
      </Box>
    </SpaceBetween>
  );
}
