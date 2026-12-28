import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { type TagDraft, validateTags } from '../../../../utils/tags';
import { firstFreeName } from '../../../../utils/first-free-name';
import { LightsailTagsField } from '../../components/LightsailTagsField';
import { toTagInputs } from '../../components/lightsail-tags';
import { resourceNameError } from '../../instances/create/create-instance-model';
import { lightsailPaths } from '../../lightsail-paths';
import { useDistributionPlans, useRegion } from '../../lightsail-queries';
import type { DistributionPlan } from '../../lightsail-types';
import { newWebAddressName } from '../../web-addresses/web-address-rules';
import { WebAddressNameField } from '../../web-addresses/WebAddressNameField';
import {
  CACHING_PRESETS,
  type CachingDraft,
  type CachingPresetId,
  cachingDraftErrors,
  hasCachingErrors,
  presetDraft,
  toCachingInput,
} from '../distribution-cache-model';
import {
  emptyOriginDraft,
  type OriginDraft,
  originDraftError,
  toOriginInput,
} from '../distribution-origin';
import {
  DEFAULT_DISTRIBUTION_PREFIX,
  formatDistributionPrice,
  formatDistributionTransfer,
} from '../networking-format';
import { useCreateDistribution, useDistributions } from '../networking-queries';
import type { IpAddressType } from '../networking-types';
import { offersWaf } from '../waf-rule-groups';
import { CachingFields } from './CachingFields';
import { OriginFields } from './OriginFields';
import { useSubmitOnce } from '../../components/use-submit-once';

const TITLE = 'Create a distribution';
const ORIGIN_TITLE = 'Choose your origin';
const CACHING_TITLE = 'Caching behavior';
const PLAN_TITLE = 'Choose your distribution plan';
const DEFAULT_PRESET: CachingPresetId = 'cache-everything';

function sortedPlans(plans: readonly DistributionPlan[]): DistributionPlan[] {
  return plans.filter((plan) => plan.isActive).sort((first, second) => first.price - second.price);
}

/**
 * "Create a distribution": the origin, the caching, the plan, the security, the IP address type, the
 * name, the add-ons and tags.
 */
