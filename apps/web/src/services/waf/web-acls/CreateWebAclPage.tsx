import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useFormFlash } from '../../../shell/use-form-flash';
import { ProtectedAlreadyAlert } from '../resources/ProtectedAlreadyAlert';
import { ResourceChoiceTable } from '../resources/ResourceChoiceTable';
import { ResourcePickerDialog } from '../resources/ResourcePickerDialog';
import { hasActionErrors } from '../rules/action-draft';
import { CustomActionFields } from '../rules/CustomActionFields';
import { ManagedGroupsTable } from '../rules/ManagedGroupsTable';
import { wafApi } from '../waf-api';
import { ADD_RESOURCES_LABELS, MAX_CAPACITY, SCOPE_LABELS, TYPES_OF_SCOPE } from '../waf-labels';
import { wafPaths } from '../waf-paths';
import { useResourceCandidates, useWafSave, wafKeys } from '../waf-queries';
import type { ResourceCandidate, Scope } from '../waf-types';
import {
  type CreateDraft,
  type CreateErrors,
  EMPTY_CREATE_DRAFT,
  findCreateErrors,
  hasCreateErrors,
  toCreateInput,
} from './create-draft';

const RESOURCES_TITLE = 'Select resources to protect';

interface SectionProps {
  draft: CreateDraft;
  change: (changes: Partial<CreateDraft>) => void;
}

function ResourcesSection({ draft, change }: SectionProps) {
  const [selected, setSelected] = useState<ResourceCandidate[]>([]);
  const [pickerScope, setPickerScope] = useState<Scope | null>(null);
  const { scope, resources } = draft;
  const hasResources = resources.length > 0;

  // The other scope can have other managed groups
  function changeScope(newScope: Scope): void {
    if (newScope !== scope) change({ scope: newScope, managedGroups: [] });
  }

  function addResources(addedScope: Scope, added: ResourceCandidate[]): void {
    changeScope(addedScope);
    change({ resources: [...resources, ...added] });
    setPickerScope(null);
  }

  function removeSelected(): void {
    const removedArns = selected.map(({ arn }) => arn);
    change({ resources: resources.filter(({ arn }) => !removedArns.includes(arn)) });
    setSelected([]);
  }

  return (
    <SpaceBetween size="l">
      <ResourceChoiceTable
        title={RESOURCES_TITLE}
        info={<InfoLink topic={RESOURCES_TITLE} />}
        variant="container"
        items={resources}
        selected={selected}
        onSelect={setSelected}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={selected.length === 0} formAction="none" onClick={removeSelected}>
              Remove
            </Button>
            <ButtonDropdown
              items={[
                {
                  text: 'Regional',
                  items: [
                    {
                      id: 'REGIONAL',
                      text: ADD_RESOURCES_LABELS.REGIONAL,
                      disabled: hasResources && scope !== 'REGIONAL',
                    },
                  ],
                },
                {
                  text: 'Global',
                  items: [
                    {
                      id: 'CLOUDFRONT',
                      text: ADD_RESOURCES_LABELS.CLOUDFRONT,
                      disabled: hasResources && scope !== 'CLOUDFRONT',
                    },
                  ],
                },
              ]}
              onItemClick={({ detail }) =>
                setPickerScope(detail.id === 'CLOUDFRONT' ? 'CLOUDFRONT' : 'REGIONAL')
              }
            >
              Add resources
            </ButtonDropdown>
          </SpaceBetween>
        }
        empty={
          <EmptyState
            title="No resources to display"
            description="You can add regional or global resources, or skip this step to continue."
          />
        }
      />
      <Container>
        <FormField
          label="Scope"
          description="Where the resources are. It cannot be changed later."
          constraintText={hasResources ? 'The resources above decide the scope.' : undefined}
        >
          <RadioGroup
            value={scope}
            items={[
              {
                value: 'REGIONAL',
                label: SCOPE_LABELS.REGIONAL,
                description: TYPES_OF_SCOPE.REGIONAL,
                disabled: hasResources,
              },
              {
                value: 'CLOUDFRONT',
                label: SCOPE_LABELS.CLOUDFRONT,
                description: TYPES_OF_SCOPE.CLOUDFRONT,
                disabled: hasResources,
              },
            ]}
            onChange={({ detail }) =>
              changeScope(detail.value === 'CLOUDFRONT' ? 'CLOUDFRONT' : 'REGIONAL')
            }
          />
        </FormField>
      </Container>
      {pickerScope && (
        <ResourcePickerDialog
          scope={pickerScope}
          excludedArns={resources.map(({ arn }) => arn)}
          onAdd={(added) => addResources(pickerScope, added)}
          onDismiss={() => setPickerScope(null)}
        />
      )}
    </SpaceBetween>
  );
}

function ProtectionsSection({ draft, change }: SectionProps) {
  const capacity = draft.managedGroups.reduce((sum, group) => sum + group.capacity, 0);
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Choose initial protections"
      headerInfo={<InfoLink topic="Choose initial protections" />}
      headerDescription="Start with rule groups that AWS manages, or choose none and add rules later. You should validate the rule configurations that are best for you."
    >
      <SpaceBetween size="s">
        <Box color={capacity > MAX_CAPACITY ? 'text-status-error' : 'text-body-secondary'}>
          {`${draft.managedGroups.length} selected, capacity ${capacity} / ${MAX_CAPACITY}`}
        </Box>
        <ManagedGroupsTable
          scope={draft.scope}
          selected={draft.managedGroups}
          onSelect={(managedGroups) => change({ managedGroups })}
        />
      </SpaceBetween>
    </ExpandableSection>
  );
}

