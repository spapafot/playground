import { changedFields } from '../../../../utils/changed-fields';
import type { BillingMode, TableSummary, UpdateTableInput } from '../../dynamodb-types';

/** The console's default for new provisioned tables. */
export const DEFAULT_CAPACITY_UNITS = 5;
const MIN_CAPACITY_UNITS = 1;

export const CAPACITY_UNITS_CONSTRAINT = 'Must be at least 1.';
const CAPACITY_UNITS_ERROR = 'Enter a whole number of at least 1.';

/** Capacity units stay text while they are edited, so a cleared field is not 0. */
export interface CapacityValues {
  billingMode: BillingMode;
  readCapacity: string;
  writeCapacity: string;
}

export interface CapacityErrors {
  readCapacity?: string;
  writeCapacity?: string;
}

export const DEFAULT_CAPACITY_VALUES: CapacityValues = {
  billingMode: 'PAY_PER_REQUEST',
  readCapacity: String(DEFAULT_CAPACITY_UNITS),
  writeCapacity: String(DEFAULT_CAPACITY_UNITS),
};

export function capacityValuesFromTable(table: TableSummary): CapacityValues {
  return {
    billingMode: table.billingMode,
    readCapacity: String(table.readCapacity ?? DEFAULT_CAPACITY_UNITS),
    writeCapacity: String(table.writeCapacity ?? DEFAULT_CAPACITY_UNITS),
  };
}

function isValidUnits(text: string): boolean {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return false;
  }
  return Number(trimmed) >= MIN_CAPACITY_UNITS;
}

export function validateCapacity(values: CapacityValues): CapacityErrors {
  if (values.billingMode !== 'PROVISIONED') {
    return {};
  }
  const errors: CapacityErrors = {};
  if (!isValidUnits(values.readCapacity)) {
    errors.readCapacity = CAPACITY_UNITS_ERROR;
  }
  if (!isValidUnits(values.writeCapacity)) {
    errors.writeCapacity = CAPACITY_UNITS_ERROR;
  }
  return errors;
}

export function hasCapacityErrors(errors: CapacityErrors): boolean {
  return errors.readCapacity !== undefined || errors.writeCapacity !== undefined;
}

/** The provisioned units of valid values; call after validateCapacity passed. */
export function toCapacityUnits(values: CapacityValues): {
  readCapacity: number;
  writeCapacity: number;
} {
  return {
    readCapacity: Number(values.readCapacity.trim()),
    writeCapacity: Number(values.writeCapacity.trim()),
  };
}

/**
 * The PATCH body for valid values, or null when nothing changed. `table` is the one that the form
 * was opened with: units that the user left alone are not sent, as they can have changed since.
 */
export function buildCapacityUpdate(
  table: TableSummary,
  values: CapacityValues,
): UpdateTableInput | null {
  if (values.billingMode === 'PAY_PER_REQUEST') {
    return table.billingMode === 'PAY_PER_REQUEST' ? null : { billingMode: 'PAY_PER_REQUEST' };
  }
  const units = toCapacityUnits(values);
  if (table.billingMode !== 'PROVISIONED') {
    return { billingMode: 'PROVISIONED', ...units };
  }
  const changes = changedFields(toCapacityUnits(capacityValuesFromTable(table)), units);
  return Object.keys(changes).length > 0 ? changes : null;
}
