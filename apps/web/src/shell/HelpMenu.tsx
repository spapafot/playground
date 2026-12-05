import Icon from '@cloudscape-design/components/icon';
import { useCallback, useId, useState } from 'react';

import { useHelpPanel } from './help-panel';
import { useDismissablePopup } from './use-dismissable-popup';

export const AWS_EMULATOR_URL = 'https://github.com/aws/aws-emulator';
const AWS_DOCUMENTATION_URL = 'https://docs.aws.amazon.com/';

const EXTERNAL_LINKS = [
  { text: 'AWS Emulator documentation', href: AWS_EMULATOR_URL },
  { text: 'AWS documentation', href: AWS_DOCUMENTATION_URL },
];

/** "Help & support" menu of the top bar: the page's help panel plus documentation links. */
export function HelpMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);
  const { openHelpPanel } = useHelpPanel();
  const panelId = useId();

  function openPageHelp(): void {
    close();
    openHelpPanel();
  }

  return (
    <div className="playground-top-nav-popup" ref={containerRef}>
      <button
        type="button"
        className="playground-top-nav-icon-button"
        aria-label="Help & support"
        title="Help & support"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((current) => !current)}
      >
        <Icon name="support" />
      </button>
      {isOpen && (
        <div id={panelId} className="playground-top-nav-panel playground-help-menu-panel">
          <ul className="playground-help-menu-list" aria-label="Help & support">
            <li>
              <button type="button" className="playground-help-menu-item" onClick={openPageHelp}>
                Help
              </button>
            </li>
            {EXTERNAL_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  className="playground-help-menu-item"
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={close}
                >
                  {link.text}
                  <Icon name="external" size="small" ariaLabel="Opens in a new tab" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
