import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import { LAUNCH_INSTANCE_SEARCH_PARAMS, ec2Paths } from '../ec2-paths';
import type { ImageSummary } from '../images/images-types';
import { useInstance } from '../instances/instances-queries';
import type {
  LaunchTemplateData,
  LaunchTemplateVersionSummary,
  SettingsSource,
} from '../launch-templates/launch-templates-types';
import { AdvancedDetailsSection } from './AdvancedDetailsSection';
import { defaultImageOf, imageForType } from './image-choices';
import { FormErrorAlert } from './FormErrorAlert';
import { ImageSection } from './ImageSection';
import { InstanceTypeSection } from './InstanceTypeSection';
import { KeyPairSection } from './KeyPairSection';
import { MissingKeyPairModal } from './KeyPairModals';
import {
  MAX_INSTANCE_COUNT,
  createLaunchDraft,
  draftFromTemplateData,
  hasDraftErrors,
  keptTemplateSettings,
  toLaunchSettings,
  toWizardSecurityGroup,
  usesExistingInterface,
  withHibernationEncryption,
  type LaunchDraft,
} from './launch-draft';
import { useInstanceLaunchData, useLaunchInstances, usePreviewLaunch } from './launch-queries';
import { LaunchResultView } from './LaunchResultView';
import type { LaunchInput, LaunchResult } from './launch-types';
import { allowsOneInstanceOnly } from './launch-interfaces';
import { NameAndTagsSection } from './NameAndTagsSection';
import { NetworkSection } from './NetworkSection';
import { PreviewCodeModal } from './PreviewCodeModal';
import { recordRecentImage } from './recent-images';
import { SourceTemplateFields } from './SourceTemplateFields';
import { SourceSettingsNote } from './SourceSettingsNote';
import { StorageSection } from './StorageSection';
import { SummaryPanel } from './SummaryPanel';
import { useAlertFocus } from './use-alert-focus';
import { useLaunchForm, type LaunchForm } from './use-launch-form';
import { linkedImageOf, linkedImageProblemText, useLaunchImage } from './use-launch-image';
import { useSourceTemplate } from './use-source-template';
import { usePresetInstanceType } from './use-preset-instance-type';

import './launch.css';

const FORM_LAYOUT = [{ colspan: { default: 12, m: 8 } }, { colspan: { default: 12, m: 4 } }];
const DEFAULT_COUNT = '1';

function countError(
  count: string,
  allowsOneOnly: boolean,
  capacity: LaunchForm['capacityRoom'],
): string | undefined {
  const value = Number(count);
  if (!Number.isInteger(value) || value < 1 || value > MAX_INSTANCE_COUNT) {
    return `Enter a number of instances from 1 to ${MAX_INSTANCE_COUNT}.`;
  }
  if (allowsOneOnly && value > 1) {
    return 'Launch 1 instance: an existing network interface or a primary IP address works only once.';
  }
  // A host or a reservation without any room has its own message
  return capacity && capacity.room > 0 && value > capacity.room
    ? `The ${capacity.name} has room for ${capacity.room} more ${capacity.room === 1 ? 'instance' : 'instances'}.`
    : undefined;
}

/** Loads the instance of "Launch more like this" and hands its settings and its VPC over once. */
function InstancePrefill({
  instanceId,
  onReady,
  onError,
}: {
  instanceId: string;
  onReady: (data: LaunchTemplateData, vpcId: string | null) => void;
  onError: (error: ApiError) => void;
}) {
  const instance = useInstance(instanceId);
  const launchData = useInstanceLaunchData(instanceId);
  const error = instance.error ?? launchData.error;

  useEffect(() => {
    if (error) onError(error);
    else if (instance.data && launchData.data) onReady(launchData.data, instance.data.vpcId);
  }, [instance.data, launchData.data, error, onReady, onError]);

  return null;
}

