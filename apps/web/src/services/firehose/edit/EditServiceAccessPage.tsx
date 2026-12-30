import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { InfoLink } from '../../../components/InfoLink';
import { type ServiceRoleChoice, serviceRoleError } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { useFormFlash } from '../../../shell/use-form-flash';
import { resourceNameFromArn } from '../../resource-pages';
import { FIREHOSE_PRINCIPAL, SERVICE_ACCESS_DESCRIPTION } from '../create/AdvancedSettings';
import { suggestStreamRoleName } from '../create/stream-draft';
import { firehosePaths } from '../firehose-paths';
import { FIREHOSE_SERVICE_ID, firehoseKeys, useSaveServiceRole } from '../firehose-queries';
import type { FirehoseStreamDetails } from '../firehose-types';
import { EditPageFrame } from './EditPageFrame';
import { EditStreamPage, findUnknownDestination } from './EditStreamPage';

const TITLE = 'Edit service access';

interface RoleValues {
  role: ServiceRoleChoice;
}

function toRoleValues({ roleArn }: FirehoseStreamDetails): RoleValues {
  return { role: { mode: 'existing', roleArn } };
}

function describeRole({ role }: RoleValues) {
  const name = role.mode === 'new' ? role.roleName : resourceNameFromArn(role.roleArn ?? '');
  return { 'IAM role': name };
}

/** The roles that only other tools can set apart, for example "for-backup for the backup". */
function describeSeparateRoles({
  roleArn,
  backupRoleArn,
  functionRoleArn,
}: FirehoseStreamDetails): string | null {
  const descriptions = [
    { arn: backupRoleArn, use: 'the backup' },
    { arn: functionRoleArn, use: 'the Lambda function' },
  ].flatMap(({ arn, use }) =>
    arn === null || arn === roleArn ? [] : [`${resourceNameFromArn(arn)} for ${use}`],
  );
  return descriptions.length > 0 ? descriptions.join(' and ') : null;
}

function ServiceAccessForm({ openedWith }: { openedWith: FirehoseStreamDetails }) {
  const { name, kinesisSource } = openedWith;
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash('edit-firehose-service-role');
  const save = useSaveServiceRole(name);
  const form = useEditForm(firehoseKeys.stream(name), openedWith, toRoleValues, {
    describe: describeRole,
  });
  const [defaultRoleName] = useState(() => suggestStreamRoleName(name, Date.now()));
  const [showErrors, setShowErrors] = useState(false);
  const { role } = form.values;
  const error = serviceRoleError(role);
  const separateRoles = describeSeparateRoles(form.state);

  function submit(): void {
    setShowErrors(true);
    if (error) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    save.mutate(
      { role, loaded: form.state.roleArn ?? undefined },
      {
        onSuccess: () => {
          reportSuccess(`The service role of ${name} was saved.`);
          navigate(firehosePaths.stream(name, 'configuration'));
        },
        onError: (saveError) => {
          if (!form.reloadAfter(saveError)) {
            reportFailure(saveError, `Failed to save the service role of ${name}`);
          }
        },
      },
    );
  }

  return (
    <EditPageFrame
      streamName={name}
      title={TITLE}
      isSaving={save.isPending || save.isSuccess}
      formRef={formRef}
      onSubmit={submit}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Service access" />}
            description={SERVICE_ACCESS_DESCRIPTION}
          >
            Service access
          </Header>
        }
      >
        <SpaceBetween size="l">
          <ServiceRoleField
            value={role}
            defaultRoleName={defaultRoleName}
            serviceId={FIREHOSE_SERVICE_ID}
            servicePrincipal={FIREHOSE_PRINCIPAL}
            errorText={showErrors ? error : null}
            onChange={(choice) => form.change({ role: choice })}
          />
          {role.mode === 'existing' && (
            <Alert type="info">
              If you choose an existing IAM role for Amazon Data Firehose, make sure the chosen IAM
              role has a proper trust policy and permissions required for your source and
              destination.
            </Alert>
          )}
          {separateRoles && (
            <Alert type="warning">
              Other roles in use: {separateRoles}. Another service role also replaces them, so it
              needs their permissions too.
            </Alert>
          )}
          {kinesisSource && (
            <Alert type="info">
              Firehose keeps reading the Kinesis data stream with the role{' '}
              {resourceNameFromArn(kinesisSource.roleArn)}. That one is fixed when a stream is
              created.
            </Alert>
          )}
        </SpaceBetween>
      </Container>
      {form.hasChanged && (
        <ChangedFieldsAlert setting="The service role" replaced={form.replaced} />
      )}
    </EditPageFrame>
  );
}

export function EditServiceAccessPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findUnknownDestination}>
      {(openedWith) => <ServiceAccessForm openedWith={openedWith} />}
    </EditStreamPage>
  );
}
