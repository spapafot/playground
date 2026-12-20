import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { iamPaths } from '../iam-paths';
import type { ArchiveRule, CriterionOperator } from './access-analyzer-api';
import { CRITERION_OPERATOR_OPTIONS, CRITERION_PROPERTY_OPTIONS } from './access-analyzer-format';
import {
  useArchiveRule,
  useCreateArchiveRule,
  useUpdateArchiveRule,
} from './access-analyzer-queries';
import {
  type CriterionDraft,
  EMPTY_CRITERION,
  toCriteria,
  toDrafts,
  validateAccessAnalyzerName,
  validateCriteria,
} from './archive-rule-model';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const MAX_CRITERIA = 20;

interface ArchiveRuleFormProps {
  analyzerName: string;
  /** The rule being edited; a new rule when absent. */
  rule?: ArchiveRule;
}

function ArchiveRuleForm({ analyzerName, rule }: ArchiveRuleFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const creation = useCreateArchiveRule(analyzerName);
  const update = useUpdateArchiveRule(analyzerName, rule?.ruleName ?? '');
  const isEdit = rule !== undefined;
  const [ruleName, setRuleName] = useState('');
  const [drafts, setDrafts] = useState<CriterionDraft[]>(
    rule ? toDrafts(rule.criteria) : [EMPTY_CRITERION],
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [nameApiError, setNameApiError] = useState<string | null>(null);
  const [criteriaApiError, setCriteriaApiError] = useState<string | null>(null);
  const [archivingAction, setArchivingAction] = useState<boolean | null>(null);
  const nameError =
    hasSubmitted && !isEdit ? validateAccessAnalyzerName(ruleName, 'rule name') : null;
  const criteriaErrors = hasSubmitted ? validateCriteria(drafts) : {};
  const backPath = iamPaths.analyzer(analyzerName);
  const isSaving = creation.isPending || update.isPending;

  function changeDraft(index: number, change: Partial<CriterionDraft>): void {
    setDrafts((current) =>
      current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...change } : draft)),
    );
    setCriteriaApiError(null);
  }

  function onFailed(error: ApiError): void {
    if (!isEdit && error.status === HTTP_CONFLICT) {
      setNameApiError(error.message);
      return;
    }
    if (error.status === HTTP_BAD_REQUEST) {
      setCriteriaApiError(error.message);
      return;
    }
    reportError(error, `Failed to ${isEdit ? 'save' : 'create'} the archive rule`);
  }

  function onSaved(name: string, archiveActiveFindings: boolean): void {
    const archived = archiveActiveFindings ? ' Active findings that match it are archived.' : '';
    notify({
      type: 'success',
      content: `Archive rule ${name} ${isEdit ? 'saved' : 'created'}.${archived}`,
    });
    navigate(iamPaths.analyzer(analyzerName, 'archive-rules'));
  }

  function save(archiveActiveFindings: boolean): void {
    setHasSubmitted(true);
    const hasNameError = !isEdit && validateAccessAnalyzerName(ruleName, 'rule name') !== null;
    if (hasNameError || Object.keys(validateCriteria(drafts)).length > 0) return;
    setArchivingAction(archiveActiveFindings);
    const input = { criteria: toCriteria(drafts), archiveActiveFindings };
    if (rule) {
      update.mutate(input, {
        onSuccess: () => onSaved(rule.ruleName, archiveActiveFindings),
        onError: onFailed,
      });
      return;
    }
    creation.mutate(
      { ruleName, ...input },
      { onSuccess: () => onSaved(ruleName, archiveActiveFindings), onError: onFailed },
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    save(true);
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="An archive rule archives the findings that match all of its criteria."
          >
            {isEdit ? `Edit archive rule ${rule.ruleName}` : 'Create archive rule'}
          </Header>
        }
        errorText={criteriaApiError}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={() => navigate(backPath)}>
              Cancel
            </Button>
            <Button
              formAction="none"
              loading={isSaving && archivingAction === false}
              disabled={isSaving}
              onClick={() => save(false)}
            >
              {isEdit ? 'Save rule' : 'Create rule'}
            </Button>
            <Button
              variant="primary"
              loading={isSaving && archivingAction === true}
              disabled={isSaving}
            >
              {isEdit ? 'Save and archive active findings' : 'Create and archive active findings'}
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          {!isEdit && (
            <Container header={<Header variant="h2">Rule details</Header>}>
              <FormField
                label="Rule name"
                constraintText="Start with a letter. Use letters, numbers, periods, hyphens and underscores, up to 255 characters."
                errorText={nameApiError ?? nameError}
              >
                <Input
                  value={ruleName}
                  onChange={({ detail }) => {
                    setRuleName(detail.value);
                    setNameApiError(null);
                  }}
                />
              </FormField>
            </Container>
          )}
          <Container
            header={
              <Header
                variant="h2"
                description="Separate several values with commas: a finding matches when it has any of them. For Public access and exists, enter true or false."
              >
                Criteria
              </Header>
            }
          >
            <AttributeEditor
              items={drafts}
              onAddButtonClick={() => setDrafts((current) => [...current, EMPTY_CRITERION])}
              onRemoveButtonClick={({ detail }) =>
                setDrafts((current) =>
                  current.filter((_draft, index) => index !== detail.itemIndex),
                )
              }
              addButtonText="Add criterion"
              removeButtonText="Remove"
              isItemRemovable={() => drafts.length > 1}
              additionalInfo={`You can add up to ${MAX_CRITERIA - drafts.length} more criteria.`}
              disableAddButton={drafts.length >= MAX_CRITERIA}
              empty={<Box>No criteria.</Box>}
              definition={[
                {
                  label: 'Property',
                  errorText: (_draft, index) => criteriaErrors[index]?.key,
                  control: (draft, index) => (
                    <Select
                      ariaLabel={`Property ${index + 1}`}
                      placeholder="Choose a property"
                      selectedOption={
                        CRITERION_PROPERTY_OPTIONS.find((option) => option.value === draft.key) ??
                        null
                      }
                      options={CRITERION_PROPERTY_OPTIONS}
                      onChange={({ detail }) =>
                        changeDraft(index, { key: detail.selectedOption.value ?? '' })
                      }
                    />
                  ),
                },
                {
                  label: 'Operator',
                  control: (draft, index) => (
                    <Select
                      ariaLabel={`Operator ${index + 1}`}
                      selectedOption={
                        CRITERION_OPERATOR_OPTIONS.find(
                          (option) => option.value === draft.operator,
                        ) ?? null
                      }
                      options={CRITERION_OPERATOR_OPTIONS}
                      onChange={({ detail }) =>
                        changeDraft(index, {
                          operator: (detail.selectedOption.value ?? 'eq') as CriterionOperator,
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Value',
                  errorText: (_draft, index) => criteriaErrors[index]?.values,
                  control: (draft, index) => (
                    <Input
                      ariaLabel={`Value ${index + 1}`}
                      value={draft.values}
                      onChange={({ detail }) => changeDraft(index, { values: detail.value })}
                    />
                  ),
                },
              ]}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Create archive rule. Built without a capture. */
export function CreateArchiveRulePage() {
  const { name = '' } = useParams();
  return <ArchiveRuleForm analyzerName={name} />;
}

/** Edit archive rule. Built without a capture. */
export function EditArchiveRulePage() {
  const { name = '', rule: ruleName = '' } = useParams();
  const { data: rule, error, isPending, refetch } = useArchiveRule(name, ruleName);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Archive rule not found"
        message={`The archive rule ${ruleName} does not exist in analyzer ${name}.`}
        backHref={iamPaths.analyzer(name, 'archive-rules')}
        backText="Go to the analyzer"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="archive rule"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading archive rule" />;
  return <ArchiveRuleForm key={rule.ruleName} analyzerName={name} rule={rule} />;
}
