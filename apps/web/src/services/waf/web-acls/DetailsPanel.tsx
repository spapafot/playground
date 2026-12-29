import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormActions } from '../../../components/FormActions';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { FieldGroup } from '../components/FieldGroup';
import { TextListEditor } from '../components/TextListEditor';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { ACTION_LABELS, type ActionDraft, type ActionErrors } from '../rules/action-draft';
import { CustomActionFields } from '../rules/CustomActionFields';
import { wafApi } from '../waf-api';
import { SCOPE_LABELS } from '../waf-labels';
import { useProtectedResources, useWafSave, wafKeys } from '../waf-queries';
import type { ResponseBody, SettingsEdit, WafKey, WebAclDetail } from '../waf-types';
import { CapacityBar } from './CapacityBar';
import { DeleteWebAclDialog } from './DeleteWebAclDialog';
import { downloadWebAcl } from './HomePanel';
import {
  describeSettings,
  findSettingsErrors,
  hasSettingsErrors,
  type SettingsDraft,
  type SettingsErrors,
  toSettingsDraft,
  toSettingsEdit,
} from './settings-draft';
import { WebAclState } from './WebAclState';

interface DescriptionProps {
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

/** The text with a pencil, and the field once the pencil was used. */
function Description({ value, error, onChange }: DescriptionProps) {
  const [isEditing, setIsEditing] = useState(false);
  if (!isEditing) {
    return (
      <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
        <span>{value || EMPTY_VALUE}</span>
        <Button
          variant="inline-icon"
          iconName="edit"
          ariaLabel="Edit description"
          formAction="none"
          onClick={() => setIsEditing(true)}
        />
      </SpaceBetween>
    );
  }
  return (
    <FormField constraintText="The description can have up to 256 characters." errorText={error}>
      <Textarea
        value={value}
        rows={2}
        autoFocus
        ariaLabel="Description"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface DetailsContainerProps {
  webAcl: WebAclDetail;
  description: DescriptionProps;
}

function DetailsContainer({ webAcl, description }: DetailsContainerProps) {
  return (
    <Container header={<Header variant="h2">Protection pack (web ACL) details</Header>}>
      <SpaceBetween size="m">
        <KeyValuePairs
          items={[
            { label: 'Description', value: <Description {...description} /> },
            {
              label: 'Protection pack (web ACL) ID',
              value: <CopyableValue label="ID" value={webAcl.id} />,
            },
            { label: 'ARN', value: <CopyableValue label="ARN" value={webAcl.arn} /> },
            { label: 'Scope', value: SCOPE_LABELS[webAcl.scope] },
            {
              label: 'Capacity',
              value: (
                <>
                  <Box color="text-body-secondary" fontSize="body-s">
                    The WCUs used by the protection pack (web ACL) will be less than or equal to the
                    sum of the capacities for all of the rules in the protection pack (web ACL). The
                    total WCUs for a protection pack (web ACL) can&apos;t exceed 5000.
                  </Box>
                  <CapacityBar capacity={webAcl.document.Capacity ?? 0} />
                </>
              ),
            },
          ]}
        />
        <Button formAction="none" onClick={() => downloadWebAcl(webAcl)}>
          Download protection pack (web ACL) as JSON
        </Button>
      </SpaceBetween>
    </Container>
  );
}

interface DefaultActionFieldProps {
  draft: ActionDraft;
  errors: ActionErrors | undefined;
  responseBodies: Readonly<Record<string, ResponseBody>>;
  onChange: (draft: ActionDraft) => void;
}

function DefaultActionField({ draft, errors, responseBodies, onChange }: DefaultActionFieldProps) {
  const [isConfiguring, setIsConfiguring] = useState(false);
  const isBlock = draft.type === 'Block';
  const handling = isBlock ? 'response' : 'request handling';
  return (
    <FieldGroup
      label="Default action"
      description="Configure the default action for requests which do not match any rules."
    >
      <SpaceBetween size="s">
        <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
          <Badge color={isBlock ? 'severity-critical' : 'green'}>{ACTION_LABELS[draft.type]}</Badge>
          <Badge>{draft.isCustomized ? `Custom ${handling}` : `Default ${handling}`}</Badge>
          <Button
            variant="inline-link"
            iconName="edit"
            formAction="none"
            ariaExpanded={isConfiguring}
            onClick={() => setIsConfiguring(!isConfiguring)}
          >
            Configure
          </Button>
        </SpaceBetween>
        {isConfiguring && (
          <SpaceBetween size="m">
            <SegmentedControl
              label="Default action"
              selectedId={draft.type}
              options={[
                { id: 'Allow', text: 'Allow' },
                { id: 'Block', text: 'Block' },
              ]}
              // An own response makes no sense for the other action, and headers neither
              onChange={({ detail }) =>
                onChange({
                  ...draft,
                  type: detail.selectedId === 'Block' ? 'Block' : 'Allow',
                  isCustomized: false,
                })
              }
            />
            <CustomActionFields
              draft={draft}
              errors={errors}
              responseBodies={responseBodies}
              onChange={onChange}
            />
          </SpaceBetween>
        )}
      </SpaceBetween>
    </FieldGroup>
  );
}

interface BehaviorContainerProps {
  draft: SettingsDraft;
  errors: SettingsErrors;
  responseBodies: Readonly<Record<string, ResponseBody>>;
  onChange: (changes: Partial<SettingsDraft>) => void;
}

function BehaviorContainer({ draft, errors, responseBodies, onChange }: BehaviorContainerProps) {
  return (
    <Container header={<Header variant="h2">Protection pack (web ACL) behavior</Header>}>
      <SpaceBetween size="l">
        <DefaultActionField
          draft={draft.defaultAction}
          errors={errors.defaultAction}
          responseBodies={responseBodies}
          onChange={(defaultAction) => onChange({ defaultAction })}
        />
        <FieldGroup
          label="Default immunity time"
          isOptional
          description="Specify how long CAPTCHA and Challenge tokens can be used after they are created. These values apply for rules which do not have their own settings."
        >
          <ColumnLayout columns={2}>
            <FormField
              label="CAPTCHA"
              constraintText="Enter a whole number from 60 to 259,200 seconds."
              errorText={errors.captchaImmunityTime}
            >
              <Input
                type="number"
                value={draft.captchaImmunityTime}
                onChange={({ detail }) => onChange({ captchaImmunityTime: detail.value })}
              />
            </FormField>
            <FormField
              label="Challenge"
              constraintText="Enter a whole number from 300 to 259,200 seconds."
              errorText={errors.challengeImmunityTime}
            >
              <Input
                type="number"
                value={draft.challengeImmunityTime}
                onChange={({ detail }) => onChange({ challengeImmunityTime: detail.value })}
              />
            </FormField>
          </ColumnLayout>
        </FieldGroup>
        <FieldGroup
          label="Token domains"
          isOptional
          description="Enable the use of tokens across multiple protected applications by entering the application domains here. Tokens are used by the Challenge and CAPTCHA rule actions, the application integration SDKs, and the ATP and Bot Control managed rule groups."
        >
          <TextListEditor
            values={draft.tokenDomains}
            itemLabel="Token domain"
            emptyText="No token domains"
            addLabel="Add token domain"
            addVariant="inline-link"
            placeholder="example.com"
            errors={errors.tokenDomains}
            onChange={(tokenDomains) => onChange({ tokenDomains })}
          />
        </FieldGroup>
      </SpaceBetween>
    </Container>
  );
}

function DetailsForm({ openedWith }: { openedWith: WebAclDetail }) {
  const { notify } = useNotifications();
  const { open } = usePanelNavigation();
  const save = useWafSave((edit: SettingsEdit) => wafApi.changeWebAclSettings(openedWith, edit));
  const form = useEditForm(wafKeys.detail('web-acls', openedWith), openedWith, toSettingsDraft, {
    describe: describeSettings,
  });
  const { state: webAcl, opened, values, change, continueAfterSave, reloadAfter } = form;
  const [showErrors, setShowErrors] = useState(false);
  const isChanged = !isSameValue(opened, values);
  useUnsavedInput(isChanged);
  // A stored value that the user left alone is not checked
  const errors: SettingsErrors = errorsOfChanges(findSettingsErrors(values), values, opened);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasSettingsErrors(errors)) return;
    save.mutate(toSettingsEdit(webAcl, opened, values), {
      onSuccess: () => {
        setShowErrors(false);
        continueAfterSave(values);
        notify({ type: 'success', content: `The details of ${webAcl.name} were saved.` });
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <form onSubmit={submit}>
      <PanelBody
        error={saveFailure(save.error, 'Failed to save the details')}
        footer={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!isChanged}
            onCancel={() => open()}
          />
        }
      >
        <DetailsContainer
          webAcl={webAcl}
          description={{
            value: values.description,
            error: showErrors ? errors.description : undefined,
            onChange: (description) => change({ description }),
          }}
        />
        <BehaviorContainer
          draft={values}
          errors={showErrors ? errors : {}}
          responseBodies={webAcl.document.CustomResponseBodies ?? {}}
          onChange={change}
        />
        <TagsTable tags={webAcl.tags} filteringPlaceholder="Find tags" />
        {form.hasChanged && <ChangedFieldsAlert setting="The details" replaced={form.replaced} />}
      </PanelBody>
    </form>
  );
}

function DeleteButton({ webAclKey }: { webAclKey: WafKey }) {
  const { finishAndClose } = usePanelNavigation();
  const { data: resources } = useProtectedResources(webAclKey);
  const [isDeleting, setIsDeleting] = useState(false);
  const isProtecting = resources !== undefined && resources.length > 0;
  return (
    <>
      <Button
        disabled={isProtecting}
        disabledReason="Disassociate the resources first, under Manage resources."
        onClick={() => setIsDeleting(true)}
      >
        Delete
      </Button>
      {isDeleting && (
        <DeleteWebAclDialog
          webAcl={webAclKey}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={finishAndClose}
        />
      )}
    </>
  );
}

export function DetailsPanel({ webAclKey }: { webAclKey: WafKey }) {
  return (
    <SpaceBetween size="s">
      <DeleteButton webAclKey={webAclKey} />
      <PanelBody back={{ text: webAclKey.name }}>
        <WebAclState webAclKey={webAclKey} needsFreshState>
          {(webAcl) => <DetailsForm openedWith={webAcl} />}
        </WebAclState>
      </PanelBody>
    </SpaceBetween>
  );
}
