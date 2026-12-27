import Link from '@cloudscape-design/components/link';
import { useContext } from 'react';

import { HelpPanelContext } from '../shell/help-panel';

/**
 * The console pairs most headings with an "Info" link that opens a help panel. The text of the
 * topic is in src/shell/help-topics/<service id>.ts; without one the panel shows the default help
 * of the service. Outside the app shell (isolated component tests) there is no panel to open, so
 * the link does nothing.
 */
export function InfoLink({ topic }: { topic: string }) {
  const helpPanel = useContext(HelpPanelContext);

  return (
    <Link
      variant="info"
      ariaLabel={`Info: ${topic}`}
      onFollow={() => helpPanel?.openTopicHelp(topic)}
    >
      Info
    </Link>
  );
}
