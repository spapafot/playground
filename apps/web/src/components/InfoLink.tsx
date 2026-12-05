import Link from '@cloudscape-design/components/link';
import { useContext } from 'react';

import { HelpPanelContext } from '../shell/help-panel';

/**
 * The console pairs most headings with an "Info" link that opens a help panel. Playground has
 * no topic help yet, so the link opens the page's default help. Outside the app shell (isolated
 * component tests) there is no panel to open, so the link does nothing.
 */
export function InfoLink({ topic }: { topic: string }) {
  const helpPanel = useContext(HelpPanelContext);

  return (
    <Link variant="info" ariaLabel={`Info: ${topic}`} onFollow={() => helpPanel?.openHelpPanel()}>
      Info
    </Link>
  );
}
