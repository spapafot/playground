import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import type { SchemaAttribute, UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { applicationsPaths } from '../applications-paths';
import { useUpdateAppClient } from '../applications-queries';
import type { AppClientDetail } from '../applications-types';
import { AppClientLoader } from './AppClientLoader';
import {
  type AttributePermissions,
  isWritable,
  permissionAttributes,
  permissionsFromDetail,
  validatePermissions,
} from './attribute-permissions';
import { toClientChanges } from './client-changes';

interface PermissionCheckboxProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function PermissionCheckbox({ label, checked, disabled, onChange }: PermissionCheckboxProps) {
  return (
    <Checkbox
      ariaLabel={label}
      checked={checked}
      disabled={disabled}
      onChange={({ detail }) => onChange(detail.checked)}
    />
  );
}

function toggled(names: readonly string[], name: string, checked: boolean): string[] {
  return checked ? [...names, name] : names.filter((entry) => entry !== name);
}

interface EditPermissionsFormProps {
  pool: UserPoolDetail;
  appClient: AppClientDetail;
}

function EditPermissionsForm({ pool, appClient }: EditPermissionsFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateAppClient = useUpdateAppClient(pool.id, appClient.clientId);
  const attributes = permissionAttributes(pool.schemaAttributes);
  const opened = permissionsFromDetail(appClient, attributes);
  const [permissions, setPermissions] = useState<AttributePermissions>(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validatePermissions(permissions, attributes) : {};
  const detailPath = applicationsPaths.appClient(pool.id, appClient.clientId);
  const failure = dialogFailure(
    updateAppClient.error,
    'Failed to update the attribute permissions',
  );

  function setPermission(
    list: keyof AttributePermissions,
    attribute: SchemaAttribute,
    checked: boolean,
  ): void {
    setPermissions((current) => ({
      ...current,
      [list]: toggled(current[list], attribute.name, checked),
    }));
  }

  function canChangeWrite(attribute: SchemaAttribute): boolean {
    const isGranted = permissions.writeAttributes.includes(attribute.name);
    return isGranted ? !attribute.required : isWritable(attribute);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const changes = toClientChanges(opened, permissions, appClient);
    if (!changes) {
      navigate(detailPath);
      return;
    }
    setHasSubmitted(true);
    if (Object.keys(validatePermissions(permissions, attributes)).length > 0) return;
    updateAppClient.mutate(changes, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Attribute permissions of ${appClient.clientName} updated.`,
        });
        navigate(detailPath);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit attribute permissions</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateAppClient.isPending}
            onCancel={() => navigate(detailPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <FormField stretch errorText={errors.readAttributes ?? errors.writeAttributes}>
            <Table
              items={attributes}
              trackBy="name"
              ariaLabels={{ tableLabel: 'Attribute read and write permissions' }}
              columnDefinitions={[
                {
                  id: 'attribute',
                  header: 'Attribute',
                  cell: (attribute) => attribute.name,
                  isRowHeader: true,
                },
                {
                  id: 'required',
                  header: 'Required',
                  cell: (attribute) => (attribute.required ? 'Yes' : 'No'),
                },
                {
                  id: 'read',
                  header: 'Read',
                  cell: (attribute) => (
                    <PermissionCheckbox
                      label={`Read ${attribute.name}`}
                      checked={permissions.readAttributes.includes(attribute.name)}
                      onChange={(checked) => setPermission('readAttributes', attribute, checked)}
                    />
                  ),
                },
                {
                  id: 'write',
                  header: 'Write',
                  cell: (attribute) => (
                    <PermissionCheckbox
                      label={`Write ${attribute.name}`}
                      checked={permissions.writeAttributes.includes(attribute.name)}
                      disabled={!canChangeWrite(attribute)}
                      onChange={(checked) => setPermission('writeAttributes', attribute, checked)}
                    />
                  ),
                },
              ]}
              header={
                <Header
                  variant="h2"
                  description="Choose the standard and custom attributes that this app client can read and write. Required attributes are locked as writable. An app client cannot write an attribute whose value cannot change, or whether an email address or a phone number is verified."
                >
                  Attribute read and write permissions
                </Header>
              }
            />
          </FormField>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditAttributePermissionsPage() {
  const { poolId = '', clientId = '' } = useParams();
  const pool = useUserPool(poolId);
  return (
    <AppClientLoader poolId={poolId} clientId={clientId}>
      {(appClient) => (
        <EditFormLoader query={pool} resourceLabel="user pool">
          {(openedPool) => <EditPermissionsForm pool={openedPool} appClient={appClient} />}
        </EditFormLoader>
      )}
    </AppClientLoader>
  );
}