export function CreateDistributionPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-distribution');
  const region = useRegion();
  const plans = useDistributionPlans();
  const distributions = useDistributions();
  const createDistribution = useCreateDistribution();
  const submitOnce = useSubmitOnce(createDistribution);
  const [origin, setOrigin] = useState<OriginDraft>(emptyOriginDraft);
  const [presetId, setPresetId] = useState<CachingPresetId>(DEFAULT_PRESET);
  const [caching, setCaching] = useState<CachingDraft>(() => presetDraft(DEFAULT_PRESET));
  const [selectedBundleId, setSelectedBundleId] = useState<string | null>(null);
  const [ipAddressType, setIpAddressType] = useState<IpAddressType>('dualstack');
  const [editedName, setEditedName] = useState<string | null>(null);
  const [isWafWanted, setWafWanted] = useState(false);
  const [hasWebAddress, setHasWebAddress] = useState(false);
  const [typedWebAddress, setTypedWebAddress] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setSubmitted] = useState(false);

  const planOptions = sortedPlans(plans.data ?? []);
  const bundleId = selectedBundleId ?? planOptions[0]?.bundleId ?? null;
  const existingNames = (distributions.data ?? []).map((distribution) => distribution.name);
  const distributionName = editedName ?? firstFreeName(DEFAULT_DISTRIBUTION_PREFIX, existingNames);
  const trimmedName = distributionName.trim();
  const nameError =
    resourceNameError(distributionName, 'Enter a distribution name.') ??
    (existingNames.includes(trimmedName)
      ? `A distribution named ${trimmedName} already exists.`
      : null);
  const originError = originDraftError(origin);
  const cachingErrors = cachingDraftErrors(caching);
  const webAddress = newWebAddressName(typedWebAddress);
  const tagErrors = validateTags(tags);

  function choosePreset(id: CachingPresetId): void {
    setPresetId(id);
    // A preset replaces the settings but keeps the overrides typed so far
    setCaching({ ...presetDraft(id), perPath: caching.perPath });
  }

  function submit(): void {
    setSubmitted(true);
    if (
      nameError ||
      originError ||
      !bundleId ||
      hasCachingErrors(cachingErrors) ||
      (hasWebAddress && webAddress.error) ||
      tagErrors.some(Boolean)
    ) {
      return;
    }
    submitOnce(
      {
        distributionName: trimmedName,
        origin: toOriginInput(origin, region.data?.name ?? 'us-east-1'),
        ...toCachingInput(caching),
        bundleId,
        ipAddressType,
        isWafEnabled: (isWafWanted && offersWaf(bundleId)) || undefined,
        webAddressName: hasWebAddress ? webAddress.name : undefined,
        tags: toTagInputs(tags),
      },
      {
        onSuccess: (distribution) => {
          flash.reportSuccess(`Created the distribution ${distribution.name}.`);
          navigate(lightsailPaths.distribution(distribution.name));
        },
        onError: (error) =>
          flash.reportFailure(error, `Failed to create the distribution ${trimmedName}`),
      },
    );
  }

  function renderContent() {
    if (plans.error) {
      return (
        <ResourceErrorAlert
          error={plans.error}
          resourceLabel="the distribution plans"
          onRetry={() => void plans.refetch()}
        />
      );
    }
    if (!plans.data) return <LoadingState text="Loading distribution plans" />;

    return (
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createDistribution.isPending} onClick={submit}>
              Create
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={ORIGIN_TITLE} />}
                description="An origin is the definitive source of content for your distribution. Select the resource that hosts your website or application content."
              >
                {ORIGIN_TITLE}
              </Header>
            }
          >
            <OriginFields
              value={origin}
              onChange={setOrigin}
              errorText={isSubmitted ? originError : null}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={CACHING_TITLE} />}
                description="Choose what the distribution caches. You can change it at any time after you create your distribution."
              >
                {CACHING_TITLE}
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Tiles
                ariaLabel="Caching preset"
                value={presetId}
                onChange={({ detail }) => choosePreset(detail.value as CachingPresetId)}
                columns={3}
                items={CACHING_PRESETS.map((preset) => ({
                  value: preset.id,
                  label: preset.label,
                  description: preset.description,
                }))}
              />
              <CachingFields
                draft={caching}
                onChange={setCaching}
                errors={isSubmitted ? cachingErrors : null}
              />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={PLAN_TITLE} />}
                description="Choose how much data the distribution can transfer each month. You can change the plan once per billing cycle."
              >
                {PLAN_TITLE}
              </Header>
            }
          >
            <Tiles
              ariaLabel="Distribution plan"
              value={bundleId}
              onChange={({ detail }) => setSelectedBundleId(detail.value)}
              columns={3}
              items={planOptions.map((plan) => ({
                value: plan.bundleId,
                label: formatDistributionPrice(plan),
                description: formatDistributionTransfer(plan),
              }))}
            />
          </Container>
          <Container header={<Header variant="h2">Security controls</Header>}>
            <Checkbox
              checked={isWafWanted && offersWaf(bundleId)}
              disabled={!offersWaf(bundleId)}
              onChange={({ detail }) => setWafWanted(detail.checked)}
              description={
                offersWaf(bundleId)
                  ? 'Web Application Firewall (WAF) starts without a rule group. Turn them on in the Security tab of the distribution.'
                  : 'The smallest distribution plan does not include Web Application Firewall (WAF).'
              }
            >
              Enable WAF
            </Checkbox>
          </Container>
          <Container header={<Header variant="h2">IP address type</Header>}>
            <RadioGroup
              value={ipAddressType}
              onChange={({ detail }) => setIpAddressType(detail.value as IpAddressType)}
              ariaLabel="IP address type"
              items={[
                {
                  value: 'dualstack',
                  label: 'Dual-stack',
                  description: 'The distribution answers on IPv4 and IPv6.',
                },
                {
                  value: 'ipv4',
                  label: 'IPv4',
                  description: 'The distribution answers on IPv4 only.',
                },
              ]}
            />
          </Container>
          <Container
            header={
              <Header variant="h2" description="Your Lightsail resources must have unique names.">
                Identify your distribution
              </Header>
            }
          >
            <SpaceBetween size="s">
              <FormField
                label="Distribution name"
                constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
                errorText={isSubmitted ? nameError : null}
              >
                <Input
                  value={distributionName}
                  onChange={({ detail }) => setEditedName(detail.value)}
                  ariaLabel="Distribution name"
                />
              </FormField>
              <Box variant="small">
                The emulator gives the distribution a domain under cdn.lightsail.local, which does
                not resolve.
              </Box>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Add-ons</Header>}>
            <SpaceBetween size="m">
              <Checkbox
                checked={hasWebAddress}
                onChange={({ detail }) => setHasWebAddress(detail.checked)}
                description="A new name under amazonlightsail.com that leads to the distribution over HTTPS. You can also attach one later."
              >
                Add a web address
              </Checkbox>
              {hasWebAddress && (
                <WebAddressNameField
                  value={typedWebAddress}
                  onChange={setTypedWebAddress}
                  showError={isSubmitted}
                />
              )}
            </SpaceBetween>
          </Container>
          <LightsailTagsField
            tags={tags}
            onChange={setTags}
            keyErrors={isSubmitted ? tagErrors : undefined}
          />
        </SpaceBetween>
      </Form>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A content delivery network (CDN) distribution is a globally distributed network of caching servers that improve the performance of your site or app hosted on Lightsail by speeding up the delivery of your content to your users."
        >
          {TITLE}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
