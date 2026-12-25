import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { TAB_PARAM } from '../s3-paths';
import { isSameContent } from '../shared/is-same-content';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { useLoadedValue } from '../shared/use-loaded-value';
import { useBucketLocation } from '../use-bucket-location';
import { directoryBucketPaths } from './directory-buckets-paths';
import {
  useDirectoryLifecycleRules,
  useChangeDirectoryLifecycleRules,
} from './directory-buckets-queries';
import {
  EMPTY_RULE_DRAFT,
  ruleDraftErrors,
  toRule,
  toRuleDraft,
  type DirectoryLifecycleRule,
  type RuleDraft,
} from './lifecycle-rule-form';

interface RuleFormProps {
  bucketName: string;
  rules: DirectoryLifecycleRule[];
  /** The rule as the page was opened with it, or undefined on the create page. */
  editedRule: DirectoryLifecycleRule | undefined;
}

interface RuleLoaderProps extends Omit<RuleFormProps, 'editedRule'> {
  /** Undefined on the create page. */
  ruleId: string | undefined;
}

function RuleForm({ bucketName, rules, editedRule }: RuleFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const changeRules = useChangeDirectoryLifecycleRules(bucketName);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(rules);
  const [draft, setDraft] = useState(() =>
    editedRule ? toRuleDraft(editedRule) : EMPTY_RULE_DRAFT,
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const otherRules = loaded.filter((rule) => rule.id !== editedRule?.id);
  const isDeleted = editedRule !== undefined && otherRules.length === loaded.length;
  const errors = ruleDraftErrors(
    draft,
    otherRules.map((rule) => rule.id),
  );
  const shown = isSubmitted ? errors : {};
  const returnPath = `${directoryBucketPaths.detail(bucketName)}?${TAB_PARAM}=management`;

  function change(update: Partial<RuleDraft>): void {
    setDraft((old) => ({ ...old, ...update }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const rule = toRule(draft);
    if (!hasChanged && isSameContent(rule, editedRule)) {
      navigate(returnPath);
      return;
    }
    changeRules.mutate(
      { rules: [...otherRules, rule], loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: editedRule
              ? `Successfully edited lifecycle rule "${rule.id}"`
              : `Successfully created lifecycle rule "${rule.id}"`,
          });
          navigate(returnPath);
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={isChangedSinceOpened(changeRules.error) ? undefined : changeRules.error?.message}
        actions={
          <FormActions
            submitLabel={editedRule ? 'Save changes' : 'Create rule'}
            isSubmitting={changeRules.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Lifecycle rule configuration</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Lifecycle rule name"
                constraintText="Up to 255 characters"
                errorText={shown.id}
              >
                <Input value={draft.id} onChange={({ detail }) => change({ id: detail.value })} />
              </FormField>
              <FormField label="Choose a rule scope">
                <RadioGroup
                  value={draft.isFiltered ? 'filtered' : 'all'}
                  onChange={({ detail }) => change({ isFiltered: detail.value === 'filtered' })}
                  items={[
                    {
                      value: 'filtered',
                      label: 'Limit the scope of this rule using one or more filters',
                    },
                    { value: 'all', label: 'Apply to all objects in the bucket' },
                  ]}
                />
              </FormField>
              {draft.isFiltered && (
                <SpaceBetween size="l">
                  <FormField
                    label="Prefix"
                    description="Add filter to limit the scope of this rule to a single prefix."
                    errorText={shown.prefix}
                  >
                    <Input
                      value={draft.prefix}
                      placeholder="logs/"
                      onChange={({ detail }) => change({ prefix: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Object size"
                    description="Limit the scope of this rule to objects of a size in bytes."
                  >
                    <SpaceBetween size="xs">
                      <Checkbox
                        checked={draft.hasMinimumSize}
                        onChange={({ detail }) => change({ hasMinimumSize: detail.checked })}
                      >
                        Specify minimum object size
                      </Checkbox>
                      {draft.hasMinimumSize && (
                        <FormField label="Minimum object size" errorText={shown.minimumSize}>
                          <Input
                            type="number"
                            value={draft.minimumSize}
                            onChange={({ detail }) => change({ minimumSize: detail.value })}
                          />
                        </FormField>
                      )}
                      <Checkbox
                        checked={draft.hasMaximumSize}
                        onChange={({ detail }) => change({ hasMaximumSize: detail.checked })}
                      >
                        Specify maximum object size
                      </Checkbox>
                      {draft.hasMaximumSize && (
                        <FormField label="Maximum object size" errorText={shown.maximumSize}>
                          <Input
                            type="number"
                            value={draft.maximumSize}
                            onChange={({ detail }) => change({ maximumSize: detail.value })}
                          />
                        </FormField>
                      )}
                    </SpaceBetween>
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Directory buckets support expiring objects and deleting incomplete multipart uploads."
              >
                Lifecycle rule actions
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField errorText={shown.actions}>
                <SpaceBetween size="xs">
                  <Checkbox
                    checked={draft.expiresObjects}
                    onChange={({ detail }) => change({ expiresObjects: detail.checked })}
                  >
                    Expire current versions of objects
                  </Checkbox>
                  <Checkbox
                    checked={draft.abortsUploads}
                    onChange={({ detail }) => change({ abortsUploads: detail.checked })}
                  >
                    Delete incomplete multipart uploads
                  </Checkbox>
                </SpaceBetween>
              </FormField>
              {draft.expiresObjects && (
                <FormField label="Days after object creation" errorText={shown.expirationDays}>
                  <Input
                    type="number"
                    value={draft.expirationDays}
                    onChange={({ detail }) => change({ expirationDays: detail.value })}
                  />
                </FormField>
              )}
              {draft.abortsUploads && (
                <FormField
                  label="Number of days"
                  description="Days after a multipart upload started."
                  errorText={shown.abortDays}
                >
                  <Input
                    type="number"
                    value={draft.abortDays}
                    onChange={({ detail }) => change({ abortDays: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          {hasChanged && <ChangedSettingAlert setting="The lifecycle rule" isDeleted={isDeleted} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Finds the rule once, so a rule that is deleted meanwhile doesn't close the form. */
function RuleLoader({ ruleId, rules, ...rest }: RuleLoaderProps) {
  const [editedRule] = useState(() => rules.find((rule) => rule.id === ruleId));
  if (ruleId && !editedRule) {
    return <Alert type="error">The lifecycle rule &quot;{ruleId}&quot; does not exist.</Alert>;
  }
  return <RuleForm {...rest} rules={rules} editedRule={editedRule} />;
}

export function LifecycleRulePage() {
  const { bucketName } = useBucketLocation();
  const { rule: ruleId } = useParams();
  const query = useDirectoryLifecycleRules(bucketName);

  return (
    <ContentLayout
      header={
        <Header variant="h1">{ruleId ? 'Edit lifecycle rule' : 'Create lifecycle rule'}</Header>
      }
    >
      <ResourceFormGuard
        resourceType="bucket"
        resourceName={bucketName}
        query={query}
        listPath={directoryBucketPaths.list}
        listText="View all directory buckets"
      >
        {(rules) => <RuleLoader bucketName={bucketName} rules={rules} ruleId={ruleId} />}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
