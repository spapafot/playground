import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createGroup,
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
