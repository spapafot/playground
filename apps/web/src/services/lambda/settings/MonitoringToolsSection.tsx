import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { SettingsContainer } from '../components/SettingsContainer';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';

/** Configuration > Monitoring and operations tools. */
export function MonitoringToolsSection({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  readOnly?: boolean;
}) {
  const { functionName, logGroup } = functionDetail;
  return (
    <SpaceBetween size="l">
      <SettingsContainer
        title="Logging configuration"
        columns={4}
        editHref={readOnly ? undefined : lambdaPaths.editLogging(functionName)}
        editAriaLabel="Edit logging configuration"
        items={[
          { label: 'Log format', value: functionDetail.logFormat ?? 'Text' },
          {
            label: 'Application log level',
            value: functionDetail.applicationLogLevel ?? EMPTY_VALUE,
          },
          { label: 'System log level', value: functionDetail.systemLogLevel ?? EMPTY_VALUE },
          {
            label: 'CloudWatch log group',
            value: <RouterLink href={externalPaths.logGroup(logGroup)}>{logGroup}</RouterLink>,
          },
        ]}
      />
      <SettingsContainer
        title="Additional monitoring tools"
        columns={1}
        editHref={readOnly ? undefined : lambdaPaths.editMonitoringTools(functionName)}
        editAriaLabel="Edit additional monitoring tools"
        items={[
          {
            label: 'Lambda service traces',
            value: functionDetail.tracingMode === 'Active' ? 'Enabled' : 'Not enabled',
          },
        ]}
      />
    </SpaceBetween>
  );
}
