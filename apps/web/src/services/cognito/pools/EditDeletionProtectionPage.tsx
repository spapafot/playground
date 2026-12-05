import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cognitoPaths } from '../cognito-paths';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from './PoolContent';
import { useSetDeletionProtection } from './pools-queries';

/** Built without a capture: a full page, as the console's other Edit buttons open one. */
function DeletionProtectionForm({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useSetDeletionProtection();
  const [isActive, setIsActive] = useState(pool.deletionProtection === 'ACTIVE');
  const securityPath = cognitoPaths.section(pool.id, 'userPoolSecurity');

  function submit(event: FormEvent): void {
    event.preventDefault();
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
        onError: (error) => reportError(error, 'Failed to update deletion protection'),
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
      </Form>
    </form>
  );
}

export function EditDeletionProtectionPage() {
  const { poolId = '' } = useParams();
  return (
    <PoolContent poolId={poolId}>{(pool) => <DeletionProtectionForm pool={pool} />}</PoolContent>
  );
}
