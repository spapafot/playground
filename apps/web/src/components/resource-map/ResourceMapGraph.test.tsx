import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { GraphNode, ResourceMapGraphModel } from './resource-map-graph';
import { ResourceMapGraph } from './ResourceMapGraph';

function createNode(id: string, overrides: Partial<GraphNode> = {}): GraphNode {
  return { id, label: `${id}-name`, detail: null, href: null, ...overrides };
}

/** A network with two subnets in two zones; only the first subnet leads on, to a table. */
const MODEL: ResourceMapGraphModel = {
  columns: [
    { title: 'Network', nodes: [createNode('net', { detail: '10.0.0.0/16' })] },
    {
      title: 'Subnets',
      showCount: true,
      description: 'Subnets of the network',
      nodes: [
        createNode('sub-a', {
          group: 'zone-a',
          badge: { text: 'A', kind: 'public' },
          href: '/subnets/sub-a',
          linkName: 'sub-a',
        }),
        createNode('sub-b', { group: 'zone-b', href: '/subnets/sub-b' }),
      ],
    },
    { title: 'Tables', showCount: true, nodes: [createNode('table')] },
    { title: 'Gateways', showCount: true, empty: 'No gateways', nodes: [] },
  ],
  edges: [
    { from: 'net', to: 'sub-a', onlyWhenHighlighted: true },
    { from: 'net', to: 'sub-b', onlyWhenHighlighted: true },
    { from: 'sub-a', to: 'table' },
  ],
};

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

function renderMap(props: { showDetails?: boolean } = {}) {
  return render(
    <MemoryRouter>
      <ResourceMapGraph model={MODEL} {...props} />
      <CurrentPath />
    </MemoryRouter>,
  );
}

function nodeElement(id: string): HTMLElement {
  return screen.getByTestId(`resource-map-node-${id}`);
}

function highlightedNodes(): string[] {
  return MODEL.columns
    .flatMap((column) => column.nodes)
    .map((node) => node.id)
    .filter((id) => nodeElement(id).dataset.highlighted === 'true');
}

describe('ResourceMapGraph', () => {
  describe('columns', () => {
    it('should count the nodes of a column and show its description and empty text', () => {
      renderMap();

      expect(screen.getByRole('region', { name: 'Network' })).toBeInTheDocument();
      const subnets = within(screen.getByRole('region', { name: 'Subnets (2)' }));
      expect(subnets.getByText('Subnets of the network')).toBeInTheDocument();
      expect(
        within(screen.getByRole('region', { name: 'Gateways (0)' })).getByText('No gateways'),
      ).toBeInTheDocument();
    });

    it('should put the nodes of a group under its heading', () => {
      renderMap();

      const heading = screen.getByRole('heading', { level: 5, name: 'zone-b' });
      expect(heading.closest('.playground-map-graph-group')).toContainElement(nodeElement('sub-b'));
      expect(heading.closest('.playground-map-graph-group')).not.toContainElement(
        nodeElement('sub-a'),
      );
    });

    it('should leave the details out when they are off', () => {
      renderMap({ showDetails: false });

      expect(screen.getByRole('button', { name: 'net-name' })).toBeInTheDocument();
      expect(screen.queryByText('10.0.0.0/16')).not.toBeInTheDocument();
    });
  });

  describe('highlight chain', () => {
    it('should follow a hovered node in both directions and end when the pointer leaves', () => {
      // Arrange
      renderMap();

      // Act
      fireEvent.mouseEnter(nodeElement('sub-a'));

      // Assert
      expect(highlightedNodes()).toEqual(['net', 'sub-a', 'table']);

      // Act
      fireEvent.mouseLeave(nodeElement('sub-a'));

      // Assert
      expect(highlightedNodes()).toEqual([]);
    });

    it('should return to the focused node when the pointer leaves another one', async () => {
      // Arrange
      const user = userEvent.setup();
      renderMap();

      // Act
      await user.tab();
      fireEvent.mouseEnter(nodeElement('table'));
      fireEvent.mouseLeave(nodeElement('table'));

      // Assert
      expect(screen.getByRole('button', { name: 'net-name' })).toHaveFocus();
      expect(highlightedNodes()).toEqual(['net', 'sub-a', 'sub-b', 'table']);
    });

    it('should bring a node into view on the way through the map with the keyboard', async () => {
      // Arrange
      const user = userEvent.setup();
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
      renderMap();

      // Act
      await user.tab();

      // Assert
      const [button] = within(nodeElement('net')).getAllByRole('button');
      expect(button).toHaveFocus();
      expect(scrollIntoView.mock.contexts).toEqual([button]);
    });

    it('should keep a pressed node highlighted until it is pressed again', async () => {
      // Arrange
      const user = userEvent.setup();
      renderMap();
      const subnet = screen.getByRole('button', { name: 'sub-b-name' });
      const pressAndLeave = async () => {
        await user.click(subnet);
        await user.unhover(subnet);
        await user.click(document.body);
      };

      // Act
      await pressAndLeave();

      // Assert
      expect(subnet).toHaveAttribute('aria-pressed', 'true');
      expect(highlightedNodes()).toEqual(['net', 'sub-b']);

      // Act
      await pressAndLeave();

      // Assert
      expect(subnet).toHaveAttribute('aria-pressed', 'false');
      expect(highlightedNodes()).toEqual([]);
    });
  });

  describe('node links', () => {
    it('should open the page of a node inside the console', async () => {
      // Arrange
      const user = userEvent.setup();
      renderMap();

      // Act
      await user.click(screen.getByRole('link', { name: 'Open sub-a' }));

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent('/subnets/sub-a');
    });

    it('should name a link by its label without a link name, and show none without a page', () => {
      renderMap();

      expect(screen.getByRole('link', { name: 'Open sub-b-name' })).toHaveAttribute(
        'href',
        '/subnets/sub-b',
      );
      expect(within(nodeElement('table')).queryByRole('link')).not.toBeInTheDocument();
    });
  });
});
