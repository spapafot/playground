import type { TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { formatBoolean, formatValue } from '../groups-format';
import type { Parameter } from '../groups-types';

// Eight columns do not fit a 1440 px window; these widths keep names and values readable and let
// the description take the rest (the table scrolls sideways, as the console's does)
const COLUMN_WIDTHS = {
  name: 260,
  value: 200,
  allowedValues: 180,
  source: 150,
  applyType: 130,
  dataType: 130,
  description: 360,
};

/**
 * The Parameters table columns of the details and edit pages (built without a capture, from
 * the console's parameter tables); the edit page swaps in its own "Values" cell.
 */
export function parameterColumns(
  valueCell: (parameter: Parameter) => ReactNode = (parameter) => formatValue(parameter.value),
): TableProps.ColumnDefinition<Parameter>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (parameter) => parameter.name,
      sortingField: 'name',
      isRowHeader: true,
      width: COLUMN_WIDTHS.name,
    },
    { id: 'value', header: 'Values', cell: valueCell, width: COLUMN_WIDTHS.value },
    {
      id: 'allowedValues',
      header: 'Allowed values',
      cell: (parameter) => formatValue(parameter.allowedValues),
      width: COLUMN_WIDTHS.allowedValues,
    },
    {
      id: 'modifiable',
      header: 'Modifiable',
      cell: (parameter) => formatBoolean(parameter.isModifiable),
    },
    {
      id: 'source',
      header: 'Source',
      cell: (parameter) => formatValue(parameter.source),
      sortingField: 'source',
      width: COLUMN_WIDTHS.source,
    },
    {
      id: 'applyType',
      header: 'Apply type',
      cell: (parameter) => formatValue(parameter.applyType),
      sortingField: 'applyType',
      width: COLUMN_WIDTHS.applyType,
    },
    {
      id: 'dataType',
      header: 'Data type',
      cell: (parameter) => formatValue(parameter.dataType),
      sortingField: 'dataType',
      width: COLUMN_WIDTHS.dataType,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (parameter) => formatValue(parameter.description),
      width: COLUMN_WIDTHS.description,
    },
  ];
}

export function matchesParameter(parameter: Parameter, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [parameter.name, parameter.value ?? '', parameter.description ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}
