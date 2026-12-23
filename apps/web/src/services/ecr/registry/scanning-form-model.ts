import {
  filtersOf,
  MATCH_ALL_FILTER,
  toFilterList,
  validateDraft,
  validateScanFilter,
  type FilterList,
  type FilterRules,
} from './filter-list';
import type { RegistryScanning, SaveScanningInput, ScanType } from './registry-queries';

/** Counts the filters of both frequencies together. */
const MAX_SCAN_FILTERS = 100;

export const SCAN_FILTER_RULES: FilterRules = {
  maxFilters: MAX_SCAN_FILTERS,
  validateFilter: validateScanFilter,
};

export interface ScanningFormValues {
  scanType: ScanType;
  continuous: FilterList;
  onPush: FilterList;
}

export interface ScanningFormErrors {
  continuous: string | null;
  onPush: string | null;
}

export function toScanningFormValues(scanning: RegistryScanning): ScanningFormValues {
  return {
    scanType: scanning.scanType,
    continuous: toFilterList(scanning.continuousScanFilters),
    onPush: toFilterList(scanning.scanOnPushFilters),
  };
}

function rebaseFilters(
  { added, draft }: FilterList,
  before: readonly string[],
  after: readonly string[],
): FilterList {
  const kept = after.filter((filter) => added.includes(filter) || !before.includes(filter));
  const own = added.filter((filter) => !before.includes(filter) && !after.includes(filter));
  return { added: [...kept, ...own], draft };
}

/** What the user changed, applied to the configuration that someone else saved meanwhile. */
export function rebaseScanningForm(
  values: ScanningFormValues,
  before: RegistryScanning,
  after: RegistryScanning,
): ScanningFormValues {
  return {
    scanType: values.scanType === before.scanType ? after.scanType : values.scanType,
    continuous: rebaseFilters(
      values.continuous,
      before.continuousScanFilters,
      after.continuousScanFilters,
    ),
    onPush: rebaseFilters(values.onPush, before.scanOnPushFilters, after.scanOnPushFilters),
  };
}

export function toScanning({
  scanType,
  continuous,
  onPush,
}: ScanningFormValues): Omit<SaveScanningInput, 'loaded'> {
  return {
    scanType,
    // Basic scanning cannot scan continuously, so the hidden filters are not sent
    continuousScanFilters: scanType === 'ENHANCED' ? filtersOf(continuous) : [],
    scanOnPushFilters: filtersOf(onPush),
  };
}

export function matchesAll(list: FilterList): boolean {
  return list.added.includes(MATCH_ALL_FILTER);
}

export function validateScanningForm(values: ScanningFormValues): ScanningFormErrors {
  const { continuousScanFilters, scanOnPushFilters } = toScanning(values);
  const isOverLimit = continuousScanFilters.length + scanOnPushFilters.length > MAX_SCAN_FILTERS;
  return {
    continuous:
      values.scanType === 'ENHANCED' ? validateDraft(values.continuous, SCAN_FILTER_RULES) : null,
    onPush:
      validateDraft(values.onPush, SCAN_FILTER_RULES) ??
      (isOverLimit ? `Both lists together can have up to ${MAX_SCAN_FILTERS} filters.` : null),
  };
}

export function scanTypeLabel(scanType: ScanType): string {
  return scanType === 'ENHANCED' ? 'Enhanced scanning' : 'Basic scanning';
}

/** "All repositories", the filters, or "None". */
export function formatScanFilters(filters: readonly string[]): string {
  if (filters.length === 0) return 'None';
  return filters.includes(MATCH_ALL_FILTER) ? 'All repositories' : filters.join(', ');
}
