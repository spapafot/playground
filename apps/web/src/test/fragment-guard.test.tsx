import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ControlGroup from '@cloudscape-design/components/control-group';
import DateRangePicker from '@cloudscape-design/components/date-range-picker';
import Grid from '@cloudscape-design/components/grid';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { DATE_LOCALE } from '../utils/date-locale';
import { takeFlattenedFragments } from './fragment-guard';

const FRAGMENT = (
  <>
    <Box>First</Box>
    <Box>Second</Box>
  </>
);

function FragmentComponent() {
  return FRAGMENT;
}

// Each layout with its own wrapper: a class name that Cloudscape changes fails its case here
const LAYOUTS: [string, string, (children: ReactNode) => ReactNode][] = [
  ['SpaceBetween', 'SpaceBetween', (items) => <SpaceBetween size="l">{items}</SpaceBetween>],
  [
    'Grid',
    'Grid or ColumnLayout',
    (items) => <Grid gridDefinition={[{ colspan: 6 }]}>{items}</Grid>,
  ],
  [
    'ColumnLayout',
    'Grid or ColumnLayout',
    (items) => <ColumnLayout columns={2}>{items}</ColumnLayout>,
  ],
  [
    'ColumnLayout with a minimum column width',
    'ColumnLayout',
    (items) => (
      <ColumnLayout columns={2} minColumnWidth={100}>
        {items}
      </ColumnLayout>
    ),
  ],
  ['ControlGroup', 'ControlGroup', (items) => <ControlGroup>{items}</ControlGroup>],
];

describe('fragment guard', () => {
  it.each(LAYOUTS)('should find a fragment in a %s', (_title, layoutName, renderLayout) => {
    // Act
    render(renderLayout(FRAGMENT));

    // Assert
    expect(takeFlattenedFragments()).toEqual([`${layoutName}: "First" + "Second"`]);
  });

  it('should find a fragment that a component returns', () => {
    // Act
    render(
      <SpaceBetween size="l">
        <FragmentComponent />
      </SpaceBetween>,
    );

    // Assert
    expect(takeFlattenedFragments()).toEqual(['SpaceBetween: "First" + "Second"']);
  });

  it('should find a fragment that was removed again', async () => {
    // Arrange
    const { rerender } = render(<SpaceBetween size="l">{FRAGMENT}</SpaceBetween>);
    // The observer reports once the current task ends, as between two steps of a user
    await Promise.resolve();

    // Act
    rerender(<SpaceBetween size="l">{null}</SpaceBetween>);

    // Assert
    expect(takeFlattenedFragments()).toHaveLength(1);
  });

  it('should find a second item that appears later', () => {
    // Arrange
    const { rerender } = render(
      <SpaceBetween size="l">
        <>
          <Box>First</Box>
        </>
      </SpaceBetween>,
    );
    expect(takeFlattenedFragments()).toEqual([]);

    // Act
    rerender(
      <SpaceBetween size="l">
        <>
          <Box>First</Box>
          <Box>Second</Box>
        </>
      </SpaceBetween>,
    );

    // Assert
    expect(takeFlattenedFragments()).toHaveLength(1);
  });

  it('should find a nested SpaceBetween without items, which leaves a second gap', () => {
    // Act
    render(
      <SpaceBetween size="l">
        <Box>First</Box>
        <SpaceBetween size="l">{[]}</SpaceBetween>
        <Box>Second</Box>
      </SpaceBetween>,
    );

    // Assert
    expect(takeFlattenedFragments()).toEqual(['SpaceBetween: an empty SpaceBetween after "First"']);
  });

  it('should find a nested SpaceBetween that loses its last item', () => {
    // Arrange
    const renderGroup = (item: ReactNode) => (
      <SpaceBetween size="l">
        <Box>First</Box>
        <SpaceBetween size="l">{item}</SpaceBetween>
      </SpaceBetween>
    );
    const { rerender } = render(renderGroup(<Box>Second</Box>));
    expect(takeFlattenedFragments()).toEqual([]);

    // Act
    rerender(renderGroup(null));

    // Assert
    expect(takeFlattenedFragments()).toHaveLength(1);
  });

  it('should accept a component that renders nothing, which Cloudscape hides', () => {
    // Arrange
    const Nothing = () => null;

    // Act
    render(
      <SpaceBetween size="l">
        <Box>First</Box>
        <Nothing />
      </SpaceBetween>,
    );

    // Assert
    expect(takeFlattenedFragments()).toEqual([]);
  });

  it.fails('should fail the test that rendered the fragment', () => {
    render(<SpaceBetween size="l">{FRAGMENT}</SpaceBetween>);
  });

  it('should accept items that are children of their own', () => {
    // Act
    render(
      <SpaceBetween size="l">
        <Box>First</Box>
        <SpaceBetween size="l">
          <Box>Second</Box>
          <Box>Third</Box>
        </SpaceBetween>
      </SpaceBetween>,
    );

    // Assert
    expect(takeFlattenedFragments()).toEqual([]);
  });

  it("should accept Cloudscape's own markup", async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <>
        <KeyValuePairs columns={2} items={[{ label: 'Name', value: 'orders' }]} />
        <DateRangePicker
          value={null}
          locale={DATE_LOCALE}
          placeholder="Choose a range"
          relativeOptions={[]}
          rangeSelectorMode="absolute-only"
          isValidRange={() => ({ valid: true })}
          onChange={() => undefined}
        />
      </>,
    );

    // Act
    await user.click(screen.getByRole('button', { name: /Choose a range/ }));

    // Assert
    expect(document.querySelectorAll('td').length).toBeGreaterThan(0);
    expect(takeFlattenedFragments()).toEqual([]);
  });
});
