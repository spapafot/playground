import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { type ResourceQuery, ResourceTable } from './ResourceTable';

interface Pipe {
  name: string;
  state: string;
}

function createQuery(data: Pipe[]): ResourceQuery<Pipe> {
  return { data, error: null, isPending: false, isFetching: false, refetch: vi.fn() };
}

function renderTable(
  data: Pipe[],
  renderActions: (selected: Pipe | undefined) => null,
  title = 'Pipes',
) {
  const table = (rows: Pipe[]) => (
    <ResourceTable
      title={title}
      query={createQuery(rows)}
      columnDefinitions={[{ id: 'name', header: 'Name', cell: (pipe) => pipe.name }]}
      getKey={(pipe) => pipe.name}
      getName={(pipe) => pipe.name}
      getSearchTexts={(pipe) => [pipe.name]}
      emptyTitle="No pipes"
      emptyDescription="No pipes to display."
      renderActions={renderActions}
      isSelectable
    />
  );
  const { rerender } = render(table(data));
  return { refetchWith: (rows: Pipe[]) => rerender(table(rows)) };
}

describe('ResourceTable', () => {
  it('should name the search box after the resources', () => {
    // Arrange
    const renderActions = vi.fn<(selected: Pipe | undefined) => null>(() => null);

    // Act
    renderTable([{ name: 'orders', state: 'RUNNING' }], renderActions);

    // Assert
    expect(screen.getByPlaceholderText('Find pipes')).toHaveAccessibleName('Find pipes');
  });

  it('should name the search box after the label for a product name', () => {
    // Act
    render(
      <ResourceTable
        title="Pipes"
        resourceLabel="Event Pipes"
        query={createQuery([])}
        columnDefinitions={[{ id: 'name', header: 'Name', cell: (pipe) => pipe.name }]}
        getKey={(pipe) => pipe.name}
        getName={(pipe) => pipe.name}
        getSearchTexts={(pipe) => [pipe.name]}
        emptyTitle="No pipes"
        emptyDescription="No pipes to display."
      />,
    );

    // Assert
    expect(screen.getByPlaceholderText('Find Event Pipes')).toHaveAccessibleName(
      'Find Event Pipes',
    );
  });

  it('should start with the highest value of the first column when it is descending', () => {
    // Act
    render(
      <ResourceTable
        title="Pipes"
        query={createQuery([
          { name: 'audit', state: 'RUNNING' },
          { name: 'orders', state: 'RUNNING' },
        ])}
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (pipe) => pipe.name, sortingField: 'name' },
        ]}
        getKey={(pipe) => pipe.name}
        getName={(pipe) => pipe.name}
        getSearchTexts={(pipe) => [pipe.name]}
        emptyTitle="No pipes"
        emptyDescription="No pipes to display."
        isDescending
      />,
    );

    // Assert
    const [, firstRow] = screen.getAllByRole('row');
    expect(firstRow).toHaveTextContent('orders');
  });

  it('should keep the acronyms of the title in the search box', () => {
    // Arrange
    const renderActions = vi.fn<(selected: Pipe | undefined) => null>(() => null);

    // Act
    renderTable([], renderActions, 'API destinations');

    // Assert
    expect(screen.getByPlaceholderText('Find API destinations')).toBeInTheDocument();
  });

  it('should open in the given order', () => {
    // Arrange
    const pipes = [
      { name: 'orders', state: 'RUNNING' },
      { name: 'zebra', state: 'RUNNING' },
      { name: 'alpha', state: 'STOPPED' },
    ];

    // Act
    render(
      <ResourceTable
        title="Pipes"
        query={createQuery(pipes)}
        columnDefinitions={[
          { id: 'state', header: 'State', cell: (pipe) => pipe.state },
          { id: 'name', header: 'Name', cell: (pipe) => pipe.name, sortingField: 'name' },
        ]}
        defaultSorting={{ columnId: 'name', isDescending: true }}
        getKey={(pipe) => pipe.name}
        getName={(pipe) => pipe.name}
        getSearchTexts={(pipe) => [pipe.name]}
        emptyTitle="No pipes"
        emptyDescription="No pipes to display."
      />,
    );

    // Assert
    const names = screen.getAllByText(/^(orders|zebra|alpha)$/).map((cell) => cell.textContent);
    expect(names).toEqual(['zebra', 'orders', 'alpha']);
  });

  it('should not say that there is nothing when the list could not be read', () => {
    // Act
    render(
      <ResourceTable
        title="Pipes"
        query={{
          data: undefined,
          error: new ApiError(500, 'InternalError', 'It broke.'),
          isPending: false,
          isFetching: false,
          refetch: vi.fn(),
        }}
        columnDefinitions={[{ id: 'name', header: 'Name', cell: (pipe: Pipe) => pipe.name }]}
        getKey={(pipe) => pipe.name}
        getName={(pipe) => pipe.name}
        getSearchTexts={(pipe) => [pipe.name]}
        emptyTitle="No pipes"
        emptyDescription="No pipes to display."
      />,
    );

    // Assert
    expect(screen.getByRole('grid')).toHaveTextContent('Could not load pipes');
    expect(screen.queryByText('No pipes')).toBeNull();
    expect(screen.queryByText('(0)')).toBeNull();
  });

  it('should keep plural acronyms such as APIs in the search box', () => {
    // Arrange
    const renderActions = vi.fn<(selected: Pipe | undefined) => null>(() => null);

    // Act
    renderTable([], renderActions, 'VPC links for REST APIs');

    // Assert
    expect(screen.getByPlaceholderText('Find VPC links for REST APIs')).toBeInTheDocument();
  });

  describe('with more rows than a page has', () => {
    function renderTwelve(props: { hidesPages?: boolean }) {
      const pipes = Array.from({ length: 12 }, (_unused, place) => ({
        name: `pipe-${place}`,
        state: 'RUNNING',
      }));
      render(
        <ResourceTable
          title="Pipes"
          query={createQuery(pipes)}
          columnDefinitions={[
            { id: 'name', header: 'Name', cell: (pipe) => pipe.name, isRowHeader: true },
          ]}
          getKey={(pipe) => pipe.name}
          getName={(pipe) => pipe.name}
          getSearchTexts={(pipe) => [pipe.name]}
          emptyTitle="No pipes"
          emptyDescription="No pipes to display."
          {...props}
        />,
      );
    }

    it('should have two pages', () => {
      renderTwelve({});

      expect(screen.getAllByRole('rowheader')).toHaveLength(10);
      expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Preferences' })).toBeInTheDocument();
    });

    it('should show all rows, no pages and no page size when it hides the pages', () => {
      renderTwelve({ hidesPages: true });

      expect(screen.getAllByRole('rowheader')).toHaveLength(12);
      expect(screen.queryByRole('button', { name: /page/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Preferences' })).not.toBeInTheDocument();
    });
  });

  describe('when the list refetches after a row was selected', () => {
    it('should give the actions the current data of the selected row', async () => {
      // Arrange
      const user = userEvent.setup();
      const renderActions = vi.fn<(selected: Pipe | undefined) => null>(() => null);
      const { refetchWith } = renderTable([{ name: 'orders', state: 'CREATING' }], renderActions);
      await user.click(screen.getByRole('radio', { name: 'Select orders' }));

      // Act
      refetchWith([{ name: 'orders', state: 'RUNNING' }]);

      // Assert
      expect(renderActions).toHaveBeenLastCalledWith({ name: 'orders', state: 'RUNNING' });
    });

    it('should give the actions undefined when the selected row is gone', async () => {
      // Arrange
      const user = userEvent.setup();
      const renderActions = vi.fn<(selected: Pipe | undefined) => null>(() => null);
      const { refetchWith } = renderTable(
        [
          { name: 'orders', state: 'RUNNING' },
          { name: 'payments', state: 'RUNNING' },
        ],
        renderActions,
      );
      await user.click(screen.getByRole('radio', { name: 'Select orders' }));
      expect(renderActions).toHaveBeenLastCalledWith({ name: 'orders', state: 'RUNNING' });

      // Act
      refetchWith([{ name: 'payments', state: 'RUNNING' }]);

      // Assert
      expect(renderActions).toHaveBeenLastCalledWith(undefined);
    });
  });

  it('should save a cell that is edited in place', async () => {
    // Arrange
    const user = userEvent.setup();
    const submitEdit = vi.fn();
    render(
      <ResourceTable
        title="Pipes"
        query={createQuery([{ name: 'orders', state: 'RUNNING' }])}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (pipe) => pipe.name,
            editConfig: {
              editingCell: (_pipe, { setValue }) => (
                <input aria-label="Name" onChange={({ target }) => setValue(target.value)} />
              ),
            },
          },
        ]}
        getKey={(pipe) => pipe.name}
        getName={(pipe) => pipe.name}
        getSearchTexts={(pipe) => [pipe.name]}
        emptyTitle="No pipes"
        emptyDescription="No pipes to display."
        inlineEdit={{
          submitEdit,
          ariaLabels: {
            activateEditLabel: (_column, pipe) => `Edit ${pipe.name}`,
            submitEditLabel: () => 'Save',
          },
        }}
      />,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit orders' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'bills');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(submitEdit).toHaveBeenCalledWith(
      { name: 'orders', state: 'RUNNING' },
      expect.objectContaining({ id: 'name' }),
      'bills',
    );
  });
});
