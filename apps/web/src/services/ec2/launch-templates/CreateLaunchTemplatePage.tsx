import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS, ec2Paths } from '../ec2-paths';
import type { ImageSummary } from '../images/images-types';
import {
  createLaunchDraft,
  draftFromTemplateData,
  hasDraftErrors,
  toLaunchSettings,
} from '../launch/launch-draft';
import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import { FormErrorAlert } from '../launch/FormErrorAlert';
import { SourceTemplateFields } from '../launch/SourceTemplateFields';
import { SummaryPanel } from '../launch/SummaryPanel';
import { TemplateContents } from '../launch/TemplateContents';
import { useAlertFocus } from '../launch/use-alert-focus';
import { useLaunchForm } from '../launch/use-launch-form';
import { linkedImageOf, linkedImageProblemText, useLaunchImage } from '../launch/use-launch-image';
import { useSourceTemplate } from '../launch/use-source-template';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useCreateLaunchTemplate, useInstanceTemplateData } from './launch-templates-queries';
import type {
  LaunchSettingsInput,
  LaunchTemplateData,
  LaunchTemplateVersionSummary,
  SettingsSource,
} from './launch-templates-types';
import {
  templateRequestOf,
  validateTemplateName,
  validateVersionDescription,
} from './template-form';

import '../launch/launch.css';

const FORM_LAYOUT = [{ colspan: { default: 12, m: 8 } }, { colspan: { default: 12, m: 4 } }];

