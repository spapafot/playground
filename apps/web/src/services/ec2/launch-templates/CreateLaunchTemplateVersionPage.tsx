import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import {
  createLaunchDraft,
  draftFromTemplateData,
  hasDraftErrors,
  removedSettings,
  toLaunchSettings,
} from '../launch/launch-draft';
import { SourceTemplateFields } from '../launch/SourceTemplateFields';
import { SummaryPanel } from '../launch/SummaryPanel';
import { TemplateContents } from '../launch/TemplateContents';
import { useLaunchForm } from '../launch/use-launch-form';
import { useSourceTemplate } from '../launch/use-source-template';
import { CREATE_VERSION_SEARCH_PARAMS } from './launch-template-paths';
import { useCreateLaunchTemplateVersion } from './launch-templates-queries';
import type { LaunchSettingsInput, LaunchTemplateVersionSummary } from './launch-templates-types';
import { templateRequestOf, validateVersionDescription } from './template-form';

import '../launch/launch.css';

const FORM_LAYOUT = [{ colspan: { default: 12, m: 8 } }, { colspan: { default: 12, m: 4 } }];

/** "Modify template (Create new version)", prefilled from a version of the template. */
export function CreateLaunchTemplateVersionPage() {
  const navigate = useNavigate();
  const launchTemplateId = useParams().launchTemplateId ?? '';
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createVersion = useCreateLaunchTemplateVersion();
  const [versionDescription, setVersionDescription] = useState('');
  const [autoScalingGuidance, setAutoScalingGuidance] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [baseSettings, setBaseSettings] = useState<LaunchSettingsInput>({});
  const form = useLaunchForm('template', () => createLaunchDraft('template'), {
    autoScalingGuidance,
  });
  const { images, setDraft } = form;

  const applyVersion = useCallback(
    (version: LaunchTemplateVersionSummary) => {
      const image = images.data?.find((item) => item.imageId === version.data.imageId);
      const base = draftFromTemplateData(version.data, 'template', image);
      setDraft(base);
      setBaseSettings(toLaunchSettings(base, 'template'));
    },
    [images.data, setDraft],
  );
  const { source, setSource, template } = useSourceTemplate(
    { launchTemplateId, version: searchParams.get(CREATE_VERSION_SEARCH_PARAMS.sourceVersion) },
    applyVersion,
    images.data !== undefined,
  );

  if (template.isPending) return <LoadingState text="Loading launch template" />;
  if (template.error && isNotFound(template.error)) {
    return (
      <NotFoundState
        title="Launch template not found"
        message={`The launch template ${launchTemplateId} does not exist in this Region.`}
        backHref={ec2Paths.launchTemplates}
        backText="Back to Launch templates"
      />
    );
  }
  if (template.error) {
    return (
      <ResourceErrorAlert
        error={template.error}
        resourceLabel="launch templates"
        onRetry={() => void template.refetch()}
      />
    );
  }
  if (!template.data) return <LoadingState text="Loading launch template" />;

  const templateName = template.data.launchTemplateName;
  const request = templateRequestOf(form, new Date());
  const descriptionError = validateVersionDescription(versionDescription);
  const errors = hasSubmitted ? { ...form.errors, settings: request.emptyError } : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (descriptionError || hasDraftErrors(form.errors) || request.emptyError) return;
    // A source version would bring back a field set to "Don't include", so then the full data
    // goes without one
    const keepsSourceFields = removedSettings(request.data, baseSettings).length === 0;
    createVersion.mutate(
      {
        launchTemplateId,
        input: {
          versionDescription: versionDescription || undefined,
          sourceVersion: keepsSourceFields ? (source.version ?? undefined) : undefined,
          data: request.data,
          createSecurityGroup: request.createSecurityGroup,
        },
      },
      {
        onSuccess: (version) => {
          notify({
            type: 'success',
            content: `Successfully created version ${version.versionNumber} of ${templateName}.`,
          });
          navigate(ec2Paths.launchTemplate(launchTemplateId));
        },
        onError: (error) => reportError(error, 'Failed to create the launch template version'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form header={<Header variant="h1">Modify template (Create new version)</Header>}>
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Launch template name and description</Header>}>
            <SpaceBetween size="l">
              <FormField label="Launch template name">
                <Box>{templateName}</Box>
              </FormField>
              <FormField
                label="Template version description"
                controlId="template-version-description"
                constraintText="Max 255 chars"
                errorText={hasSubmitted ? descriptionError : undefined}
              >
                <Input
                  controlId="template-version-description"
                  value={versionDescription}
                  placeholder="A prod webserver for MyApp"
                  onChange={({ detail }) => setVersionDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Auto Scaling guidance"
                info={<InfoLink topic="Auto Scaling guidance" />}
                description="Select this if you intend to use this template with EC2 Auto Scaling"
              >
                <Checkbox
                  checked={autoScalingGuidance}
                  onChange={({ detail }) => setAutoScalingGuidance(detail.checked)}
                >
                  Provide guidance to help me set up a template that I can use with EC2 Auto Scaling
                </Checkbox>
              </FormField>
              <SourceTemplateFields
                templateLabel="Launch template name"
                hideTemplateSelect
                value={source}
                onChange={setSource}
              />
            </SpaceBetween>
          </Container>
          <Grid gridDefinition={FORM_LAYOUT}>
            <TemplateContents
              form={form}
              errors={errors}
              autoScalingGuidance={autoScalingGuidance}
            />
            <div className="lc-ec2-launch-summary">
              <SummaryPanel
                mode="template"
                values={form.summary}
                submitLabel="Create template version"
                isSubmitting={createVersion.isPending}
                onCancel={() => navigate(ec2Paths.launchTemplate(launchTemplateId))}
              />
            </div>
          </Grid>
        </SpaceBetween>
      </Form>
    </form>
  );
}
