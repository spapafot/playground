import Box from '@cloudscape-design/components/box';
import SideNavigation from '@cloudscape-design/components/side-navigation';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { AsyncInvocationSection } from '../async-invocation/AsyncInvocationSection';
import { DestinationsSection } from '../async-invocation/DestinationsSection';
import { ConcurrencySection } from '../concurrency/ConcurrencySection';
import { TagsSection } from '../settings/TagsSection';
import { VpcSection } from '../settings/VpcSection';
import { RdsDatabasesSection } from '../rds-databases/RdsDatabasesSection';
import { MonitoringToolsSection } from '../settings/MonitoringToolsSection';
import { CodeSigningSection } from '../code-signing/CodeSigningSection';
import { FileSystemsSection } from '../settings/FileSystemsSection';
import { StateMachinesSection } from '../settings/StateMachinesSection';
import { lambdaPaths, SUBTAB_SEARCH_PARAM, type ConfigurationSectionId } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { EnvironmentVariablesSection } from './EnvironmentVariablesSection';
import { FunctionUrlSection } from './FunctionUrlSection';
import { GeneralConfigurationSection } from './GeneralConfigurationSection';
import { PermissionsSection } from './PermissionsSection';
import { TriggersSection } from '../triggers/TriggersSection';
import './configuration.css';

export interface ConfigurationTabProps {
  functionDetail: FunctionDetail;
  /** A published version: its own triggers, permissions and destinations, the rest read-only. */
  version?: string;
}

// The console's order
const SECTIONS: { id: ConfigurationSectionId; text: string }[] = [
  { id: 'general', text: 'General configuration' },
  { id: 'triggers', text: 'Triggers' },
  { id: 'permissions', text: 'Permissions' },
  { id: 'destinations', text: 'Destinations' },
  { id: 'url', text: 'Function URL' },
  { id: 'envVars', text: 'Environment variables' },
  { id: 'tags', text: 'Tags' },
  { id: 'vpc', text: 'VPC' },
  { id: 'rdsDatabases', text: 'RDS databases' },
  { id: 'monitoringTools', text: 'Monitoring and operations tools' },
  { id: 'concurrency', text: 'Concurrency and recursion detection' },
  { id: 'asyncInvoke', text: 'Asynchronous invocation' },
  { id: 'codeSigning', text: 'Code signing' },
  { id: 'fileSystems', text: 'File systems' },
  { id: 'stateMachines', text: 'State machines' },
];
const DEFAULT_SECTION: ConfigurationSectionId = 'general';
/**
 * A published version's code and settings are frozen and shown read-only. Its triggers,
 * resource-based policy, destinations and asynchronous invocation settings are its own.
 */
const VERSION_SECTIONS: ConfigurationSectionId[] = [
  'general',
  'triggers',
  'permissions',
  'destinations',
  'envVars',
  'vpc',
  'monitoringTools',
  'asyncInvoke',
  'fileSystems',
];

function sectionsFor(version: string | undefined) {
  return version ? SECTIONS.filter((section) => VERSION_SECTIONS.includes(section.id)) : SECTIONS;
}

function SectionContent({
  section,
  functionDetail,
  version,
}: {
  section: ConfigurationSectionId;
  functionDetail: FunctionDetail;
  version: string | undefined;
}) {
  const readOnly = version !== undefined;
  switch (section) {
    case 'triggers':
      return <TriggersSection functionDetail={functionDetail} version={version} />;
    case 'permissions':
      return <PermissionsSection functionDetail={functionDetail} version={version} />;
    case 'url':
      return <FunctionUrlSection functionDetail={functionDetail} />;
    case 'destinations':
      return <DestinationsSection functionName={functionDetail.functionName} version={version} />;
    case 'asyncInvoke':
      return (
        <AsyncInvocationSection functionName={functionDetail.functionName} version={version} />
      );
    case 'tags':
      return <TagsSection functionName={functionDetail.functionName} />;
    case 'vpc':
      return <VpcSection functionDetail={functionDetail} readOnly={readOnly} />;
    case 'rdsDatabases':
      return <RdsDatabasesSection functionName={functionDetail.functionName} />;
    case 'monitoringTools':
      return <MonitoringToolsSection functionDetail={functionDetail} readOnly={readOnly} />;
    case 'codeSigning':
      return <CodeSigningSection functionName={functionDetail.functionName} />;
    case 'fileSystems':
      return <FileSystemsSection functionDetail={functionDetail} readOnly={readOnly} />;
    case 'stateMachines':
      return <StateMachinesSection functionName={functionDetail.functionName} />;
    case 'concurrency':
      return <ConcurrencySection functionName={functionDetail.functionName} />;
    case 'envVars':
      return <EnvironmentVariablesSection functionDetail={functionDetail} readOnly={readOnly} />;
    default:
      return <GeneralConfigurationSection functionDetail={functionDetail} readOnly={readOnly} />;
  }
}

export function ConfigurationTab({ functionDetail, version }: ConfigurationTabProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sections = sectionsFor(version);
  const requested = searchParams.get(SUBTAB_SEARCH_PARAM);
  const section = sections.find((item) => item.id === requested)?.id ?? DEFAULT_SECTION;
  const hrefOf = (id: ConfigurationSectionId) =>
    lambdaPaths.configuration(functionDetail.functionName, id, version);

  return (
    <div className="lambda-config-layout">
      <div className="lambda-config-nav">
        <SideNavigation
          header={{ text: 'Configuration', href: hrefOf(DEFAULT_SECTION) }}
          activeHref={hrefOf(section)}
          items={sections.map((item) => ({ type: 'link', text: item.text, href: hrefOf(item.id) }))}
          onFollow={(event) => {
            event.preventDefault();
            navigate(event.detail.href, { replace: true });
          }}
        />
      </div>
      <Box>
        <SectionContent section={section} functionDetail={functionDetail} version={version} />
      </Box>
    </div>
  );
}
