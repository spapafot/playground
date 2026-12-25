import Box from '@cloudscape-design/components/box';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';

import type { ClaimMapping, ProviderDetails, RoleMapping } from './identity-pool-types';
import {
  CLAIM_MAPPING_LABELS,
  DEFAULT_CLAIM_MAPPING,
  MATCH_TYPE_LABELS,
  ROLE_RESOLUTION_LABELS,
  ROLE_SELECTION_LABELS,
} from './provider-labels';
import { SOCIAL_PROVIDERS } from './provider-sources';
import { roleNameOf } from './role-form';

type Items = KeyValuePairsProps.Item[];

/** The parts of a provider that the review step and the provider's page both show. */
export function providerDetailItems(details: ProviderDetails): Items {
  switch (details.kind) {
    case 'cognito':
      return [
        { label: 'User pool ID', value: details.userPoolId },
        { label: 'App client ID', value: details.clientId },
      ];
    case 'oidc':
      return [{ label: 'OIDC identity provider', value: details.arn }];
    case 'saml':
      return [{ label: 'SAML identity provider', value: details.arn }];
    case 'developer':
      return [{ label: 'Developer provider name', value: details.developerProviderName }];
    default:
      return [{ label: SOCIAL_PROVIDERS[details.kind].idLabel, value: details.appId }];
  }
}

export function roleSettingsItems(mapping: RoleMapping | null): Items {
  const items: Items = [
    { label: 'Role selection', value: ROLE_SELECTION_LABELS[mapping?.type ?? 'Default'] },
  ];
  if (!mapping) return items;
  if (mapping.type === 'Rules') {
    items.push({
      label: 'Role assignment',
      value: mapping.rules.map((rule, index) => (
        // Two rules can be equal, and their order counts
        <Box key={index}>
          {rule.claim} {MATCH_TYPE_LABELS[rule.matchType]} {rule.value}: {roleNameOf(rule.roleArn)}
        </Box>
      )),
    });
  }
  items.push({
    label: 'Role resolution',
    value: ROLE_RESOLUTION_LABELS[mapping.ambiguousRoleResolution],
  });
  return items;
}

export function claimMappingItems(mapping: ClaimMapping): Items {
  const items: Items = [{ label: 'Claim mapping', value: CLAIM_MAPPING_LABELS[mapping.mode] }];
  if (mapping.mode === 'inactive') return items;
  const claims =
    mapping.mode === 'default'
      ? DEFAULT_CLAIM_MAPPING
      : Object.entries(mapping.tags).map(([tagKey, claim]) => ({ tagKey, claim }));
  items.push({
    label: 'Attribute map (tag key: claim)',
    value: claims.map(({ tagKey, claim }) => (
      <Box key={tagKey}>
        {tagKey}: {claim}
      </Box>
    )),
  });
  return items;
}
