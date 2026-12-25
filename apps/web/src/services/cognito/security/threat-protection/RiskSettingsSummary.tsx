import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { ValueList } from '../../authentication/components/ValueList';
import type { RiskSettings } from '../security-types';
import {
  formatCompromisedCredentials,
  formatRiskResponse,
  RISK_LEVEL_LABELS,
  RISK_LEVELS,
} from './threat-protection-format';

const COLUMNS = 3;

export function RiskSettingsSummary({ settings }: { settings: RiskSettings }) {
  const compromised = formatCompromisedCredentials(settings);
  return (
    <KeyValuePairs
      columns={COLUMNS}
      items={[
        {
          type: 'group',
          title: 'Compromised credentials',
          items: [
            { label: 'Event detection', value: compromised.events },
            { label: 'Compromised credentials response', value: compromised.response },
          ],
        },
        {
          type: 'group',
          title: 'Adaptive authentication',
          items: RISK_LEVELS.map((level) => ({
            label: RISK_LEVEL_LABELS[level],
            value: formatRiskResponse(settings[level]),
          })),
        },
        {
          type: 'group',
          title: 'IP address exceptions',
          items: [
            { label: 'Always-allow', value: <ValueList values={settings.allowedIpRanges} /> },
            { label: 'Always-block', value: <ValueList values={settings.blockedIpRanges} /> },
          ],
        },
      ]}
    />
  );
}
