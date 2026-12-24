import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ActionDialog } from '../components/ActionDialog';
import { useCreateDefaultVpc } from './vpcs-queries';

export const CREATE_DEFAULT_VPC_TITLE = 'Create default VPC';

const CREATED_RESOURCES = [
  'A VPC with the IPv4 CIDR block 172.31.0.0/16',
  'A default subnet with a /20 block in each Availability Zone',
  'An internet gateway, with a route to it in the main route table',
  'A default security group and a default network ACL',
];

/** Creates the default VPC of the Region again, after it was deleted outside Playground. */
export function CreateDefaultVpcDialog({ onDismiss }: { onDismiss: () => void }) {
  return (
    <ActionDialog
      title={CREATE_DEFAULT_VPC_TITLE}
      confirmLabel={CREATE_DEFAULT_VPC_TITLE}
      action={useCreateDefaultVpc()}
      toInput={() => undefined}
      successText="The default VPC was created."
      failureHeader="Failed to create the default VPC"
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box>This Region has no default VPC. A new one gets:</Box>
        <ul>
          {CREATED_RESOURCES.map((resource) => (
            <li key={resource}>{resource}</li>
          ))}
        </ul>
      </SpaceBetween>
    </ActionDialog>
  );
}