export function LaunchInstancePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const imageIdParam = searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.imageId);
  const fromInstanceId = searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.fromInstanceId);
  // An empty launchTemplateId still means "launch from a template": the user picks one
  const templateParam = searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.launchTemplateId);
  const isFromTemplate = templateParam !== null;
  const targetHostId = searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.hostId);
  const {
    isReady: isTypeReady,
    instanceType: presetType,
    missingType,
  } = usePresetInstanceType(
    targetHostId,
    searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.instanceType),
  );

  const form = useLaunchForm(
    'launch',
    () => ({
      ...createLaunchDraft('launch'),
      ...(targetHostId && { tenancy: HOST_TENANCY, hostId: targetHostId }),
    }),
    { fromTemplate: isFromTemplate },
  );
  const { draft, update, setDraft, selectImage, images, products } = form;
  const launchInstances = useLaunchInstances();
  const previewLaunch = usePreviewLaunch();
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [result, setResult] = useState<LaunchResult | null>(null);
  const [launchError, setLaunchError] = useState<ApiError | null>(null);
  const errorAlert = useAlertFocus(launchError);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [prefillError, setPrefillError] = useState<ApiError | null>(null);
  const [pendingInstance, setPendingInstance] = useState<{
    data: LaunchTemplateData;
    vpcId: string | null;
  } | null>(null);
  const [isPrefilled, setIsPrefilled] = useState(!fromInstanceId);
  const [templateData, setTemplateData] = useState<LaunchTemplateData | null>(null);
  // The source with the form it filled, which tells what the user changed since
  const [loaded, setLoaded] = useState<{ source: SettingsSource; draft: LaunchDraft } | null>(null);
  const appliedDefaultImage = useRef(false);

  const linkedImage = useLaunchImage(imageIdParam);
  const startImage = linkedImageOf(linkedImage);
  const copiedImage = useLaunchImage(pendingInstance?.data.imageId);

  // Each chosen version refills the form; its settings are what the overrides compare with
  const applyVersion = useCallback(
    (version: LaunchTemplateVersionSummary, image: ImageSummary | undefined) => {
      const base = draftFromTemplateData(version.data, 'launch', image);
      const shown = withHibernationEncryption(base);
      // The VPC is the one of the subnet, or the default one
      setDraft(shown);
      setLoaded({
        source: {
          launchTemplateId: version.launchTemplateId,
          version: String(version.versionNumber),
          // Without the encryption that hibernation adds, so that the launch sends it
          settings: toLaunchSettings(base),
        },
        draft: shown,
      });
      setTemplateData(version.data);
    },
    [setDraft],
  );
  const {
    source,
    setSource,
    problem: templateProblem,
  } = useSourceTemplate(
    {
      launchTemplateId: templateParam || null,
      version: searchParams.get(LAUNCH_INSTANCE_SEARCH_PARAMS.version),
    },
    applyVersion,
  );

  const onInstanceReady = useCallback((data: LaunchTemplateData, vpcId: string | null) => {
    setPendingInstance((current) => current ?? { data, vpcId });
  }, []);
  const onInstanceError = useCallback((error: ApiError) => {
    setPrefillError(error);
    setIsPrefilled(true);
  }, []);

  // "Launch more like this" waits for the AMI, which sizes the root volume
  useEffect(() => {
    if (!pendingInstance || !fromInstanceId || !copiedImage.isReady || isPrefilled) return;
    const { data, vpcId } = pendingInstance;
    const base = { ...draftFromTemplateData(data, 'launch', copiedImage.image), vpcId };
    const shown = withHibernationEncryption(base);
    setDraft(shown);
    setLoaded({
      source: { instanceId: fromInstanceId, settings: toLaunchSettings(base), loaded: data },
      draft: shown,
    });
    setIsPrefilled(true);
  }, [
    pendingInstance,
    fromInstanceId,
    copiedImage.isReady,
    copiedImage.image,
    isPrefilled,
    setDraft,
  ]);

  // The AMI of ?imageId=, or the console's default, once the AMIs are known
  useEffect(() => {
    if (isFromTemplate || fromInstanceId) return;
    if (appliedDefaultImage.current || !isTypeReady || !linkedImage.isReady) return;
    if (!imageIdParam && products.length === 0) return;
    appliedDefaultImage.current = true;
    const image = imageIdParam ? startImage : defaultImageOf(products);
    if (presetType) update({ instanceType: presetType.instanceType });
    else if (missingType) update({ instanceType: null });
    if (image) selectImage(imageForType(products, image, presetType));
  }, [
    isFromTemplate,
    fromInstanceId,
    products,
    imageIdParam,
    linkedImage.isReady,
    startImage,
    selectImage,
    isTypeReady,
    presetType,
    missingType,
    update,
  ]);

  // Without the settings of its template, a launch would go through with those of the form alone
  const hasTemplateSettings =
    loaded !== null &&
    'version' in loaded.source &&
    loaded.source.launchTemplateId === source.launchTemplateId &&
    loaded.source.version === source.version;
  const isTemplateMissing = isFromTemplate && !hasTemplateSettings;
  const missingTemplateText = source.launchTemplateId
    ? 'The settings of the launch template are not loaded yet.'
    : 'Select a launch template.';
  const templateError =
    templateProblem.template ??
    (hasSubmitted && isTemplateMissing && !templateProblem.version
      ? missingTemplateText
      : undefined);
  const errors = hasSubmitted ? form.errors : {};
  const invalidCount = countError(
    count,
    allowsOneInstanceOnly(draft.interfaces),
    form.capacityRoom,
  );
  const shownCountError = hasSubmitted ? invalidCount : undefined;

  function buildInput(keyName: string | null): LaunchInput {
    const current = toLaunchSettings({ ...draft, keyName }, form.existingInterfaceSubnetId);
    const vpcId = draft.vpcId ?? form.groupVpcId;
    const placesInterface = !usesExistingInterface(draft);
    const pickSubnet =
      placesInterface && !draft.subnetId && vpcId && !templateData?.availabilityZone
        ? {
            vpcId,
            instanceType: draft.instanceType ?? undefined,
            availabilityZone: form.capacityZone ?? undefined,
          }
        : undefined;
    const createSecurityGroup =
      placesInterface && draft.firewall === 'create' && vpcId
        ? toWizardSecurityGroup(draft, form.wizardGroupName, vpcId, new Date(), form.image)
        : undefined;
    return {
      count: Number(count),
      settings: current,
      source: loaded?.source,
      pickSubnet,
      createSecurityGroup,
    };
  }

  function launch(keyName: string | null): void {
    update({ keyName });
    setLaunchError(null);
    launchInstances.mutate(buildInput(keyName), {
      onSuccess: (launched) => {
        if (draft.imageId) recordRecentImage(draft.imageId);
        setIsKeyModalOpen(false);
        setResult(launched);
      },
      onError: (error) => {
        setIsKeyModalOpen(false);
        setLaunchError(error);
      },
    });
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasDraftErrors(form.errors) || invalidCount || isTemplateMissing) {
      focusInvalidField(event.currentTarget);
      return;
    }
    if (draft.keyName) launch(draft.keyName);
    else setIsKeyModalOpen(true);
  }

  function preview(): void {
    setIsPreviewOpen(true);
    previewLaunch.mutate(buildInput(draft.keyName));
  }

  function launchAnother(): void {
    setResult(null);
    setHasSubmitted(false);
    setCount(DEFAULT_COUNT);
    setDraft((current) => ({
      ...(loaded?.draft ?? createLaunchDraft('launch', form.image)),
      vpcId: current.vpcId,
    }));
  }

  if (result) {
    return (
      <LaunchResultView
        result={result}
        onViewInstances={() => navigate(ec2Paths.instances)}
        onLaunchAnother={launchAnother}
      />
    );
  }

  if (!isPrefilled) {
    return (
      <>
        {fromInstanceId && (
          <InstancePrefill
            instanceId={fromInstanceId}
            onReady={onInstanceReady}
            onError={onInstanceError}
          />
        )}
        <LoadingState text="Loading the settings of the instance" />
      </>
    );
  }

  const sectionProps = { mode: 'launch' as const, draft, onChange: update, errors };
  // EC2 refuses a network interface next to security groups that are set for the instance
  const templateHasGroupsOnly = Boolean(
    templateData &&
    templateData.networkInterfaces.length === 0 &&
    (templateData.securityGroupIds.length > 0 || templateData.securityGroupNames.length > 0),
  );
  // A new security group takes the place of the template's groups
  const keptSettings = isFromTemplate
    ? keptTemplateSettings(toLaunchSettings(draft), loaded?.source.settings ?? {}).filter(
        (label) => draft.firewall !== 'create' || label !== 'Security groups',
      )
    : [];

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Launch an instance" />}
            description="Amazon EC2 allows you to create virtual machines, or instances, that run on the AWS Cloud. Quickly get started by following the simple steps below."
          >
            Launch an instance
          </Header>
        }
      >
        <Grid gridDefinition={FORM_LAYOUT}>
          <SpaceBetween size="l">
            {launchError && <FormErrorAlert ref={errorAlert} message={launchError.message} />}
            {prefillError && (
              <Alert type="warning">
                The settings of {fromInstanceId} could not be copied: {prefillError.message}
              </Alert>
            )}
            {loaded && 'instanceId' in loaded.source && (
              <Alert type="info">
                The settings are those of {loaded.source.instanceId}. Its storage, its additional
                network interfaces and its IPv6 addresses and prefixes are not copied.
              </Alert>
            )}
            {isFromTemplate && (
              <Container
                header={
                  <Header variant="h2" info={<InfoLink topic="Source template" />}>
                    Source template
                  </Header>
                }
              >
                <SourceTemplateFields
                  templateLabel="Launch template"
                  value={source}
                  templateError={templateError}
                  versionError={templateProblem.version}
                  onChange={setSource}
                />
              </Container>
            )}
            <SourceSettingsNote
              draft={draft}
              primarySubnetId={form.primarySubnetId}
              isTemplateLaunch={isFromTemplate}
            />
            {keptSettings.length > 0 && (
              <Alert type="info">
                A launch can change the settings of its template but not remove them. The template
                still sets: {keptSettings.join(', ')}.
              </Alert>
            )}
            <NameAndTagsSection {...sectionProps} />
            <ImageSection
              {...sectionProps}
              products={products}
              image={form.image}
              problem={
                form.imageProblem ??
                (draft.imageId === null ? linkedImageProblemText(imageIdParam, linkedImage) : null)
              }
              loading={images.isPending}
              error={images.error}
              onRetry={() => void images.refetch()}
              onSelectImage={selectImage}
            />
            <InstanceTypeSection
              {...sectionProps}
              instanceTypes={{
                data: form.instanceTypes.data?.instanceTypes,
                isPending: form.instanceTypes.isPending,
                error: form.instanceTypes.error,
                refetch: form.instanceTypes.refetch,
              }}
              architecture={form.image?.architecture ?? null}
              problem={
                missingType && draft.instanceType === null
                  ? `The instance type ${missingType} does not exist in this Region. Select another one.`
                  : null
              }
            />
            <KeyPairSection {...sectionProps} />
            <NetworkSection
              {...sectionProps}
              wizardGroupName={form.wizardGroupName}
              vpcId={form.groupVpcId}
              image={form.image}
              primarySubnetId={form.primarySubnetId}
              subnetZone={form.subnetZone}
              instanceType={form.selectedType}
              interfacesLocked={templateHasGroupsOnly}
            />
            <StorageSection {...sectionProps} image={form.image} />
            <AdvancedDetailsSection
              {...sectionProps}
              instanceType={form.selectedType}
              platform={form.image?.platformDetails ?? null}
            />
          </SpaceBetween>
          <div className="lc-ec2-launch-summary">
            <SummaryPanel
              mode="launch"
              values={form.summary}
              count={count}
              countError={shownCountError}
              onCountChange={setCount}
              submitLabel="Launch instance"
              isSubmitting={launchInstances.isPending}
              onCancel={() => navigate(ec2Paths.instances)}
              onPreview={preview}
            />
          </div>
        </Grid>
      </Form>
      {isKeyModalOpen && (
        <MissingKeyPairModal
          isLaunching={launchInstances.isPending}
          onLaunch={launch}
          onDismiss={() => setIsKeyModalOpen(false)}
        />
      )}
      {isPreviewOpen && (
        <PreviewCodeModal
          preview={previewLaunch.data}
          error={previewLaunch.error}
          onDismiss={() => setIsPreviewOpen(false)}
        />
      )}
    </form>
  );
}
