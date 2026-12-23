import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { staleRulesPath } from './security-group-paths';
import {
  createRule,
  GROUP_ID,
  networkLookups,
  OTHER_GROUP_ID,
  SECURITY_GROUPS_API,
  VPC_ID,
} from './security-group-test-data';
import type { StaleRule } from './security-group-types';

const STALE_RULES_API = `${SECURITY_GROUPS_API}/stale-rules?vpcId=${VPC_ID}`;
const REVOKE_API = `${SECURITY_GROUPS_API}/${GROUP_ID}/revoke-rules`;

function createStaleRule(overrides: Partial<StaleRule> = {}): StaleRule {
  return {
    ...createRule({ cidrIpv4: null, referencedGroupId: 'sg-0000000000000000c' }),
    direction: 'inbound',
    groupId: GROUP_ID,
    groupName: 'web',
    peeringConnectionId: 'pcx-0a',
    ...overrides,
  };
}

describe('ManageStaleRulesPage', () => {
  it('should delete the selected stale rules with one request per group and direction', async () => {
    // Arrange
    const user = userEvent.setup();
    let staleRules = [
      createStaleRule({ ruleId: 'sgr-0a' }),
      createStaleRule({ ruleId: 'sgr-0b', fromPort: 443, toPort: 443 }),
      createStaleRule({ ruleId: 'sgr-0c', direction: 'outbound' }),
      createStaleRule({ ruleId: 'sgr-0d', groupId: OTHER_GROUP_ID, groupName: 'app' }),
    ];
    const fetchMock = mockApi({
      ...networkLookups,
      [STALE_RULES_API]: () => ({ body: { staleRules } }),
      [`POST ${REVOKE_API}`]: () => {
        staleRules = staleRules.filter((rule) => rule.groupId !== GROUP_ID);
        return { status: 204 };
      },
    });
    renderApp(staleRulesPath(VPC_ID));
    for (const ruleId of ['sgr-0a', 'sgr-0b', 'sgr-0c']) {
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ruleId}` }));
    }
    await user.click(screen.getByRole('button', { name: 'Delete stale rules' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete 3 stale rules?' });
    expect(dialog).toHaveTextContent('sgr-0b - HTTPS (443) from sg-0000000000000000c, in web');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 3 stale rules')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REVOKE_API)).toEqual([
      { direction: 'inbound', ruleIds: ['sgr-0a', 'sgr-0b'] },
      { direction: 'outbound', ruleIds: ['sgr-0c'] },
    ]);
    expect(await screen.findByText('sgr-0d')).toBeInTheDocument();
    expect(screen.queryByText('sgr-0a')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should start from the default VPC and say that it has no stale rules', async () => {
    // Arrange
    mockApi({ ...networkLookups, [STALE_RULES_API]: { body: { staleRules: [] } } });

    // Act
    renderApp(staleRulesPath());

    // Assert
    expect(
      await screen.findByText('The security groups of this VPC have no stale rules.'),
    ).toBeInTheDocument();
    expect(screen.getByText(`${VPC_ID} (default)`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete stale rules' })).toBeDisabled();
  });

  it('should show the emulator message when a rule cannot be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...networkLookups,
      [STALE_RULES_API]: { body: { staleRules: [createStaleRule()] } },
      [`POST ${REVOKE_API}`]: {
        status: 400,
        body: errorBody('InvalidSecurityGroupRuleId.NotFound', 'The rule does not exist'),
      },
    });
    renderApp(staleRulesPath(VPC_ID));
    await user.click(await screen.findByRole('checkbox', { name: /Select sgr-/ }));
    await user.click(screen.getByRole('button', { name: 'Delete stale rules' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Delete stale rule?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/The rule does not exist/)).toBeInTheDocument();
    expect(screen.queryByText(/Successfully deleted/)).not.toBeInTheDocument();
  });
});
