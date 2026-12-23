import type { TableProps } from '@cloudscape-design/components/table';

import { COLUMN_WIDTHS } from '../components/column-widths';
import { ResourceLink } from '../components/network-links';
import {
  AttachedResourceLink,
  formatAttachedResourceType,
} from '../transit-gateway-attachments/attached-resource';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { transitGatewayAttachmentPaths } from '../vpc-paths';
import type { AttachmentReference } from './route-tables-api';

/** The attachment of an entry with its resource; "-" for an entry that drops its traffic. */
export function attachmentColumns<Entry>(
  getAttachment: (entry: Entry) => AttachmentReference | null | undefined,
): TableProps.ColumnDefinition<Entry>[] {
  return [
    {
      id: 'attachmentId',
      header: 'Attachment ID',
      minWidth: COLUMN_WIDTHS.id,
      cell: (entry) => (
        <ResourceLink
          paths={transitGatewayAttachmentPaths}
          id={getAttachment(entry)?.attachmentId}
        />
      ),
    },
    {
      id: 'resourceType',
      header: 'Resource type',
      cell: (entry) => {
        const attachment = getAttachment(entry);
        return attachment ? formatAttachedResourceType(attachment) : MISSING_VALUE;
      },
    },
    {
      id: 'resourceId',
      header: 'Resource ID',
      minWidth: COLUMN_WIDTHS.id,
      cell: (entry) => {
        const attachment = getAttachment(entry);
        return attachment ? <AttachedResourceLink resource={attachment} /> : MISSING_VALUE;
      },
    },
  ];
}
