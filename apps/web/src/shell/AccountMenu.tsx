import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import { useCallback, useId, useState } from 'react';

import type { Health } from '../api/types';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION, EMPTY_VALUE } from '../config';
import { describeCaller } from './caller-identity';
import { CaretIcon } from './CaretIcon';
import { formatRegionName } from './regions';
import { useDismissablePopup } from './use-dismissable-popup';

const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const ACCOUNT_ID_GROUP = /(\d{4})(?=\d)/g;

/** The console's account menu writes account IDs in groups of four: "0000-0000-0000". */
function formatAccountId(accountId: string): string {
  return ACCOUNT_ID_PATTERN.test(accountId)
    ? accountId.replace(ACCOUNT_ID_GROUP, '$1-')
    : accountId;
}

/** The endpoint without its scheme keeps the second line of the label short. */
function formatEndpointHost(endpoint: string | undefined): string {
  if (!endpoint) {
    return EMPTY_VALUE;
  }
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}

function CopyableField({ label, value }: { label: string; value: string }) {
  return (
    <div className="playground-account-menu-field">
      <div className="playground-account-menu-label">{label}</div>
      <CopyToClipboard
        variant="inline"
        textToCopy={value}
        copyButtonAriaLabel={`Copy ${label}`}
        copySuccessText={`${label} copied`}
        copyErrorText={`Failed to copy ${label}`}
      />
    </div>
  );
}

function TextField({ label, value }: { label: string; value: string }) {
  return (
    <div className="playground-account-menu-field">
      <div className="playground-account-menu-label">{label}</div>
      {value}
    </div>
  );
}

/**
 * Account menu of the top bar. The label has the console's two lines: the account on top and,
 * where the console names the signed-in role, the emulator endpoint, since Playground has no
 * sign-in. The menu itself only shows facts, such as the identity whose keys the API uses.
 */
export function AccountMenu({ health }: { health: Health | undefined }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => setIsOpen(false), []);
  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);
  const panelId = useId();
  const accountId = health?.accountId ?? DEFAULT_ACCOUNT_ID;
  const regionCode = health?.region ?? DEFAULT_REGION;
  const caller = describeCaller(health?.userArn);

  return (
    <div className="playground-top-nav-popup" ref={containerRef}>
      <button
        type="button"
        className="playground-account-menu-trigger"
        aria-label={`Account ${accountId}`}
        title={health?.endpoint ? `${accountId} @ ${health.endpoint}` : accountId}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span className="playground-account-menu-account">
          {accountId}
          <CaretIcon />
        </span>
        <span className="playground-account-menu-endpoint">
          {formatEndpointHost(health?.endpoint)}
        </span>
      </button>
      {isOpen && (
        <div
          id={panelId}
          className="playground-top-nav-panel playground-account-menu-panel"
          role="group"
          aria-label="Account details"
        >
          <CopyableField label="Account ID" value={formatAccountId(accountId)} />
          {caller && <CopyableField label={caller.label} value={caller.name} />}
          <TextField label="Region" value={`${formatRegionName(regionCode)} (${regionCode})`} />
          {health?.endpoint ? (
            <CopyableField label="Endpoint" value={health.endpoint} />
          ) : (
            <TextField label="Endpoint" value={EMPTY_VALUE} />
          )}
        </div>
      )}
    </div>
  );
}
