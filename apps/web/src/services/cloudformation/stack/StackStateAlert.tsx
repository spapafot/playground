import Alert from '@cloudscape-design/components/alert';

import { RouterLink } from '../../../components/RouterLink';
import { cloudformationPaths } from '../cloudformation-paths';
import type { StackDetail } from '../cloudformation-types';
import { REVIEW_STATUS } from '../stack-status';

/** "Delete canceled. Cannot delete export ... as it is in use by ...". */
const DELETE_CANCELED = /^Delete cancell?ed/i;

/** What the status alone doesn't tell: why the stack is still there, or what it waits for. */
export function StackStateAlert({ stack }: { stack: StackDetail }) {
  const { id, status, statusReason } = stack;
  if (statusReason && DELETE_CANCELED.test(statusReason)) {
    return (
      <Alert type="warning" header="The stack was not deleted">
        {statusReason} <RouterLink href={cloudformationPaths.exports}>View exports</RouterLink>
      </Alert>
    );
  }
  if (status === REVIEW_STATUS) {
    return (
      <Alert type="info" header="The stack does not exist yet">
        CloudFormation creates it when you execute one of its{' '}
        <RouterLink href={cloudformationPaths.stack(id, 'change-sets')}>change sets</RouterLink>. To
        add another change set, start with Create stack, give the same stack name and end with
        Create change set.
      </Alert>
    );
  }
  if (status === 'UPDATE_ROLLBACK_FAILED') {
    return (
      <Alert type="error" header="The rollback of the last update failed">
        {statusReason} Remove the cause, then choose Continue update rollback in the Stack actions
        menu. There you can also skip resources that cannot be rolled back.
      </Alert>
    );
  }
  return null;
}
