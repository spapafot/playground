import Box from '@cloudscape-design/components/box';
import SideNavigation from '@cloudscape-design/components/side-navigation';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { AsyncInvocationSection } from '../async-invocation/AsyncInvocationSection';
import { DestinationsSection } from '../async-invocation/DestinationsSection';
import { ConcurrencySection } from '../concurrency/ConcurrencySection';
import { lambdaPaths, SUBTAB_SEARCH_PARAM, type ConfigurationSectionId } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';
import { EnvironmentVariablesSection } from './EnvironmentVariablesSection';
import { FunctionUrlSection } from './FunctionUrlSection';
import { GeneralConfigurationSection } from './GeneralConfigurationSection';
import { PermissionsSection } from './PermissionsSection';
import { TriggersSection } from './TriggersSection';
import './configuration.css';

export interface ConfigurationTabProps {
  functionDetail: FunctionDetail;
}

// The console's order
const SECTIONS: { id: ConfigurationSectionId; text: string }[] = [
  { id: 'general', text: 'General configuration' },
  { id: 'triggers', text: 'Triggers' },
  { id: 'permissions', text: 'Permissions' },
  { id: 'destinations', text: 'Destinations' },
  { id: 'url', text: 'Function URL' },
  { id: 'envVars', text: 'Environment variables' },
  { id: 'concurrency', text: 'Concurrency and recursion detection' },
  { id: 'asyncInvoke', text: 'Asynchronous invocation' },
];
const DEFAULT_SECTION: ConfigurationSectionId = 'general';

function isSectionId(value: string | null): value is ConfigurationSectionId {
  return SECTIONS.some((section) => section.id === value);
}

function SectionContent({
  section,
  functionDetail,
}: {
  section: ConfigurationSectionId;
  functionDetail: FunctionDetail;
}) {
  switch (section) {
    case 'triggers':
      return <TriggersSection functionDetail={functionDetail} />;
    case 'permissions':
      return <PermissionsSection functionDetail={functionDetail} />;
    case 'url':
      return <FunctionUrlSection functionDetail={functionDetail} />;
    case 'destinations':
      return <DestinationsSection functionName={functionDetail.functionName} />;
    case 'asyncInvoke':
      return <AsyncInvocationSection functionName={functionDetail.functionName} />;
    case 'concurrency':
      return <ConcurrencySection functionName={functionDetail.functionName} />;
    case 'envVars':
      return <EnvironmentVariablesSection functionDetail={functionDetail} />;
    default:
      return <GeneralConfigurationSection functionDetail={functionDetail} />;
  }
}

export function ConfigurationTab({ functionDetail }: ConfigurationTabProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requested = searchParams.get(SUBTAB_SEARCH_PARAM);
  const section = isSectionId(requested) ? requested : DEFAULT_SECTION;
  const hrefOf = (id: ConfigurationSectionId) =>
    lambdaPaths.function(functionDetail.functionName, 'configure', id);

  return (
    <div className="lambda-config-layout">
      <div className="lambda-config-nav">
        <SideNavigation
          header={{ text: 'Configuration', href: hrefOf(DEFAULT_SECTION) }}
          activeHref={hrefOf(section)}
          items={SECTIONS.map((item) => ({ type: 'link', text: item.text, href: hrefOf(item.id) }))}
          onFollow={(event) => {
            event.preventDefault();
            navigate(event.detail.href, { replace: true });
          }}
        />
      </div>
      <Box>
        <SectionContent section={section} functionDetail={functionDetail} />
      </Box>
    </div>
  );
}
