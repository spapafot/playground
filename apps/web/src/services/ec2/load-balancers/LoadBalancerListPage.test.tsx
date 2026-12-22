import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { TRANSITION_POLL_INTERVAL_MS } from './load-balancers-queries';
import {
  createClassicLoadBalancer,
  createLoadBalancer,
  loadBalancingUrls,
  VPC_ID,
} from './load-balancing-test-data';

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

/** Resolves once a poll has taken the row away, so an answer after it comes too late for it. */
function waitForRowToGo(name: string): Promise<void> {
  return waitFor(() => expect(screen.queryByRole('link', { name, hidden: true })).toBeNull(), {
    timeout: 2 * TRANSITION_POLL_INTERVAL_MS,
  });
}

describe('LoadBalancerListPage', () => {
  it('should link the VPC ID of each load balancer to the VPC page', async () => {
    // Arrange
    mockApi({
      [loadBalancingUrls.loadBalancers]: { body: { loadBalancers: [createLoadBalancer()] } },
    });

    // Act
    renderApp(ec2Paths.loadBalancers);

    // Assert
    await screen.findByRole('link', { name: 'web' });
    expect(within(rowOf('web')).getByRole('link', { name: VPC_ID })).toHaveAttribute(
      'href',
      `/vpc/vpcs/${VPC_ID}`,
    );
  });

  it('should list Application and Classic load balancers with the captured columns', async () => {
    // Arrange
    mockApi({
      [loadBalancingUrls.loadBalancers]: {
        body: { loadBalancers: [createClassicLoadBalancer(), createLoadBalancer()] },
      },
    });

    // Act
    renderApp(ec2Paths.loadBalancers);

    // Assert
    expect(await screen.findByRole('link', { name: 'web' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('web'),
    );
    expect(screen.getByRole('link', { name: 'old' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('old', { classic: true }),
    );
    const web = within(rowOf('web'));
    expect(web.getByText('Active')).toBeInTheDocument();
    expect(web.getByText('application')).toBeInTheDocument();
    expect(web.getByText('2 Availability Zones')).toBeInTheDocument();
    // The DNS name is emulator-internal, so it is text with a copy button, not a link
    expect(web.getByText('127.0.0.1:41139')).toBeInTheDocument();
    expect(web.queryByRole('link', { name: '127.0.0.1:41139' })).not.toBeInTheDocument();
    expect(within(rowOf('old')).getByText('classic')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Load balancers/ })).toHaveTextContent(
      '(2)',
    );
    expect(
      screen.getByRole('combobox', { name: 'Filter load balancers by property or value' }),
    ).toBeInTheDocument();
  });

  it('should show the captured empty state', async () => {
    // Arrange
    mockApi({ [loadBalancingUrls.loadBalancers]: { body: { loadBalancers: [] } } });

    // Act
    renderApp(ec2Paths.loadBalancers);

    // Assert
    expect(await screen.findByText('No load balancers')).toBeInTheDocument();
    expect(screen.getByText('You don’t have any load balancers in us-east-1')).toBeInTheDocument();
  });

  it('should delete the selected load balancer after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    // A load balancer that is still provisioning makes the list poll
    const starting = createLoadBalancer({ name: 'starting', state: 'provisioning' });
    const fetchMock = mockApi({
      [loadBalancingUrls.loadBalancers]: () => ({
        body: { loadBalancers: isDeleted ? [starting] : [createLoadBalancer(), starting] },
      }),
      [`DELETE ${loadBalancingUrls.elbv2('web')}`]: async () => {
        isDeleted = true;
        await waitForRowToGo('web');
        return { status: 204 };
      },
      [loadBalancingUrls.elbv2('web', '/listeners')]: { body: { listeners: [] } },
    });
    renderApp(ec2Paths.loadBalancers);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions for load balancers' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete load balancer' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete load balancer' }));
    await user.type(dialog.getByRole('textbox'), 'confirm');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted load balancer web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', loadBalancingUrls.elbv2('web'))).toHaveLength(1);
  });

  it('should not refetch the details of the deleted load balancer in the split panel', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [loadBalancingUrls.loadBalancers]: { body: { loadBalancers: [createClassicLoadBalancer()] } },
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [`DELETE ${loadBalancingUrls.classic('old')}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancers);
    await user.click(await screen.findByRole('checkbox', { name: 'Select old' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'GET', loadBalancingUrls.classic('old'))).toHaveLength(1),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions for load balancers' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete load balancer' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete load balancer' }));
    await user.type(dialog.getByRole('textbox'), 'confirm');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted load balancer old')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', loadBalancingUrls.classic('old'))).toHaveLength(1);
  });
});
