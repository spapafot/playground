import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AmplifyTable } from './AmplifyTable';
import type { AmplifyTableColumn, AmplifyTableProps } from './use-amplify-table';

interface Deployment {
  id: string;
  name: string;
  size: number;
}

const COLUMNS: readonly AmplifyTableColumn<Deployment>[] = [
  { id: 'name', header: 'Name', cell: (item) => item.name, sortValue: (item) => item.name },
  { id: 'size', header: 'Size', cell: (item) => `${item.size} MB` },
];

const THREE_ITEMS: readonly Deployment[] = [
  { id: 'a', name: 'beta', size: 2 },
  { id: 'b', name: 'alpha', size: 10 },
  { id: 'c', name: 'gamma', size: 1 },
];

function manyItems(count: number): Deployment[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `item-${index + 1}`,
    name: `item ${String(index + 1).padStart(2, '0')}`,
    size: index,
  }));
}

function renderTable(props: Partial<AmplifyTableProps<Deployment>> = {}) {
  return render(
    <AmplifyTable<Deployment>
      look="mrt"
      columns={COLUMNS}
      items={THREE_ITEMS}
      getRowId={(item) => item.id}
      ariaLabel="Deployments"
      {...props}
    />,
  );
}

/** The text of the first data cell of each body row (thead, tbody, tfoot are row groups). */
function bodyNames(): string[] {
  const table = screen.getByRole('table', { name: 'Deployments' });
  const body = within(table).getAllByRole('rowgroup')[1];
  if (!body) {
    throw new Error('The table has no body');
  }
  return within(body)
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell').at(-2)?.textContent ?? '');
}

describe('AmplifyTable', () => {
  describe('sorting', () => {
    it('should sort ascending, then descending, then restore the order when the mrt sort button is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable();

      // Act / Assert
      await user.click(screen.getByRole('button', { name: 'Sort by Name ascending' }));
      expect(bodyNames()).toEqual(['alpha', 'beta', 'gamma']);
      expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
        'aria-sort',
        'ascending',
      );

      await user.click(screen.getByRole('button', { name: 'Sorted by Name ascending' }));
      expect(bodyNames()).toEqual(['gamma', 'beta', 'alpha']);

      await user.click(screen.getByRole('button', { name: 'Sorted by Name descending' }));
      expect(bodyNames()).toEqual(['beta', 'alpha', 'gamma']);
    });

    it('should sort when the tanstack column sorter is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable({ look: 'tanstack' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Name Column sorter' }));

      // Assert
      expect(bodyNames()).toEqual(['alpha', 'beta', 'gamma']);
    });

    it('should not offer a sort button when a column has no sort value', () => {
      // Arrange / Act
      renderTable();

      // Assert
      expect(screen.queryByRole('button', { name: /Size/ })).not.toBeInTheDocument();
    });
  });

  describe('paging', () => {
    it('should show the default page size and move between pages in the mrt look', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable({ items: manyItems(25) });
      expect(bodyNames()).toHaveLength(10);

      // Act
      await user.click(screen.getByRole('button', { name: 'Next page' }));

      // Assert
      expect(bodyNames()[0]).toBe('item 11');
      expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Last page' }));

      // Assert
      expect(bodyNames()).toEqual(['item 21', 'item 22', 'item 23', 'item 24', 'item 25']);
      expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    });

    it('should show every row on one page, with the pager still shown, when rows per page covers all items', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable({ items: manyItems(25) });

      // Act
      await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50');

      // Assert
      expect(bodyNames()).toHaveLength(25);
      expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    });

    it('should page with the Amplify pagination in the tanstack look', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable({ look: 'tanstack', items: manyItems(20) });
      expect(bodyNames()).toHaveLength(15);

      // Act
      await user.click(screen.getByRole('button', { name: /next page/i }));

      // Assert
      expect(bodyNames()).toEqual(['item 16', 'item 17', 'item 18', 'item 19', 'item 20']);
    });
  });

  describe('selection', () => {
    it('should report the clicked row when selection is single', async () => {
      // Arrange
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      renderTable({
        look: 'tanstack',
        selection: 'single',
        selectedIds: [],
        onSelectionChange,
        getRowLabel: (item) => `deployment ${item.name}`,
      });

      // Act
      await user.click(screen.getByRole('radio', { name: 'Select deployment alpha' }));

      // Assert
      expect(onSelectionChange).toHaveBeenCalledWith(['b']);
    });

    it('should show the controlled selection', () => {
      // Arrange / Act
      renderTable({ selection: 'multi', selectedIds: ['c'] });

      // Assert
      expect(screen.getByRole('checkbox', { name: 'Select row 3' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Select row 1' })).not.toBeChecked();
    });

    it('should select and then clear every row of the page with the select all checkbox', async () => {
      // Arrange
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      renderTable({ selection: 'multi', onSelectionChange });
      const selectAll = screen.getByRole('checkbox', { name: 'Toggle select all' });

      // Act
      await user.click(selectAll);

      // Assert
      expect(onSelectionChange).toHaveBeenLastCalledWith(['a', 'b', 'c']);
      expect(selectAll).toBeChecked();

      // Act
      await user.click(selectAll);

      // Assert
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);
    });
  });

  describe('empty and loading states', () => {
    it('should show the mrt empty text when there are no items', () => {
      // Arrange / Act
      renderTable({ items: [] });

      // Assert
      expect(screen.getByText('No records to display')).toBeInTheDocument();
    });

    it('should keep Rows per page but show no pager in an empty mrt table, as the console', () => {
      // Arrange / Act
      renderTable({ items: [] });

      // Assert
      expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
    });

    it('should leave out Rows per page when showRowsPerPage is false, as the alarm table', () => {
      // Arrange / Act
      renderTable({ items: [], showRowsPerPage: false });

      // Assert
      expect(screen.queryByText('Rows per page')).not.toBeInTheDocument();
    });

    it('should show the given empty text when there are no items', () => {
      // Arrange / Act
      renderTable({ look: 'tanstack', items: [], emptyText: 'No redirects' });

      // Assert
      expect(screen.getByText('No redirects')).toBeInTheDocument();
    });

    it('should show the loading text instead of rows when loading', () => {
      // Arrange / Act
      renderTable({ loading: true, loadingText: 'Loading alarms' });

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent('Loading alarms');
      expect(screen.queryByText('alpha')).not.toBeInTheDocument();
    });
  });

  describe('column resizing', () => {
    it('should widen a column when its resizer is dragged to the right', () => {
      // Arrange
      renderTable({ columns: [{ ...COLUMNS[0]!, width: 200 }, COLUMNS[1]!] });
      const resizer = screen.getByRole('slider', { name: 'Name Column resizer' });

      // Act
      fireEvent.mouseDown(resizer, { clientX: 100 });
      fireEvent.mouseMove(window, { clientX: 160 });
      fireEvent.mouseUp(window);

      // Assert
      expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveStyle({ width: '260px' });
      expect(resizer).toHaveAttribute('aria-valuenow', '260');
    });

    it('should change the width with the arrow keys', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTable({ look: 'tanstack', columns: [{ ...COLUMNS[0]!, width: 200 }, COLUMNS[1]!] });

      // Act
      screen.getByRole('slider', { name: 'Name Column resizer' }).focus();
      await user.keyboard('{ArrowLeft}');

      // Assert
      expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveStyle({ width: '190px' });
    });
  });
});
