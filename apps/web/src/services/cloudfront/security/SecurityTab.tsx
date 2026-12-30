import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { wafKeyFromArn, wafPaths } from '../../waf/waf-paths';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type {
  DistributionDetail,
  ProtectionId,
  Protections,
  ProtectionState,
} from '../cloudfront-types';
import { countryNames, RESTRICTION_LABELS } from './geo-restriction-form';
import { useProtections } from './security-queries';
import { WEB_ACL_LABEL } from './web-acl-form';

const PROTECTION_LABELS: Readonly<Record<ProtectionId, string>> = {
  core: 'Core protections',
  ddos: 'Advanced DDoS protection',
  rateLimiting: 'Rate limiting',
  sql: 'SQL protections',
};

function ProtectionStatus({ state }: { state: ProtectionState }) {
  if (state === 'on') return <StatusIndicator>Enabled</StatusIndicator>;
  return state === 'counting' ? (
    <StatusIndicator type="info">Monitor mode</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Not enabled</StatusIndicator>
  );
}

function WebAclValue({ webAcl, states, ruleCount }: Protections) {
  if (!webAcl) return EMPTY_VALUE;
  const key = wafKeyFromArn(webAcl.arn);
  if (!states || !key) return `${webAcl.name} (not in AWS WAF)`;
  return (
    <>
      <RouterLink href={wafPaths.webAcl(key)}>{webAcl.name}</RouterLink>
      <Box variant="small" color="text-body-secondary" display="block">
        {ruleCount === 1 ? '1 rule' : `${ruleCount} rules`}
      </Box>
    </>
  );
}

function ProtectionValues({ protections }: { protections: Protections }) {
  const ids = Object.keys(PROTECTION_LABELS) as ProtectionId[];
  return (
    <KeyValuePairs
      columns={4}
      items={[
        ...ids.map((id) => ({
          label: PROTECTION_LABELS[id],
          value: <ProtectionStatus state={protections.states?.[id] ?? 'off'} />,
        })),
        { label: WEB_ACL_LABEL, value: <WebAclValue {...protections} /> },
      ]}
    />
  );
}

function WebAclSection({ id }: { id: string }) {
  const navigate = useNavigate();
  const protections = useProtections(id);
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Security - Web Application Firewall (WAF)"
      headerInfo={<InfoLink topic="Security - Web Application Firewall (WAF)" />}
      headerDescription="Keep your application secure from the most common web threats and security vulnerabilities using AWS WAF. Blocked requests are stopped before they reach your web servers."
      headerActions={
        <Button onClick={() => navigate(cloudFrontPaths.editProtections(id))}>
          Enable/Disable protections
        </Button>
      }
    >
      {protections.data ? (
        <ProtectionValues protections={protections.data} />
      ) : protections.error ? (
        <ResourceErrorAlert
          error={protections.error}
          resourceLabel="the protections"
          onRetry={() => void protections.refetch()}
        />
      ) : (
        <StatusIndicator type="loading">Loading protections</StatusIndicator>
      )}
    </ExpandableSection>
  );
}

function GeoRestrictionSection({ id, geoRestriction }: DistributionDetail) {
  const { type, countries } = geoRestriction;
  return (
    <ExpandableSection
      variant="container"
      // As in the console, unless there is something to see
      defaultExpanded={type !== 'none'}
      headerText="CloudFront geographic restrictions"
      headerInfo={<InfoLink topic="CloudFront geographic restrictions" />}
    >
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Type', value: type === 'none' ? 'None' : RESTRICTION_LABELS[type] },
          {
            label: 'Countries',
            info: (
              <RouterLink
                href={cloudFrontPaths.editGeoRestriction(id)}
                ariaLabel="Edit geographic restrictions"
              >
                Edit
              </RouterLink>
            ),
            value: orEmpty(countryNames(countries)),
          },
        ]}
      />
    </ExpandableSection>
  );
}

/** What stands in front of the distribution. */
export function SecurityTab({ distribution }: { distribution: DistributionDetail }) {
  return (
    <SpaceBetween size="l">
      <WebAclSection id={distribution.id} />
      <GeoRestrictionSection {...distribution} />
    </SpaceBetween>
  );
}
