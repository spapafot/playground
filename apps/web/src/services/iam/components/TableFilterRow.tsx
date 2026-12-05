import type { ReactNode } from 'react';

import './iam-tables.css';

interface TableFilterRowProps {
  /** The TextFilter. */
  search: ReactNode;
  /** A select next to it, for example PolicyTypeSelect. */
  select?: ReactNode;
}

/** Lays out a table's search box with a "Filter by ..." select, as on IAM policy tables. */
export function TableFilterRow({ search, select }: TableFilterRowProps) {
  return (
    <div className="iam-table-filter">
      <div className="iam-table-filter-search">{search}</div>
      {select && <div className="iam-table-filter-select">{select}</div>}
    </div>
  );
}
