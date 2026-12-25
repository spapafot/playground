import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { cognitoPaths } from '../cognito-paths';
import { useUserPool } from '../cognito-queries';
import type { UserPoolDetail } from '../cognito-types';
import { EditFormLoader } from '../EditFormLoader';
import { UserPoolNotFound } from './PoolContent';
import { useSetDeletionProtection } from './pools-queries';

/** Built without a capture: a full page, as the console's other Edit buttons open one. */
function DeletionProtectionForm({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const save = useSetDeletionProtection();
  const wasActive = pool.deletionProtection === 'ACTIVE';
  const [isActive, setIsActive] = useState(wasActive);
  const securityPath = cognitoPaths.section(pool.id, 'userPoolSecurity');

  const failure = dialogFailure(save.error, 'Failed to update deletion protection');

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (isActive === wasActive) {
      navigate(securityPath);
      return;
    }
    save.mutate(
      { poolId: pool.id, value: isActive ? 'ACTIVE' : 'INACTIVE' },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Deletion protection for user pool ${pool.name} updated.`,
          });
          navigate(securityPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit deletion protection</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={save.isPending}
            onCancel={() => navigate(securityPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Deletion protection</Header>}>
            <FormField label="Deletion protection">
              <Checkbox
                checked={isActive}
                description="Prevents the user pool from being deleted. To delete a protected user pool, deactivate deletion protection first."
                onChange={({ detail }) => setIsActive(detail.checked)}
              >
                Activate deletion protection
              </Checkbox>
            </FormField>
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditDeletionProtectionPage() {
  const { poolId = '' } = useParams();
  return (
    <EditFormLoader
      query={useUserPool(poolId)}
      resourceLabel="user pool"
      notFound={<UserPoolNotFound poolId={poolId} />}
    >
      {(pool) => <DeletionProtectionForm pool={pool} />}
    </EditFormLoader>
  );
}
