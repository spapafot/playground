import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ZoneNotFound } from '../components/ZoneNotFound';
import { route53Paths } from '../route53-paths';
import {
  type EditableZone,
  route53Keys,
  useEditableZone,
  useUpdateHostedZone,
} from '../route53-queries';
import {
  type NewZoneErrors,
  reapplyZoneSettings,
  toSettings,
  toSettingsValues,
  validateSettings,
} from './hosted-zone-form';
import { VpcsContainer } from './VpcsContainer';
import { DescriptionField, PublicDnsFallbackField, ZoneTagsContainer } from './ZoneFields';

function EditHostedZoneForm({ zoneId, openedWith }: { zoneId: string; openedWith: EditableZone }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateZone = useUpdateHostedZone(zoneId);
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    route53Keys.editableZone(zoneId),
    openedWith,
    toSettingsValues,
    {
      reapply: reapplyZoneSettings,
      describe: ({ description }) => ({ Description: description }),
    },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const failure = saveFailure(updateZone.error, 'Failed to update hosted zone');
  const { zone, tags } = state;
  const { isPrivate } = zone;
  const currentErrors = validateSettings({ ...values, isPrivate });
  const errors: NewZoneErrors = hasSubmitted ? currentErrors : {};
  const zonePath = route53Paths.hostedZone(zoneId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(currentErrors).length > 0) return;
    const [settings, loaded] = [toSettings(values, isPrivate), toSettings(opened, isPrivate)];
    if (isSameValue(settings, loaded)) {
      navigate(zonePath);
      return;
    }
    updateZone.mutate(
      { settings, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Hosted zone ${zone.name} was updated.` });
          navigate(zonePath);
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Edit hosted zone" />}>
          Edit {zone.name}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel="Save changes"
              isSubmitting={updateZone.isPending}
              onCancel={() => navigate(zonePath)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container
              header={
                <Header
                  variant="h2"
                  description="A hosted zone is a container that holds information about how you want to route traffic for a domain, such as example.com, and its subdomains."
                >
                  Edit hosted zone
                </Header>
              }
            >
              <SpaceBetween size="l">
                <KeyValuePairs
                  columns={1}
                  items={[
                    { label: 'Domain name', value: zone.name },
                    { label: 'Hosted zone ID', value: zone.id },
                    { label: 'Record count', value: zone.recordCount },
                    {
                      label: 'Type',
                      value: isPrivate ? 'Private hosted zone' : 'Public hosted zone',
                    },
                  ]}
                />
                <DescriptionField
                  value={values.description}
                  error={errors.description}
                  onChange={(description) => change({ description })}
                />
                {isPrivate && (
                  <PublicDnsFallbackField
                    checked={values.isPublicDnsFallbackEnabled}
                    disabled={zone.tier === 'STANDARD'}
                    note="Changing this setting takes about 60 seconds to propagate."
                    onChange={(isPublicDnsFallbackEnabled) =>
                      change({ isPublicDnsFallbackEnabled })
                    }
                  />
                )}
              </SpaceBetween>
            </Container>
            {isPrivate && (
              <VpcsContainer
                vpcs={values.vpcs}
                error={errors.vpcs}
                rowErrors={errors.vpcRows}
                onChange={(vpcs) => change({ vpcs })}
              />
            )}
            <ZoneTagsContainer
              tags={values.tags}
              storedTags={tags}
              errors={errors.tags}
              onChange={(newTags) => change({ tags: newTags })}
            />
            {failure && <DialogError error={failure} />}
            {hasChanged && <ChangedFieldsAlert setting="The hosted zone" replaced={replaced} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}

export function EditHostedZonePage() {
  const { zoneId = '' } = useParams();
  const query = useEditableZone(zoneId);
  const openedWith = freshData(query);

  if (isNotFound(query.error)) return <ZoneNotFound zoneId={zoneId} />;
  if (query.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="hosted zone"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading hosted zone" />;
  return <EditHostedZoneForm zoneId={zoneId} openedWith={openedWith} />;
}
