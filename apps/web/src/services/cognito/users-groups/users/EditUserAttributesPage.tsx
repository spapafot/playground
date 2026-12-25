import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import type { SchemaAttribute, UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { userDisplayName } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useUpdateUserAttributes, useUser, usersGroupsKeys } from '../users-groups-queries';
import type { CognitoUser, UserAttribute } from '../users-groups-types';
import {
  contactAttributes,
  diffUserAttributes,
  editableAttributes,
  hasAttributeChanges,
} from './user-attribute-changes';

const BOOLEAN_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
];

interface RowErrors {
  name?: string;
  value?: string;
}

function validateRows(rows: readonly UserAttribute[]): RowErrors[] {
  return rows.map((row) => ({
    name: row.name ? undefined : 'Choose an attribute.',
    value: row.value === '' ? 'Enter a value, or remove the attribute.' : undefined,
  }));
}

function hasRowErrors(errors: readonly RowErrors[]): boolean {
  return errors.some((error) => error.name !== undefined || error.value !== undefined);
}

interface EditFormProps {
  pool: UserPoolDetail;
  user: CognitoUser;
}

/** Built without a capture: one row per attribute the pool lets an administrator change. */
function EditUserAttributesForm({ pool, user }: EditFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateAttributes = useUpdateUserAttributes(pool.id, user.userName);
  const loaded = useLoadedState(usersGroupsKeys.user(pool.id, user.userName), user);
  const editable = editableAttributes(pool.schemaAttributes);
  const schemaByName = new Map<string, SchemaAttribute>(
    editable.map((attribute) => [attribute.name, attribute]),
  );
  const original = user.attributes.filter((attribute) => schemaByName.has(attribute.name));
  const [rows, setRows] = useState<UserAttribute[]>(original);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const rowErrors = hasSubmitted ? validateRows(rows) : [];
  const userPath = usersGroupsPaths.user(pool.id, user.userName);
  const failure = saveFailure(updateAttributes.error, 'Failed to update user attributes');
  const usedNames = new Set(rows.map((row) => row.name));
  const canAddRow = editable.some((attribute) => !usedNames.has(attribute.name));

  function updateRow(index: number, changes: Partial<UserAttribute>): void {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)),
    );
  }

  function nameOptions(currentName: string): SelectProps.Option[] {
    return editable
      .filter((attribute) => attribute.name === currentName || !usedNames.has(attribute.name))
      .map((attribute) => ({ value: attribute.name, label: attribute.name }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasRowErrors(validateRows(rows))) return;
    const changes = diffUserAttributes(original, rows);
    if (!hasAttributeChanges(changes)) {
      navigate(userPath);
      return;
    }
    updateAttributes.mutate(
      { ...changes, loaded: contactAttributes(loaded.state.attributes) },
      {
        onError: (error) => loaded.reloadAfter(error),
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Attributes of user ${userDisplayName(user)} updated.`,
          });
          navigate(userPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit user attributes</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateAttributes.isPending}
            onCancel={() => navigate(userPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Sub and attributes that can't change after a user is created are not listed. Required attributes can't be removed."
              >
                User attributes
              </Header>
            }
          >
            <AttributeEditor
              items={rows}
              addButtonText="Add attribute"
              removeButtonText="Remove"
              disableAddButton={!canAddRow}
              empty="This user has no attributes that can be edited."
              isItemRemovable={(row) => !schemaByName.get(row.name)?.required}
              definition={[
                {
                  label: 'Attribute name',
                  control: (row, index) => (
                    <Select
                      selectedOption={row.name ? { value: row.name, label: row.name } : null}
                      options={nameOptions(row.name)}
                      placeholder="Choose an attribute"
                      ariaLabel={`Attribute name ${index + 1}`}
                      filteringType="auto"
                      onChange={({ detail }) =>
                        updateRow(index, { name: detail.selectedOption.value ?? '' })
                      }
                    />
                  ),
                  errorText: (_row, index) => rowErrors[index]?.name,
                },
                {
                  label: 'Value',
                  control: (row, index) =>
                    schemaByName.get(row.name)?.dataType === 'Boolean' ? (
                      <Select
                        selectedOption={
                          BOOLEAN_OPTIONS.find((option) => option.value === row.value) ?? null
                        }
                        options={BOOLEAN_OPTIONS}
                        placeholder="Choose a value"
                        ariaLabel={`Value ${index + 1}`}
                        onChange={({ detail }) =>
                          updateRow(index, { value: detail.selectedOption.value ?? '' })
                        }
                      />
                    ) : (
                      <Input
                        value={row.value}
                        ariaLabel={`Value ${index + 1}`}
                        onChange={({ detail }) => updateRow(index, { value: detail.value })}
                      />
                    ),
                  errorText: (_row, index) => rowErrors[index]?.value,
                },
              ]}
              onAddButtonClick={() => setRows((current) => [...current, { name: '', value: '' }])}
              onRemoveButtonClick={({ detail }) =>
                setRows((current) => current.filter((_row, index) => index !== detail.itemIndex))
              }
            />
          </Container>
          {loaded.hasChanged && (
            <ChangedElsewhereAlert setting="The email address or phone number">
              Save again to replace the ones that you changed, and whether they are verified, with
              the values on this page, or cancel to see the current ones.
            </ChangedElsewhereAlert>
          )}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditUserAttributesPage() {
  const { poolId = '', userName = '' } = useParams();
  const user = useUser(poolId, userName);
  const pool = useUserPool(poolId);

  return (
    <EditFormLoader
      query={user}
      resourceLabel="user"
      notFound={
        <NotFoundState
          title="User not found"
          message={`The user ${userName} does not exist in this user pool.`}
          backHref={usersGroupsPaths.users(poolId)}
          backText="Go to Users"
        />
      }
    >
      {(openedUser) => (
        <EditFormLoader query={pool} resourceLabel="user pool">
          {(openedPool) => <EditUserAttributesForm pool={openedPool} user={openedUser} />}
        </EditFormLoader>
      )}
    </EditFormLoader>
  );
}
