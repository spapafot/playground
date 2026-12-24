import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { NotFoundState } from '../../../components/NotFoundState';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { FunctionPageState } from '../components/FunctionPageState';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { qualifiedFunctionName, useQualifierParam } from '../qualifier-param';
import {
  lambdaQueryKeys,
  useAddPolicyStatement,
  useFunction,
  useFunctionPolicy,
  useReplacePolicyStatement,
} from '../lambda-queries';
import type {
  AddPermissionInput,
  FunctionDetail,
  FunctionPolicy,
  PermissionPrincipalType,
} from '../lambda-types';
import {
  EMPTY_PERMISSION_FORM,
  INVOKE_ACTION,
  permissionFormValues,
  validatePermissionForm,
  type PermissionFormValues,
} from './permission-form';

const HTTP_CONFLICT = 409;

const PRINCIPAL_TYPES = [
  {
    value: 'service',
    label: 'AWS service',
    description:
      'Let a service, such as Amazon SNS or Amazon EventBridge, invoke the function for a resource.',
  },
  {
    value: 'account',
    label: 'AWS account',
    description: 'Let an AWS account, or an IAM user or role in it, invoke the function.',
  },
];

// The services whose deliveries to Lambda depend on this statement in the emulator
const SERVICE_PRINCIPALS = [
  { value: 'sns.amazonaws.com', description: 'Amazon SNS' },
  { value: 'events.amazonaws.com', description: 'Amazon EventBridge' },
  { value: 'apigateway.amazonaws.com', description: 'Amazon API Gateway' },
];

const ACTION_OPTION = { value: INVOKE_ACTION, label: INVOKE_ACTION };

function OptionalLabel({ text }: { text: string }) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}

interface PermissionStatementFormProps {
  functionName: string;
  title: string;
  initialValues: PermissionFormValues;
  /** An edit keeps the statement ID, because Lambda adds the statement again under it. */
  isEdit: boolean;
  isSubmitting: boolean;
  notice?: ReactNode;
  onSubmit: (input: AddPermissionInput, onConflict: () => void) => void;
}

