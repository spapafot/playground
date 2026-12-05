import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { CREATE_LAUNCH_TEMPLATE_SEARCH_PARAMS, ec2Paths } from '../ec2-paths';
import { createLaunchDraft, draftFromTemplateData, hasDraftErrors } from '../launch/launch-draft';
import { SourceTemplateFields } from '../launch/SourceTemplateFields';
import { SummaryPanel } from '../launch/SummaryPanel';
import { TemplateContents } from '../launch/TemplateContents';
import { useLaunchForm } from '../launch/use-launch-form';
import { useSourceTemplate } from '../launch/use-source-template';
import { useCreateLaunchTemplate } from './launch-templates-queries';
import type { LaunchTemplateVersionSummary } from './launch-templates-types';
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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTemplate = useCreateLaunchTemplate();
  const [templateName, setTemplateName] = useState('');
  const [versionDescription, setVersionDescription] = useState('');
  const [autoScalingGuidance, setAutoScalingGuidance] = useState(false);
  const [templateTags, setTemplateTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const form = useLaunchForm('template', () => createLaunchDraft('template'), {
    autoScalingGuidance,
  });
  const { images, setDraft, selectImage } = form;
  const appliedImageParam = useRef(false);

  // ?imageId= ("Create Template with AMI") once the AMIs are known
  useEffect(() => {
    if (appliedImageParam.current || !imageIdParam || !images.data) return;
    appliedImageParam.current = true;
    const image = images.data.find((item) => item.imageId === imageIdParam);
    if (image) selectImage(image);
  }, [imageIdParam, images.data, selectImage]);

  const applyVersion = useCallback(
    (version: LaunchTemplateVersionSummary) => {
      const image = images.data?.find((item) => item.imageId === version.data.imageId);
      setDraft(draftFromTemplateData(version.data, 'template', image));
    },
    [images.data, setDraft],
  );
  const { source, setSource } = useSourceTemplate(
    { launchTemplateId: null, version: null },
    applyVersion,
    images.data !== undefined,
  );

  const request = templateRequestOf(form, new Date());
  const nameError = validateTemplateName(templateName);
  const descriptionError = validateVersionDescription(versionDescription);
  const tagErrors = validateTags(templateTags);
  const errors = hasSubmitted ? { ...form.errors, settings: request.emptyError } : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (
      nameError ||
      descriptionError ||
      tagErrors.some(Boolean) ||
      hasDraftErrors(form.errors) ||
      request.emptyError
    ) {
      return;
    }
    createTemplate.mutate(
      {
        launchTemplateName: templateName,
        versionDescription: versionDescription || undefined,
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
        onError: (error) => reportError(error, 'Failed to create launch template'),
      },
    );
  }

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
          <Container
            header={<Header variant="h2">Launch template name and description</Header>}
            footer={
              <SpaceBetween size="s">
                <ExpandableSection headerText="Template tags">
                  <TagsEditor
                    tags={templateTags}
                    keyErrors={hasSubmitted ? tagErrors : {}}
                    empty="No template tags are currently applied to this template. Add a template tag to apply it to the launch template."
                    additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
                    onChange={setTemplateTags}
                  />
                </ExpandableSection>
                <ExpandableSection headerText="Source template">
                  <SpaceBetween size="l">
                    <Box>
                      You can optionally specify a source template if you would like to create a
                      template from another existing template
                    </Box>
                    <SourceTemplateFields
                      templateLabel="Launch template name"
                      value={source}
                      onChange={setSource}
                    />
                  </SpaceBetween>
                </ExpandableSection>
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
