import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../../ec2/components/ec2-component-test-utils';
import { buildResourceMapModel, type ResourceMapModel } from './resource-map-model';
import { ResourceMap } from './ResourceMap';

function model(): ResourceMapModel {
  const node = (id: string, detail: string | null = null, href: string | null = null) => ({
    id,
    label: `${id}-name`,
    detail,
    href,
  });
  return buildResourceMapModel({
    vpc: node('vpc', '10.0.0.0/16'),
    subnets: [
      {
        ...node('sub-a', '10.0.0.0/20', '/vpc/subnets/sub-a'),
        zone: 'us-east-1a',
        routeTableId: 'rtb-a',
      },
      { ...node('sub-b', '10.0.16.0/20'), zone: 'us-east-1b', routeTableId: 'rtb-b' },
    ],
    routeTables: [
      { ...node('rtb-a', '2 routes'), connectionIds: ['igw'] },
      { ...node('rtb-b', '1 route'), connectionIds: [] },
    ],
    connections: [node('igw', 'Internet gateway')],
  });
}

function highlightedNodes(): string[] {
  return [...document.querySelectorAll('[data-highlighted="true"][data-testid]')].map(
    (element) => element.getAttribute('data-testid')?.replace('resource-map-node-', '') ?? '',
  );
}

function nodeElement(id: string): HTMLElement {
  return screen.getByTestId(`resource-map-node-${id}`);
}

function PreviewHarness() {
  const [showDetails, setShowDetails] = useState(false);
  return (
    <ResourceMap
      model={model()}
      variant="preview"
      showDetails={showDetails}
      onShowDetailsChange={setShowDetails}
    />
  );
}

describe('ResourceMap', () => {
  it('should show the column titles with counts, the zones and the zone letters', () => {
    // Act
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);

    // Assert
    expect(screen.getByRole('heading', { level: 4, name: 'Subnets (2)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Route tables (2)' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 4, name: 'Network Connections (1)' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Subnets within this VPC')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 5, name: 'us-east-1a' })).toBeInTheDocument();
    const subnet = screen.getByRole('button', { name: /sub-a-name/ });
    // The console badges the zone with its letter in upper case
    expect(within(subnet).getByText('A')).toBeInTheDocument();
  });

  it('should highlight the chain of a hovered subnet and clear it on leave', () => {
    // Arrange
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);

    // Act
    fireEvent.mouseEnter(nodeElement('sub-a'));

    // Assert
    expect(highlightedNodes().sort()).toEqual(['igw', 'rtb-a', 'sub-a', 'vpc']);

    // Act
    fireEvent.mouseLeave(nodeElement('sub-a'));

    // Assert
    expect(highlightedNodes()).toEqual([]);
  });

  it('should highlight only the lines inside the chain', () => {
    // Arrange
    const { edges } = model();
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);

    // Act
    fireEvent.mouseEnter(nodeElement('sub-a'));

    // Assert
    const lines = [...document.querySelectorAll('svg path[data-highlighted]')];
    expect(lines).toHaveLength(edges.length);
    expect(
      edges.filter((_edge, index) => lines[index]?.getAttribute('data-highlighted') === 'true'),
    ).toEqual([
      { from: 'vpc', to: 'sub-a' },
      { from: 'sub-a', to: 'rtb-a' },
      { from: 'rtb-a', to: 'igw' },
    ]);
  });

  it('should keep a pressed node highlighted until it is pressed again', async () => {
    // Arrange
    const user = userEvent.setup();
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);
    const routeTable = screen.getByRole('button', { name: 'rtb-b-name' });

    // Act
    await user.click(routeTable);
    await user.unhover(routeTable);
    await user.click(document.body);

    // Assert
    expect(routeTable).toHaveAttribute('aria-pressed', 'true');
    expect(highlightedNodes().sort()).toEqual(['rtb-b', 'sub-b', 'vpc']);

    // Act
    await user.click(routeTable);
    await user.unhover(routeTable);
    await user.click(document.body);

    // Assert
    expect(routeTable).toHaveAttribute('aria-pressed', 'false');
    expect(highlightedNodes()).toEqual([]);
  });

  it('should highlight the chain of a focused node', () => {
    // Arrange
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);

    // Act
    fireEvent.focus(screen.getByRole('button', { name: 'igw-name' }));

    // Assert
    expect(highlightedNodes().sort()).toEqual(['igw', 'rtb-a', 'sub-a', 'vpc']);
  });

  it('should link a node to its page where there is one', () => {
    // Act
    renderWithProviders(<ResourceMap model={model()} variant="details" showDetails={false} />);

    // Assert
    expect(screen.getByRole('link', { name: 'Open sub-a' })).toHaveAttribute(
      'href',
      '/vpc/subnets/sub-a',
    );
    expect(screen.queryByRole('link', { name: 'Open sub-b' })).not.toBeInTheDocument();
  });

  it('should show the detail lines after "Show details" in the Preview', async () => {
    // Arrange
    const user = userEvent.setup();
    renderWithProviders(<PreviewHarness />);
    expect(screen.queryByText('10.0.0.0/20')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Show details' }));

    // Assert
    expect(screen.getByText('10.0.0.0/20')).toBeInTheDocument();
    expect(screen.getByText('2 routes')).toBeInTheDocument();
    expect(screen.getByText('Internet gateway')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 4, name: 'Network connections (1)' }),
    ).toBeInTheDocument();
  });
});
