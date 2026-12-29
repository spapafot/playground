import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { ParameterNotFound } from '../components/ParameterNotFound';
import { PublicParameterAlert } from '../components/PublicParameterAlert';
import { dataTypesForEdit } from '../data-types';
import { type ParameterSettings, refusedField } from '../parameter-validation';
import { isPublicParameter, ssmPaths } from '../ssm-paths';
import {
  type ParameterEditState,
  ssmKeys,
  useParameterEditState,
  useUpdateParameter,
} from '../ssm-queries';
import { HierarchyHint } from './HierarchyHint';
import {
  describeEdit,
  parameterTypeOf,
  toEditedSettings,
  toParameterChanges,
  validateEdit,
} from './parameter-edit';
import { ParameterDetailsContainer } from './ParameterDetailsContainer';
import { PoliciesContainer } from './PoliciesContainer';

function EditParameterForm({ name, openedWith }: { name: string; openedWith: ParameterEditState }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateParameter = useUpdateParameter(name);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useEditForm(ssmKeys.editState(name), openedWith, toEditedSettings, {
    describe: describeEdit,
  });
  const { state, opened, values } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const type = parameterTypeOf(state);
  const invalid = validateEdit(opened, values, type);
  const refused = refusedField(updateParameter.error);
  const errors = hasSubmitted ? { ...refused, ...invalid } : {};
  const detailsPath = ssmPaths.parameter(name);

  function change(changes: Partial<ParameterSettings>): void {
    // What was refused may be gone with this change
    if (updateParameter.isError) updateParameter.reset();
    form.change(changes);
  }

  function focusError(): void {
    if (formRef.current) focusInvalidField(formRef.current);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(invalid).length > 0) {
      focusError();
      return;
    }
    const changes = toParameterChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updateParameter.mutate(
      { ...changes, loaded: { version: state.parameter.version } },
      {
        onSuccess: ({ version }) => {
          notify({
            type: 'success',
            content: `Parameter ${name} was updated. Its version is now ${version}.`,
          });
          navigate(detailsPath);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) focusError();
        },
      },
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit parameter</Header>}
        errorText={
          Object.keys(refused).length > 0
            ? undefined
            : saveFailure(updateParameter.error, 'Failed to save the parameter')?.content
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateParameter.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {state.decryptionError !== null && (
            <Alert type="warning" header="The value of this parameter can't be decrypted">
              {state.decryptionError} Enter a new value, and choose another key if this one no
              longer works.
            </Alert>
          )}
          <ParameterDetailsContainer
            nameField={
              <FormField label="Name" constraintText={<HierarchyHint />} stretch>
                <Input type="search" value={state.parameter.name} disabled />
              </FormField>
            }
            typeField={
              <FormField label="Type" stretch>
                <Input value={type} disabled />
              </FormField>
            }
            isSecure={type === 'SecureString'}
            dataTypes={dataTypesForEdit(type, opened.dataType)}
            storedTier={opened.tier}
            values={values}
            errors={errors}
            onChange={change}
          />
          {values.tier === 'Advanced' && (
            <PoliciesContainer
              value={values.policies}
              errors={errors.policies}
              onChange={(policies) => change({ policies })}
            />
          )}
          {form.hasChanged && (
            <ChangedFieldsAlert setting="The parameter" replaced={form.replaced} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function OwnParameterEditor({ name }: { name: string }) {
  const query = useParameterEditState(name);
  const state = freshData(query);

  if (isNotFound(query.error)) return <ParameterNotFound name={name} />;
  if (state) {
    return (
      <OpenedForm openedWith={state}>
        {(opened) => <EditParameterForm name={name} openedWith={opened} />}
      </OpenedForm>
    );
  }
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="parameter"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading parameter" />;
}

/** A new version of a parameter. For a SecureString the form holds the decrypted value. */
export function EditParameterPage() {
  const { name = '' } = useParams();
  return isPublicParameter(name) ? <PublicParameterAlert /> : <OwnParameterEditor name={name} />;
}