function PermissionStatementForm({
  functionName,
  title,
  initialValues,
  isEdit,
  isSubmitting,
  notice,
  onSubmit,
}: PermissionStatementFormProps) {
  const navigate = useNavigate();
  const qualifier = useQualifierParam();
  const [values, setValues] = useState(initialValues);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [conflictingId, setConflictingId] = useState<string | null>(null);
  const { errors, input } = validatePermissionForm(values);
  const shownErrors = isSubmitted ? errors : {};
  const statementIdError =
    shownErrors.statementId ??
    (conflictingId !== null && conflictingId === values.statementId.trim()
      ? 'A statement with this ID already exists. Enter another statement ID.'
      : undefined);
  const isService = values.principalType === 'service';
  const permissionsPath = lambdaPaths.configuration(functionName, 'permissions', qualifier);
  const setField = (key: keyof PermissionFormValues) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!input) return;
    if (isEdit && Object.keys(changedFields(initialValues, values)).length === 0) {
      navigate(permissionsPath);
      return;
    }
    onSubmit(input, () => setConflictingId(input.statementId));
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(permissionsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Policy statement" />}>
                Policy statement
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Statement type">
                <RadioGroup
                  value={values.principalType}
                  items={PRINCIPAL_TYPES}
                  ariaLabel="Statement type"
                  onChange={({ detail }) =>
                    setValues((current) => ({
                      ...current,
                      principalType: detail.value as PermissionPrincipalType,
                      principal: '',
                    }))
                  }
                />
              </FormField>
              <FormField
                label="Statement ID"
                description="A name for this statement, unique in the function's policy."
                constraintText="Up to 100 characters: letters, numbers, hyphens (-) and underscores (_)."
                errorText={statementIdError}
              >
                <Input
                  value={values.statementId}
                  disabled={isEdit}
                  ariaLabel="Statement ID"
                  onChange={({ detail }) => setField('statementId')(detail.value)}
                />
              </FormField>
              {isService ? (
                <FormField
                  label="Principal"
                  description="The service that invokes the function."
                  errorText={shownErrors.principal}
                >
                  <Autosuggest
                    value={values.principal}
                    options={SERVICE_PRINCIPALS}
                    placeholder="sns.amazonaws.com"
                    enteredTextLabel={(text) => `Use: "${text}"`}
                    ariaLabel="Principal"
                    filteringType="auto"
                    onChange={({ detail }) => setField('principal')(detail.value)}
                  />
                </FormField>
              ) : (
                <FormField
                  label="Principal"
                  description="An AWS account ID, or the ARN of an IAM user or role."
                  errorText={shownErrors.principal}
                >
                  <Input
                    value={values.principal}
                    placeholder="000000000000"
                    ariaLabel="Principal"
                    onChange={({ detail }) => setField('principal')(detail.value)}
                  />
                </FormField>
              )}
              {isService && (
                <SpaceBetween size="l">
                  <FormField
                    label={<OptionalLabel text="Source ARN" />}
                    description="The resource that invokes the function, such as an SNS topic or an EventBridge rule. Without it, any resource of the service can invoke the function."
                    errorText={shownErrors.sourceArn}
                  >
                    <Input
                      value={values.sourceArn}
                      placeholder="arn:aws:sns:us-east-1:000000000000:my-topic"
                      ariaLabel="Source ARN"
                      onChange={({ detail }) => setField('sourceArn')(detail.value)}
                    />
                  </FormField>
                  <FormField
                    label={<OptionalLabel text="Source account" />}
                    description="The ID of the account that owns the source resource."
                    errorText={shownErrors.sourceAccount}
                  >
                    <Input
                      value={values.sourceAccount}
                      ariaLabel="Source account"
                      onChange={({ detail }) => setField('sourceAccount')(detail.value)}
                    />
                  </FormField>
                </SpaceBetween>
              )}
              <FormField label="Action">
                {/* The only action offered, so the select is read-only and ignores changes */}
                <Select
                  selectedOption={ACTION_OPTION}
                  options={[ACTION_OPTION]}
                  ariaLabel="Action"
                  readOnly
                  onChange={() => undefined}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function isConflict(error: ApiError): boolean {
  return error.status === HTTP_CONFLICT;
}

function AddPermissionsForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const qualifier = useQualifierParam();
  const addStatement = useAddPolicyStatement(functionName, qualifier);

  function submit(input: AddPermissionInput, onConflict: () => void): void {
    addStatement.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The statement ${input.statementId} was added to the policy of function ${qualifiedFunctionName(functionName, qualifier)}.`,
        });
        navigate(lambdaPaths.configuration(functionName, 'permissions', qualifier));
      },
      onError: (error) => {
        if (isConflict(error)) onConflict();
        else reportError(error, `Failed to add the statement ${input.statementId}`);
      },
    });
  }

  return (
    <PermissionStatementForm
      functionName={functionName}
      title="Add permissions"
      initialValues={EMPTY_PERMISSION_FORM}
      isEdit={false}
      isSubmitting={addStatement.isPending}
      onSubmit={submit}
    />
  );
}

export function AddPermissionsPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <AddPermissionsForm functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}

function EditPermissionsForm({
  functionDetail,
  statementId,
  policy,
}: {
  functionDetail: FunctionDetail;
  statementId: string;
  policy: FunctionPolicy;
}) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const qualifier = useQualifierParam();
  const {
    state: { statements },
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.policy(functionName, qualifier), policy);
  const replaceStatement = useReplacePolicyStatement(functionName, qualifier);
  const permissionsPath = lambdaPaths.configuration(functionName, 'permissions', qualifier);
  const statement = policy.statements.find((item) => item.sid === statementId);
  const storedStatement = statements.find((item) => item.sid === statementId);
  if (!statement) {
    return (
      <NotFoundState
        title="Statement not found"
        message={`The policy of function ${functionName} has no statement ${statementId}.`}
        backHref={permissionsPath}
        backText="Go to Permissions"
      />
    );
  }
  if (!statement.editable) {
    return (
      <Alert type="info" header="This statement can't be edited here">
        Statement {statementId} has settings that Add permissions cannot set. Delete it and add a
        new one instead. <RouterLink href={permissionsPath}>Go to Permissions</RouterLink>
      </Alert>
    );
  }

  function submit(input: AddPermissionInput): void {
    const fields = {
      principal: input.principal,
      action: input.action,
      sourceArn: input.sourceArn,
      sourceAccount: input.sourceAccount,
    };
    replaceStatement.mutate(
      { statementId, fields: { ...fields, loaded: storedStatement?.editable ?? undefined } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The statement ${statementId} was updated.` });
          navigate(permissionsPath);
        },
        onError: (error) => {
          if (reloadAfter(error)) return;
          reportError(error, `Failed to update the statement ${statementId}`);
        },
      },
    );
  }

  return (
    <PermissionStatementForm
      functionName={functionName}
      title="Edit permissions"
      initialValues={permissionFormValues(statementId, statement.editable)}
      isEdit
      notice={
        hasChanged && (
          <ChangedElsewhereAlert setting={`The statement ${statementId}`}>
            {storedStatement && (
              <>
                It now lets {storedStatement.principal} invoke the function
                {storedStatement.condition && ` on the condition ${storedStatement.condition}`}
                .{' '}
              </>
            )}
            Saving again replaces it with yours.
          </ChangedElsewhereAlert>
        )
      }
      isSubmitting={replaceStatement.isPending}
      onSubmit={submit}
    />
  );
}

export function EditPermissionsPage() {
  const { name: functionName = '', sid: statementId = '' } = useParams();
  const query = useFunction(functionName);
  const policyQuery = useFunctionPolicy(functionName, useQualifierParam());
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => (
        <FormQueryState query={policyQuery} resourceLabel="policy">
          {(policy) => (
            <EditPermissionsForm
              functionDetail={functionDetail}
              statementId={statementId}
              policy={policy}
            />
          )}
        </FormQueryState>
      )}
    </FunctionPageState>
  );
}
