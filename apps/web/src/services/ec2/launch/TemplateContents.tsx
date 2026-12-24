import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AdvancedDetailsSection } from './AdvancedDetailsSection';
import { ImageSection } from './ImageSection';
import { InstanceTypeSection } from './InstanceTypeSection';
import { KeyPairSection } from './KeyPairSection';
import type { LaunchDraftErrors } from './launch-draft';
import { ResourceTagsSection } from './NameAndTagsSection';
import { NetworkSection } from './NetworkSection';
import { SourceSettingsNote } from './SourceSettingsNote';
import { StorageSection } from './StorageSection';
import type { LaunchForm } from './use-launch-form';

interface TemplateContentsProps {
  form: LaunchForm;
  /** Empty until the first submit. */
  errors: LaunchDraftErrors;
  autoScalingGuidance: boolean;
  /** Why the AMI of the link that opened the form is not chosen. */
  imageProblem?: string | null;
}

/** "Launch template contents": the launch sections in template mode. */
export function TemplateContents({
  form,
  errors,
  autoScalingGuidance,
  imageProblem = null,
}: TemplateContentsProps) {
  const sectionProps = {
    mode: 'template' as const,
    draft: form.draft,
    onChange: form.update,
    errors,
  };
  return (
    <SpaceBetween size="l">
      <div>
        <Box variant="h3">Launch template contents</Box>
        <Box color="text-body-secondary">
          Specify the details of your launch template below. Leaving a field blank will result in
          the field not being included in the launch template.
        </Box>
      </div>
      <SourceSettingsNote
        draft={form.draft}
        primarySubnetId={form.primarySubnetId}
        isTemplateLaunch={false}
      />
      <ImageSection
        {...sectionProps}
        products={form.products}
        image={form.image}
        problem={form.imageProblem ?? imageProblem}
        loading={form.images.isPending}
        error={form.images.error}
        onRetry={() => void form.images.refetch()}
        onSelectImage={form.selectImage}
        autoScalingGuidance={autoScalingGuidance}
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
      />
      <KeyPairSection {...sectionProps} />
      <NetworkSection
        {...sectionProps}
        wizardGroupName={form.wizardGroupName}
        vpcId={form.groupVpcId}
        primarySubnetId={form.primarySubnetId}
        subnetZone={form.subnetZone}
        instanceType={form.selectedType}
        autoScalingGuidance={autoScalingGuidance}
      />
      <StorageSection {...sectionProps} image={form.image} />
      <ResourceTagsSection {...sectionProps} />
      <AdvancedDetailsSection
        {...sectionProps}
        instanceType={form.selectedType}
        platform={form.image?.platformDetails ?? null}
        autoScalingGuidance={autoScalingGuidance}
      />
      {errors.settings && <Box color="text-status-error">{errors.settings}</Box>}
    </SpaceBetween>
  );
}
