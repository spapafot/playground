import Box from '@cloudscape-design/components/box';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { formatTimeAgo } from '../iam-format';

export interface LastActivityRow {
  name: string;
  lastUsedDate: string | null;
}

interface LastActivityTableProps {
  /** "Role name" or "User name". */
  nameHeader: string;
  rows: LastActivityRow[];
}

const ACCESS_ADVISOR_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_last-accessed.html';
const ACTIVITY_NOTE =
  'Note: Recent activity usually appears within 4 hours. Data is stored for a maximum of 365 ' +
  'days, depending when your region began supporting this feature.';

/** The bordered "<name> | Last activity" table and its note, as in the delete dialogs. */
export function LastActivityTable({ nameHeader, rows }: LastActivityTableProps) {
  return (
    <SpaceBetween size="m">
      <Table
        variant="borderless"
        items={rows}
        trackBy="name"
        columnDefinitions={[
          { id: 'name', header: nameHeader, cell: (row) => row.name, isRowHeader: true },
          {
            id: 'lastActivity',
            header: 'Last activity',
            cell: (row) => formatTimeAgo(row.lastUsedDate),
          },
        ]}
      />
      <Box variant="small" color="text-body-secondary">
        {ACTIVITY_NOTE}{' '}
        <Link external variant="primary" fontSize="body-s" href={ACCESS_ADVISOR_DOCUMENTATION_URL}>
          Learn more
        </Link>
      </Box>
    </SpaceBetween>
  );
}
