import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Table from '@cloudscape-design/components/table';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { EmptyState } from '../../../components/EmptyState';
import { useEc2Collection } from './use-ec2-collection';

interface Volume {
  volumeId: string;
  state: string;
}

const VOLUMES: Volume[] = [
  { volumeId: 'vol-1', state: 'available' },
  { volumeId: 'vol-2', state: 'in-use' },
  { volumeId: 'vol-3', state: 'in-use' },
];

const IN_USE_QUERY: PropertyFilterQuery = {
  operation: 'and',
  tokens: [{ propertyKey: 'state', operator: '=', value: 'in-use' }],
};

function VolumeTable({
  items,
  defaultQuery,
}: {
  items: Volume[] | undefined;
  defaultQuery?: PropertyFilterQuery;
}) {
  const collection = useEc2Collection(items, {
    filteringProperties: [
      { key: 'volumeId', propertyLabel: 'Volume ID', groupValuesLabel: 'Volume ID values' },
      { key: 'state', propertyLabel: 'Volume state', groupValuesLabel: 'Volume state values' },
    ],
    filteringPlaceholder: 'Search',
    empty: <EmptyState title="No volumes" description="You don't have any volumes." />,
    trackBy: 'volumeId',
    defaultQuery,
    defaultSorting: { sortingColumn: { sortingField: 'volumeId' }, isDescending: true },
  });
  return (
    <Table
      {...collection.collectionProps}
      items={collection.items}
      columnDefinitions={[
        {
          id: 'volumeId',
          header: 'Volume ID',
          cell: (item) => item.volumeId,
          sortingField: 'volumeId',
        },
        { id: 'state', header: 'Volume state', cell: (item) => item.state },
      ]}
      filter={<PropertyFilter {...collection.propertyFilterProps} />}
    />
  );
}

function SelectableVolumeTable({ items }: { items: Volume[] }) {
  const collection = useEc2Collection(items, {
    filteringProperties: [],
    filteringPlaceholder: 'Search',
    empty: <EmptyState title="No volumes" description="You don't have any volumes." />,
    trackBy: 'volumeId',
  });
  const selected = collection.collectionProps.selectedItems;
  return (
    <>
      <Table
        {...collection.collectionProps}
        items={collection.items}
        selectionType="multi"
        ariaLabels={{ itemSelectionLabel: (_selection, item) => `Select ${item.volumeId}` }}
        columnDefinitions={[{ id: 'volumeId', header: 'Volume ID', cell: (item) => item.volumeId }]}
      />
      <p data-testid="selection">
        {selected.map((volume) => `${volume.volumeId} ${volume.state}`).join(', ') || 'none'}
      </p>
    </>
  );
}

describe('useEc2Collection', () => {
  describe('when a text is typed into the search', () => {
    it('should find the rows of a list whose properties name no operators', async () => {
      // Arrange
      const user = userEvent.setup();
      render(<VolumeTable items={VOLUMES} />);

      // Act
      await user.type(screen.getByRole('combobox', { name: 'Search' }), 'vol-2');
      await user.click(await screen.findByRole('option', { name: 'Use: "vol-2"' }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('cell', { name: 'vol-1' })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('cell', { name: 'vol-2' })).toBeInTheDocument();
    });
  });

  describe('when the items are fetched again', () => {
    it('should give the current rows of the selection', async () => {
      // Arrange
      const user = userEvent.setup();
      const { rerender } = render(<SelectableVolumeTable items={VOLUMES} />);
      await user.click(screen.getByRole('checkbox', { name: 'Select vol-1' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select vol-2' }));
      expect(screen.getByTestId('selection').textContent).toBe('vol-1 available, vol-2 in-use');

      // Act
      rerender(
        <SelectableVolumeTable
          items={VOLUMES.map((volume) => ({ ...volume, state: 'deleting' }))}
        />,
      );

      // Assert
      expect(screen.getByTestId('selection').textContent).toBe('vol-1 deleting, vol-2 deleting');
    });

    it('should drop selected rows that are no longer in the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const { rerender } = render(<SelectableVolumeTable items={VOLUMES} />);
      await user.click(screen.getByRole('checkbox', { name: 'Select vol-1' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select vol-2' }));

      // Act
      rerender(
        <SelectableVolumeTable items={VOLUMES.filter((volume) => volume.volumeId !== 'vol-1')} />,
      );

      // Assert
      expect(screen.getByTestId('selection').textContent).toBe('vol-2 in-use');
      expect(screen.getByRole('checkbox', { name: 'Select vol-2' })).toBeChecked();
    });
  });

  it('should give the filter the placeholder and the console texts', () => {
    // Act
    render(<VolumeTable items={VOLUMES} />);

    // Assert
    expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(VOLUMES.length + 1);
  });

  it('should sort by the default column', () => {
    // Act
    render(<VolumeTable items={VOLUMES} />);

    // Assert
    const firstRow = screen.getAllByRole('row')[1];
    expect(firstRow).toHaveTextContent('vol-3');
  });

  it('should filter by the query and count the matches', () => {
    // Act
    render(<VolumeTable items={VOLUMES} defaultQuery={IN_USE_QUERY} />);

    // Assert
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByText('vol-1')).not.toBeInTheDocument();
    // The count shows once and is announced once through a live region
    expect(screen.getAllByText('2 matches').length).toBeGreaterThan(0);
  });

  it('should count a single match in the singular', () => {
    // Act
    render(<VolumeTable items={VOLUMES.slice(0, 2)} defaultQuery={IN_USE_QUERY} />);

    // Assert
    expect(screen.getAllByText('1 match').length).toBeGreaterThan(0);
  });

  it('should show the empty state without items and no match with a clear action', async () => {
    // Arrange
    const user = userEvent.setup();
    const noMatchQuery: PropertyFilterQuery = {
      operation: 'and',
      tokens: [{ propertyKey: 'state', operator: '=', value: 'deleting' }],
    };
    const { unmount } = render(<VolumeTable items={undefined} />);
    expect(screen.getByText('No volumes')).toBeInTheDocument();
    unmount();
    render(<VolumeTable items={VOLUMES} defaultQuery={noMatchQuery} />);
    expect(screen.getByText('No matches')).toBeInTheDocument();

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0] as HTMLElement);

    // Assert
    expect(screen.getAllByRole('row')).toHaveLength(VOLUMES.length + 1);
  });
});
