import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ecsPaths } from '../../ecs/ecs-paths';
import { rdsPaths } from '../../rds/rds-paths';
import { ec2Paths } from '../ec2-paths';
import {
  createGroup,
  createRule,
  GROUP_ID,
  OTHER_GROUP_ID,
  SECURITY_GROUPS_API,
} from './security-group-test-data';

describe('SecurityGroupDetailPage', () => {
  it('should show the details and the inbound rules with their sources', async () => {
    // Arrange
    mockApi({ [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } } });

    // Act
    renderApp(ec2Paths.securityGroup(GROUP_ID));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `${GROUP_ID} - web` }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(`${GROUP_ID} | EC2 | us-east-1`));
    expect(screen.getByText('Inbound rules count')).toBeInTheDocument();
    expect(screen.getByText('2 Permission entries')).toBeInTheDocument();
    const rules = within(screen.getByRole('table'));
    expect(rules.getByText('SSH')).toBeInTheDocument();
    expect(rules.getByText('All traffic')).toBeInTheDocument();
    expect(rules.getByRole('link', { name: `${OTHER_GROUP_ID} / default` })).toHaveAttribute(
      'href',
      `/ec2/security-groups/${OTHER_GROUP_ID}`,
    );
  });

  it('should show the outbound rules with a Destination column on their tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } } });
    renderApp(ec2Paths.securityGroup(GROUP_ID));
    await screen.findByRole('heading', { level: 1, name: `${GROUP_ID} - web` });

    // Act
    await user.click(screen.getByRole('tab', { name: 'Outbound rules' }));

    // Assert
    const rules = within(screen.getByRole('table'));
    expect(rules.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(rules.getByText('0.0.0.0/0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit outbound rules' })).toBeInTheDocument();
  });

  it('should save the tags of the selected rule by its ID', async () => {
    // Arrange
    const user = userEvent.setup();
    const rule = createRule();
    const fetchMock = mockApi({
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`PUT /api/ec2/tags/${rule.ruleId}`]: { status: 204 },
    });
    renderApp(ec2Paths.securityGroup(GROUP_ID));
    const manageTags = await screen.findByRole('button', { name: 'Manage tags' });
    expect(manageTags).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: `Select ${rule.ruleId}` }));
    await user.click(manageTags);
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Key/ }), 'Name');
    await user.type(within(dialog).getByRole('textbox', { name: /Value/ }), 'office');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Tags saved successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `/api/ec2/tags/${rule.ruleId}`)).toEqual([
      { loaded: [], tags: [{ key: 'Name', value: 'office' }] },
    ]);
  });

  it('should link the resources that use the group or reference it in a rule', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`${SECURITY_GROUPS_API}/${GROUP_ID}/related-resources`]: {
        body: {
          relatedResources: [
            { type: 'instance', id: 'i-0a', name: 'web-1' },
            { type: 'classic-load-balancer', id: 'old', name: 'old' },
            { type: 'security-group', id: OTHER_GROUP_ID, name: 'default' },
            { type: 'db-instance', id: 'orders', name: 'orders' },
            { type: 'ecs-service', id: 'shop/api', name: 'api' },
          ],
        },
      },
    });
    renderApp(ec2Paths.securityGroup(GROUP_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Related resources' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'i-0a' })).toHaveAttribute(
      'href',
      ec2Paths.instance('i-0a'),
    );
    expect(screen.getByRole('link', { name: 'old' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('old', { classic: true }),
    );
    expect(screen.getByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      rdsPaths.instance('orders'),
    );
    expect(screen.getByRole('link', { name: 'shop/api' })).toHaveAttribute(
      'href',
      ecsPaths.service('shop', 'api'),
    );
    const group = screen.getByRole('link', { name: OTHER_GROUP_ID }).closest('tr');
    expect(group).toHaveTextContent('Has a rule that references this security group');
  });

  it('should say so when the group does not exist', async () => {
    // Arrange
    mockApi({
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: {
        status: 404,
        body: errorBody('InvalidGroup.NotFound', 'The security group does not exist'),
      },
    });

    // Act
    renderApp(ec2Paths.securityGroup(GROUP_ID));

    // Assert
    expect(await screen.findByText('Security group not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Security Groups' })).toBeInTheDocument();
  });
});
