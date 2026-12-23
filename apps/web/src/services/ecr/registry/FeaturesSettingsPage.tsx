import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useCreationTemplates } from '../creation-templates/creation-templates-queries';
import { countPolicyStatements } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { useCacheRules } from '../pull-through-cache/cache-rules-queries';
import { FeatureCard } from './FeatureCard';
import { useRegistryPolicy, useRegistryScanning, useReplication } from './registry-queries';
import { formatScanFilters, scanTypeLabel } from './scanning-form-model';

/** The settings of the whole private registry, built without a capture. */
export function FeaturesSettingsPage() {
  const policy = useRegistryPolicy();
  const cacheRules = useCacheRules();
  const templates = useCreationTemplates();
  const scanning = useRegistryScanning();
  const replication = useReplication();

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="These settings apply to every repository of your private registry."
        >
          Features &amp; Settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FeatureCard
          title="Permissions"
          description="A registry policy lets other accounts replicate images to this registry or use its pull through cache."
          actionLabel="View"
          href={ecrPaths.registryPermissions}
          query={policy}
          toStatus={(text) => [
            {
              label: 'Policy statements',
              value: text === null ? 'No registry policy' : countPolicyStatements(text),
            },
          ]}
        />
        <FeatureCard
          title="Pull through cache"
          description="Cache rules let you pull images from upstream registries through your private registry."
          actionLabel="View"
          href={ecrPaths.cacheRules}
          query={cacheRules}
          toStatus={(rules) => [{ label: 'Cache rules', value: rules.length }]}
        />
        <FeatureCard
          title="Replication"
          description="Replication rules copy each new image to other Regions and accounts."
          actionLabel="View"
          href={ecrPaths.replication}
          query={replication}
          toStatus={({ rules }) => [{ label: 'Replication rules', value: rules.length }]}
        />
        <FeatureCard
          title="Repository creation templates"
          description="Templates set up the repositories that ECR creates for you."
          actionLabel="View"
          href={ecrPaths.creationTemplates}
          query={templates}
          toStatus={(items) => [{ label: 'Templates', value: items.length }]}
        />
        <FeatureCard
          title="Scanning configuration"
          description="Choose how images are scanned for vulnerabilities, and in which repositories."
          actionLabel="Edit"
          href={ecrPaths.editScanning}
          query={scanning}
          toStatus={({ scanType, continuousScanFilters, scanOnPushFilters, manualScanFilters }) => [
            { label: 'Scan type', value: scanTypeLabel(scanType) },
            { label: 'Scan on push', value: formatScanFilters(scanOnPushFilters) },
            ...(scanType === 'ENHANCED'
              ? [{ label: 'Continuous scan', value: formatScanFilters(continuousScanFilters) }]
              : []),
            ...(manualScanFilters.length > 0
              ? [{ label: 'Manual scan', value: formatScanFilters(manualScanFilters) }]
              : []),
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
