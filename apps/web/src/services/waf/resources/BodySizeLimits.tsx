import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import List from '@cloudscape-design/components/list';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import { wafApi } from '../waf-api';
import { RESOURCE_TYPE_LABELS } from '../waf-labels';
import { useWafSave, wafKeys } from '../waf-queries';
import type { ProtectableType, ProtectedResource, SettingsEdit, WebAclDetail } from '../waf-types';
import { limitLabel, limitOf, limitOptions, listTypeLimits, toLimitEdit } from './body-size-limits';

interface BodySizeLimitDialogProps {
  type: ProtectableType;
  webAcl: WebAclDetail;
  onDismiss: () => void;
}

function BodySizeLimitDialog({ type, webAcl, onDismiss }: BodySizeLimitDialogProps) {
  const { notify } = useNotifications();
  const { state, hasChanged, reloadAfter } = useLoadedState(
    wafKeys.detail('web-acls', webAcl),
    webAcl,
  );
  const save = useWafSave((edit: SettingsEdit) => wafApi.changeWebAclSettings(webAcl, edit));
  const loaded = limitOf(state.document, type);
  const [chosen, setChosen] = useState<string>(limitOf(webAcl.document, type) ?? '');
  const label = RESOURCE_TYPE_LABELS[type];

  function submit(): void {
    save.mutate(toLimitEdit(type, chosen, loaded), {
      onSuccess: () => {
        notify({ type: 'success', content: `The body size limit for ${label} was saved.` });
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <FormModal
      header="Edit body size limit"
      saveLabel="Save"
      saving={save.isPending}
      error={saveFailure(save.error, 'Failed to save the body size limit')}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <ValueSelect
          label={label}
          description="AWS WAF inspects a request body up to this size. AWS charges extra above 16 KB."
          value={chosen}
          options={limitOptions(type)}
          onChange={setChosen}
        />
        {hasChanged && (
          <ChangedElsewhereAlert setting="The body size limit">
            {`Saving again replaces the one that is stored now: ${limitLabel({ type, limit: loaded })}.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

interface BodySizeLimitsProps {
  webAcl: WebAclDetail;
  resources: readonly ProtectedResource[];
}

/** How much of a request body WAF inspects, by the type of the resource. */
export function BodySizeLimits({ webAcl, resources }: BodySizeLimitsProps) {
  const [editedType, setEditedType] = useState<ProtectableType | null>(null);
  const limits = listTypeLimits(webAcl.document, resources);
  if (limits.length === 0) return null;
  return (
    <SpaceBetween size="m">
      <Header
        variant="h2"
        description="The body inspection size limit is the maximum request body size that AWS WAF can inspect. Settings over 16 KB incur additional costs on AWS."
      >
        Web request body inspection
      </Header>
      <FieldGroup
        label="Body size limit"
        description="The default is 8 KB for Application Load Balancer and 16 KB for other resources."
      >
        <List
          ariaLabel="Body size limits"
          items={limits}
          renderItem={(limit) => ({
            id: limit.type,
            content: RESOURCE_TYPE_LABELS[limit.type],
            actions: (
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <Box>{limitLabel(limit)}</Box>
                <Button
                  variant="inline-icon"
                  iconName="edit"
                  ariaLabel={`Edit body size limit for ${RESOURCE_TYPE_LABELS[limit.type]}`}
                  onClick={() => setEditedType(limit.type)}
                />
              </SpaceBetween>
            ),
          })}
        />
      </FieldGroup>
      {editedType && (
        <BodySizeLimitDialog
          type={editedType}
          webAcl={webAcl}
          onDismiss={() => setEditedType(null)}
        />
      )}
    </SpaceBetween>
  );
}
