import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import { Link } from 'react-router-dom';

import { useEmulatorConnection, type EmulatorConnectionState } from '../api/queries';
import { DEFAULT_REGION, PRODUCT_NAME } from '../config';
import type { ServiceDefinition } from '../services/types';
import { AccountMenu } from './AccountMenu';
import { HelpMenu } from './HelpMenu';
import { PlaygroundLogo } from './PlaygroundLogo';
import { RegionMenu } from './RegionMenu';
import { isGlobalService } from './regions';
import { ServiceSearch } from './ServiceSearch';
import { ServicesMenu } from './ServicesMenu';

import './shell.css';

export const TOP_NAV_ELEMENT_ID = 'playground-top-nav';

const CONNECTION_INDICATORS: Record<
  EmulatorConnectionState,
  { type: StatusIndicatorProps.Type; label: string }
> = {
  checking: { type: 'loading', label: 'Connecting' },
  connected: { type: 'success', label: 'Connected' },
  disconnected: { type: 'error', label: 'Disconnected' },
};

/**
 * The console's global bar without its AWS-only items: no assistant, CloudShell,
 * notifications or settings buttons, because Playground has nothing behind them. The emulator
 * connection status takes the place of those icon buttons.
 */
export function TopNav({ activeService }: { activeService: ServiceDefinition | undefined }) {
  const { state, health } = useEmulatorConnection();
  const indicator = CONNECTION_INDICATORS[state];

  return (
    <header id={TOP_NAV_ELEMENT_ID} className="playground-top-nav">
      <nav className="playground-top-nav-bar" aria-label="Global">
        <Link
          to="/"
          className="playground-top-nav-home playground-top-nav-divided"
          aria-label={`${PRODUCT_NAME} home`}
        >
          <PlaygroundLogo />
        </Link>
        <ServicesMenu />
        <div className="playground-top-nav-search" role="search">
          <ServiceSearch />
        </div>
        <div className="playground-top-nav-utilities">
          <span
            className="playground-top-nav-status playground-top-nav-divided"
            title="Emulator connection"
          >
            <StatusIndicator type={indicator.type}>{indicator.label}</StatusIndicator>
          </span>
          <div className="playground-top-nav-divided">
            <HelpMenu />
          </div>
          <RegionMenu
            regionCode={health?.region ?? DEFAULT_REGION}
            globalServiceName={
              isGlobalService(activeService?.id) ? activeService?.fullName : undefined
            }
          />
          <AccountMenu health={health} />
        </div>
      </nav>
    </header>
  );
}
