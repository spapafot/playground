import { useCallback, useId, useState } from 'react';

import { CaretIcon } from './CaretIcon';
import { findRegionLocation, formatRegionName, GLOBAL_REGION_LABEL } from './regions';
import { useDismissablePopup } from './use-dismissable-popup';

interface RegionMenuProps {
  regionCode: string;
  /** Name of the open service when it is a global one, whose pages belong to no Region. */
  globalServiceName?: string | undefined;
}

/**
 * Region selector of the top bar. The emulator serves a single Region, so the list is
 * read-only: it names the Region and explains why there is no other choice. On the pages of a
 * global service it reads "Global", as in the console.
 */
export function RegionMenu({ regionCode, globalServiceName }: RegionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);
  const panelId = useId();
  const label = globalServiceName ? GLOBAL_REGION_LABEL : formatRegionName(regionCode);
  const region = findRegionLocation(regionCode);

  return (
    <div className="playground-top-nav-popup playground-region-menu" ref={containerRef}>
      <button
        type="button"
        className="playground-top-nav-menu-trigger"
        aria-label={`Regions (${label})`}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span>{label}</span>
        <CaretIcon />
      </button>
      {isOpen && (
        <div
          id={panelId}
          className="playground-top-nav-panel playground-region-menu-panel"
          role="group"
          aria-label="Regions"
        >
          <div className="playground-region-menu-group">{region?.geography ?? 'Region'}</div>
          <ul className="playground-region-menu-list">
            <li className="playground-region-menu-item" aria-current="true">
              <span>{region?.location ?? regionCode}</span>
              <span className="playground-region-menu-code">{regionCode}</span>
            </li>
          </ul>
          <p className="playground-region-menu-note">
            {globalServiceName && `${globalServiceName} is a global service: it needs no Region. `}
            The emulator runs in this Region only, so there is no other Region to choose.
          </p>
        </div>
      )}
    </div>
  );
}