export function CreateLaunchTemplatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const imageIdParam = searchParams.get(CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS.imageId);
  const fromInstanceId =
    searchParams.get(CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS.fromInstanceId) ?? '';
  const { notify } = useNotifications();
  const createTemplate = useCreateLaunchTemplate();
  const [templateName, setTemplateName] = useState('');
  const [versionDescription, setVersionDescription] = useState('');
  const [autoScalingGuidance, setAutoScalingGuidance] = useState(false);
  const [templateTags, setTemplateTags] = useState<TagDraft[]>([]);
  const [submitCount, setSubmitCount] = useState(0);
  // The refusal comes after the submit, so it moves the focus once more
  const errorAlert = useAlertFocus(createTemplate.error ?? submitCount);
  const hasSubmitted = submitCount > 0;
  const form = useLaunchForm('template', () => createLaunchDraft('template'), {
    autoScalingGuidance,
  });
  const { setDraft, selectImage } = form;
  const linkedImage = useLaunchImage(imageIdParam);
  const startImage = linkedImageOf(linkedImage);
  const appliedImageParam = useRef(false);
  const instanceData = useInstanceTemplateData(fromInstanceId);
  const [isInstanceApplied, setIsInstanceApplied] = useState(false);
  const [loadedSource, setLoadedSource] = useState<SettingsSource>();

  // ?imageId= ("Create Template with AMI") once the AMI is known
  useEffect(() => {
    if (appliedImageParam.current || !startImage) return;
    appliedImageParam.current = true;
    selectImage(startImage);
  }, [startImage, selectImage]);

  const applyData = useCallback(
    (data: LaunchTemplateData, image: ImageSummary | undefined): LaunchSettingsInput => {
      const base = draftFromTemplateData(data, 'template', image);
      setDraft(base);
      return toLaunchSettings(base);
    },
    [setDraft],
  );
  const applyVersion = useCallback(
    (version: LaunchTemplateVersionSummary, image: ImageSummary | undefined) =>
      setLoadedSource({
        launchTemplateId: version.launchTemplateId,
        version: String(version.versionNumber),
        settings: applyData(version.data, image),
      }),
    [applyData],
  );

  // "Create template from instance" waits for the AMI, which tells the root volume from the others
  const { image: copiedImage, isReady: isCopiedImageReady } = useLaunchImage(
    instanceData.data?.imageId,
  );
  useEffect(() => {
    if (isInstanceApplied || !instanceData.data || !isCopiedImageReady) return;
    setLoadedSource({
      instanceId: fromInstanceId,
      settings: applyData(instanceData.data, copiedImage),
      loaded: instanceData.data,
    });
    setIsInstanceApplied(true);
  }, [
    isInstanceApplied,
    instanceData.data,
    copiedImage,
    isCopiedImageReady,
    applyData,
    fromInstanceId,
  ]);

  const { source, setSource, problem } = useSourceTemplate(
    { launchTemplateId: null, version: null },
    applyVersion,
  );

  const request = templateRequestOf(form, new Date());
  const nameError = validateTemplateName(templateName);
  const descriptionError = validateVersionDescription(versionDescription);
  const tagErrors = validateEc2Tags(templateTags);
  const errors = hasSubmitted ? form.errors : {};
  const formError =
    createTemplate.error?.message ?? (hasSubmitted ? request.emptyError : undefined);

  const hasSourceProblem = Boolean(problem.template ?? problem.version);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSubmitCount((current) => current + 1);
    createTemplate.reset();
    if (
      nameError ||
      descriptionError ||
      tagErrors.some(Boolean) ||
      hasSourceProblem ||
      hasDraftErrors(form.errors)
    ) {
      focusInvalidField(event.currentTarget);
      return;
    }
    if (request.emptyError) return;
    createTemplate.mutate(
      {
        launchTemplateName: templateName,
        versionDescription: versionDescription || undefined,
        source: loadedSource,
        data: request.data,
        tags: templateTags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
        createSecurityGroup: request.createSecurityGroup,
      },
      {
        onSuccess: (template) => {
          notify({
            type: 'success',
            content: `Successfully created ${template.launchTemplateName} (${template.launchTemplateId}).`,
          });
          navigate(ec2Paths.launchTemplate(template.launchTemplateId));
        },
      },
    );
  }

  const isWaitingForInstance = fromInstanceId !== '' && !isInstanceApplied && !instanceData.error;
  if (isWaitingForInstance) return <LoadingState text="Loading the settings of the instance" />;

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Creating a launch template allows you to create a saved instance configuration that can be reused, shared and launched at a later time. Templates can have multiple versions."
          >
            Create launch template
          </Header>
        }
      >
        <SpaceBetween size="l">
          {formError && <FormErrorAlert ref={errorAlert} message={formError} />}
          {instanceData.error && (
            <Alert type="warning">
              The settings of {fromInstanceId} could not be copied: {instanceData.error.message}
            </Alert>
          )}
          {isInstanceApplied && (
            <Alert type="info">
              The settings are those of {fromInstanceId}. Its private IP addresses, its IPv6
              addresses and its prefixes are not copied, because they belong to the one instance.
            </Alert>
          )}
          <Container
            header={<Header variant="h2">Launch template name and description</Header>}
            footer={
              <SpaceBetween size="s">
                <ErrorOpenedSection
                  headerText="Template tags"
                  hasErrors={hasSubmitted && tagErrors.some(Boolean)}
                >
                  <TagsEditor
                    tags={templateTags}
                    keyErrors={hasSubmitted ? tagErrors : {}}
                    empty="No template tags are currently applied to this template. Add a template tag to apply it to the launch template."
                    additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
                    onChange={setTemplateTags}
                  />
                </ErrorOpenedSection>
                <ErrorOpenedSection headerText="Source template" hasErrors={hasSourceProblem}>
                  <SpaceBetween size="l">
                    <Box>
                      You can optionally specify a source template if you would like to create a
                      template from another existing template
                    </Box>
                    <SourceTemplateFields
                      templateLabel="Launch template name"
                      value={source}
                      templateError={problem.template}
                      versionError={problem.version}
                      onChange={setSource}
                    />
                  </SpaceBetween>
                </ErrorOpenedSection>
              </SpaceBetween>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label={
                  <>
                    Launch template name - <i>required</i>
                  </>
                }
                controlId="template-name"
                constraintText="Must be unique to this account. Max 128 chars. No spaces or special characters like '&', '*', '@'."
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  controlId="template-name"
                  value={templateName}
                  placeholder="MyTemplate"
                  invalid={hasSubmitted && Boolean(nameError)}
                  onChange={({ detail }) => setTemplateName(detail.value)}
                />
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
            </SpaceBetween>
          </Container>
          <Grid gridDefinition={FORM_LAYOUT}>
            <TemplateContents
              form={form}
              errors={errors}
              autoScalingGuidance={autoScalingGuidance}
              imageProblem={
                form.draft.imageId === null
                  ? linkedImageProblemText(imageIdParam, linkedImage)
                  : null
              }
            />
            <div className="lc-ec2-launch-summary">
              <SummaryPanel
                mode="template"
                values={form.summary}
                submitLabel="Create launch template"
                isSubmitting={createTemplate.isPending}
                onCancel={() => navigate(ec2Paths.launchTemplates)}
              />
            </div>
          </Grid>
        </SpaceBetween>
      </Form>
    </form>
  );
}