interface FieldsSectionProps extends SectionProps {
  /** Undefined until the first try to create it. */
  errors: CreateErrors | undefined;
}

function NameSection({ draft, change, errors }: FieldsSectionProps) {
  return (
    <ExpandableSection variant="container" defaultExpanded headerText="Name and describe">
      <SpaceBetween size="l">
        <FormField
          label="Name"
          description="Used to identify this app protection and its CloudWatch metrics"
          constraintText="Name cannot be changed later. Valid characters are letters, numbers, and hyphens (-)."
          errorText={errors?.name}
        >
          <Input
            value={draft.name}
            placeholder="Enter a name for your protection pack (web ACL)"
            ariaRequired
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText="The description can have up to 256 characters."
          errorText={errors?.description}
        >
          <Textarea
            value={draft.description}
            placeholder="Enter a description to help identify this protection pack (web ACL) later"
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </ExpandableSection>
  );
}

function CustomizeSection({ draft, change, errors }: FieldsSectionProps) {
  const { defaultAction, cloudWatchMetrics, sampledRequests } = draft;
  const hasErrors =
    errors !== undefined &&
    (errors.metricName !== undefined || hasActionErrors(errors.defaultAction));
  return (
    <ErrorOpenedSection
      variant="container"
      hasErrors={hasErrors}
      headerText={
        <>
          Customize protection pack (web ACL) - <i>optional</i>
        </>
      }
      headerInfo={<InfoLink topic="Customize protection pack (web ACL)" />}
    >
      <SpaceBetween size="l">
        <FormField
          label="Default action"
          description="Configure the default action for requests which do not match any rules."
        >
          <RadioGroup
            value={defaultAction.type}
            items={[
              { value: 'Allow', label: 'Allow' },
              { value: 'Block', label: 'Block' },
            ]}
            onChange={({ detail }) =>
              change({
                defaultAction: {
                  ...defaultAction,
                  type: detail.value === 'Block' ? 'Block' : 'Allow',
                  isCustomized: false,
                },
              })
            }
          />
        </FormField>
        <CustomActionFields
          draft={defaultAction}
          errors={errors?.defaultAction}
          responseBodies={{}}
          onChange={(action) => change({ defaultAction: action })}
        />
        <Checkbox
          checked={cloudWatchMetrics}
          description="Send counts of the requests to CloudWatch. The dashboard shows them."
          onChange={({ detail }) => change({ cloudWatchMetrics: detail.checked })}
        >
          CloudWatch metrics
        </Checkbox>
        <FormField label="CloudWatch metric name" errorText={errors?.metricName}>
          <Input
            value={draft.metricName ?? draft.name}
            onChange={({ detail }) => change({ metricName: detail.value })}
          />
        </FormField>
        <Checkbox
          checked={sampledRequests}
          description="Keep samples of the requests that did not match any rule."
          onChange={({ detail }) => change({ sampledRequests: detail.checked })}
        >
          Sampled requests
        </Checkbox>
      </SpaceBetween>
    </ErrorOpenedSection>
  );
}

export function CreateWebAclPage() {
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash('create-web-acl');
  const creation = useWafSave(wafApi.createWebAcl);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(EMPTY_CREATE_DRAFT);
  // Keeps the list in use, so that it is read again after a refusal
  useResourceCandidates(draft.scope, draft.resources.length > 0);
  const [showErrors, setShowErrors] = useState(false);
  const errors = findCreateErrors(draft);
  const shownErrors = showErrors ? errors : undefined;
  const change = (changes: Partial<CreateDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  /**
   * A create is refused when a resource has another web ACL than it had when the user chose it.
   * Only then the page takes over the new one, and says that the next try replaces it.
   */
  function takeOverWebAcls(): void {
    setDraft((current) => {
      const candidates =
        queryClient.getQueryData<ResourceCandidate[]>(wafKeys.candidates(current.scope)) ?? [];
      const resources = current.resources.map(
        (chosen) => candidates.find(({ arn }) => arn === chosen.arn) ?? chosen,
      );
      return { ...current, resources };
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasCreateErrors(errors)) return;
    creation.mutate(toCreateInput(draft), {
      onSuccess: (webAcl) => {
        reportSuccess(`Protection pack (web ACL) ${webAcl.name} was created.`);
        navigate(wafPaths.webAcl(webAcl));
      },
      onError: (error) => {
        reportFailure(error, 'Failed to create protection pack (web ACL)');
        if (isChangedSinceOpened(error)) takeOverWebAcls();
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create protection pack (web ACL)</Header>}
        actions={
          <FormActions
            submitLabel="Create protection pack (web ACL)"
            isSubmitting={creation.isPending}
            onCancel={() => navigate(wafPaths.webAcls)}
          />
        }
      >
        <SpaceBetween size="l">
          <ResourcesSection draft={draft} change={change} />
          <ProtectionsSection draft={draft} change={change} />
          <NameSection draft={draft} change={change} errors={shownErrors} />
          <CustomizeSection draft={draft} change={change} errors={shownErrors} />
          <ProtectedAlreadyAlert resources={draft.resources} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
