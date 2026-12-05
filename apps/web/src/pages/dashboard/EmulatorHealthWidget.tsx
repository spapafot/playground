import Box from '@cloudscape-design/components/box';
import Icon, { type IconProps } from '@cloudscape-design/components/icon';
import Link from '@cloudscape-design/components/link';
import type { ReactNode } from 'react';

import { useEmulatorConnection, useHealth, type EmulatorConnectionState } from '../../api/queries';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../config';
import { AWS_EMULATOR_URL } from '../../shell/HelpMenu';
import { formatRegionName } from '../../shell/regions';
import { EmulatorHealthHelp } from './ConsoleHomeHelp';
import { WIDGET_CATALOG } from './widget-catalog';
import { WidgetFrame, type WidgetProps } from './WidgetFrame';

const TITLE = WIDGET_CATALOG.emulatorHealth.title;

interface HealthSectionProps {
  label: string;
  value: ReactNode;
  /** Right-aligned context, like the console's "Past 7 days". */
  note?: string;
  children?: ReactNode;
}

/** One block of the console's AWS Health widget: label, large value, note on the right. */
function HealthSection({ label, value, note, children }: HealthSectionProps) {
  return (
    <div className="playground-health-section">
      <div className="playground-health-label">{label}</div>
      <div className="playground-health-row">
        <span className="playground-health-value">{value}</span>
        {note && <span className="playground-health-note">{note}</span>}
      </div>
      {children}
    </div>
  );
}

const CONNECTION_STATUSES: Record<
  EmulatorConnectionState,
  { icon: IconProps.Name; variant: IconProps.Variant; label: string }
> = {
  checking: { icon: 'status-pending', variant: 'subtle', label: 'Connecting' },
  connected: { icon: 'status-positive', variant: 'success', label: 'Connected' },
  disconnected: { icon: 'status-negative', variant: 'error', label: 'Disconnected' },
};

/** A status indicator at the size of the widget's values, which StatusIndicator cannot do. */
function ConnectionStatus({ state }: { state: EmulatorConnectionState }) {
  const status = CONNECTION_STATUSES[state];
  return (
    <span className={`playground-health-status playground-health-status-${state}`}>
      <Icon name={status.icon} variant={status.variant} size="medium" />
      {status.label}
    </span>
  );
}

function formatLastChecked(updatedAt: number): string | undefined {
  return updatedAt > 0 ? `Last checked ${new Date(updatedAt).toLocaleTimeString()}` : undefined;
}

export function EmulatorHealthWidget({ onRemove }: WidgetProps) {
  const connection = useEmulatorConnection();
  const { dataUpdatedAt, errorUpdatedAt } = useHealth();
  const { health } = connection;
  const regionCode = health?.region ?? DEFAULT_REGION;
  const showsError = connection.state === 'disconnected' && connection.reason;

  return (
    <WidgetFrame
      title={TITLE}
      helpContent={<EmulatorHealthHelp />}
      footer={
        <Box textAlign="center">
          <Link external href={AWS_EMULATOR_URL}>
            Go to AWS Emulator
          </Link>
        </Box>
      }
      onRemove={onRemove}
    >
      <div data-testid="emulator-health">
        <HealthSection
          label="Status"
          value={<ConnectionStatus state={connection.state} />}
          note={formatLastChecked(Math.max(dataUpdatedAt, errorUpdatedAt))}
        >
          {showsError && (
            <Box color="text-status-error" margin={{ top: 'xxs' }}>
              {connection.reason}
            </Box>
          )}
        </HealthSection>
        <HealthSection label="Endpoint" value={health?.endpoint ?? EMPTY_VALUE} />
        <HealthSection label="Region" value={regionCode} note={formatRegionName(regionCode)} />
        <HealthSection label="Account ID" value={health?.accountId ?? EMPTY_VALUE} />
      </div>
    </WidgetFrame>
  );
}
