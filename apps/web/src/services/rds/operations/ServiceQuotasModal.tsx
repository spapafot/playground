import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import Table from '@cloudscape-design/components/table';

import { formatCount } from './operations-format';
import type { AccountQuota } from './operations-types';

interface ServiceQuotasModalProps {
  quotas: readonly AccountQuota[];
  onDismiss: () => void;
}

/**
 * "View service quota" opens the Service Quotas console, which Playground does not have; the
 * dialog lists DescribeAccountAttributes' quotas instead (convention). Mount it only while open.
 */
export function ServiceQuotasModal({ quotas, onDismiss }: ServiceQuotasModalProps) {
  return (
    <Modal
      visible
      size="medium"
      header="Service quotas"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <Table
        variant="borderless"
        items={[...quotas]}
        trackBy="name"
        ariaLabels={{ tableLabel: 'Service quotas' }}
        columnDefinitions={[
          { id: 'name', header: 'Quota name', cell: (quota) => quota.name, isRowHeader: true },
          { id: 'used', header: 'Used', cell: (quota) => formatCount(quota.used) },
          { id: 'max', header: 'Quota', cell: (quota) => formatCount(quota.max) },
        ]}
        empty={
          <Box textAlign="center" color="inherit">
            <b>No quotas</b>
          </Box>
        }
      />
    </Modal>
  );
}
