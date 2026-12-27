import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../../utils/tags';
import { NO_WINDOWS_AUTO_SNAPSHOTS } from '../../auto-snapshots/auto-snapshots-types';
import { DEFAULT_SNAPSHOT_TIME, SnapshotTimeField } from '../../auto-snapshots/SnapshotTimeField';
import { toTagInputs } from '../../components/lightsail-tags';
import { LightsailTagsField } from '../../components/LightsailTagsField';
import { LocationSection } from '../../components/LocationSection';
import { lightsailPaths, SNAPSHOT_SEARCH_PARAM } from '../../lightsail-paths';
import { useBlueprints, useBundles, useInstances, useRegion } from '../../lightsail-queries';
import type { BlueprintSummary, InstanceBundle } from '../../lightsail-types';
import { defaultInstanceName, instanceNamesFor } from '../instances-format';
import { useCreateInstances, useInstanceSnapshot } from '../instances-queries';
import type { CreateInstancesInput } from '../instances-types';
import { AdvancedSettings } from './AdvancedSettings';
import {
  blueprintsOf,
  bundlesFor,
  instanceNameError,
  type InstancePlanType,
  MAX_INSTANCE_COUNT,
  MAX_LAUNCH_SCRIPT_LENGTH,
  parseInstanceCount,
  type PlatformId,
  selectedBundleId,
  sizeOptions,
  type SizeSortId,
  WINDOWS_PLATFORM,
} from './create-instance-model';
import { ImageSection, SnapshotImageSection } from './ImageSection';
import {
  ipv6OnlyProblem,
  networkTypeOf,
  offeredPlanTypes,
  planTypeOf,
} from './instance-plan-types';
import { SizeSection } from './SizeSection';
import { useSubmitOnce } from '../../components/use-submit-once';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const DEFAULT_PLAN: InstancePlanType = { planType: 'general', networkType: 'dualstack' };
const FALLBACK_ZONE = 'us-east-1a';
const AUTOMATIC_SNAPSHOTS_TITLE = 'Automatic snapshots - optional';

function planOf(bundle: InstanceBundle): InstancePlanType {
  return { planType: planTypeOf(bundle), networkType: networkTypeOf(bundle) };
}

/** Builds the API input; the default key pair is sent as no key pair at all. */
function toCreateInput(fields: {
  names: string[];
  zone: string;
  bundleId: string;
  blueprintId: string | null;
  snapshotName: string | null;
  keyPairName: string;
  launchScript: string | null;
  tags: TagDraft[];
  /** The hour of the daily automatic snapshot, or null for none. */
  snapshotTimeOfDay: string | null;
}): CreateInstancesInput {
  return {
    instanceNames: fields.names,
    availabilityZone: fields.zone,
    bundleId: fields.bundleId,
    ...(fields.snapshotName
      ? { instanceSnapshotName: fields.snapshotName }
      : { blueprintId: fields.blueprintId ?? undefined }),
    ...(fields.keyPairName ? { keyPairName: fields.keyPairName } : {}),
    ...(fields.launchScript?.trim() ? { userData: fields.launchScript } : {}),
    tags: toTagInputs(fields.tags),
    automaticSnapshots: fields.snapshotTimeOfDay !== null,
    ...(fields.snapshotTimeOfDay ? { snapshotTimeOfDay: fields.snapshotTimeOfDay } : {}),
  };
}

function nameConstraint(names: string[]): string {
  if (names.length <= 1) return 'Letters, numbers, underscores and hyphens.';
  return `Creates ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`;
}

/**
 * "Create an instance", verbatim from the capture (docs/screens/lightsail.md). With ?snapshot=
 * the image section shows the snapshot instead and the instances are created from it.
 */
export function CreateInstancePage() {
  const [searchParams] = useSearchParams();
  const snapshotName = searchParams.get(SNAPSHOT_SEARCH_PARAM);
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const region = useRegion();
  const blueprints = useBlueprints();
  const bundles = useBundles();
  const instances = useInstances();
  const snapshot = useInstanceSnapshot(snapshotName);
  const createInstances = useCreateInstances();
  const submitOnce = useSubmitOnce(createInstances);

  const [zone, setZone] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformId>('linux-apps');
  const [blueprintId, setBlueprintId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SizeSortId>('price');
  const [planChanges, setPlanChanges] = useState<Partial<InstancePlanType>>({});
  const [bundleId, setBundleId] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [countText, setCountText] = useState('1');
  const [automaticSnapshots, setAutomaticSnapshots] = useState(false);
  const [snapshotTimeOfDay, setSnapshotTimeOfDay] = useState(DEFAULT_SNAPSHOT_TIME);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [launchScript, setLaunchScript] = useState<string | null>(null);
  const [keyPairName, setKeyPairName] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);

  const allBlueprints = blueprints.data ?? [];
  const snapshotBlueprint: BlueprintSummary | null = snapshot.data
    ? (allBlueprints.find((candidate) => candidate.blueprintId === snapshot.data.fromBlueprintId) ??
      null)
    : null;
  const pickedBlueprint =
    allBlueprints.find((candidate) => candidate.blueprintId === blueprintId) ??
    blueprintsOf(allBlueprints, platform)[0] ??
    null;
  const blueprint = snapshotName ? snapshotBlueprint : pickedBlueprint;

  const allBundles = bundles.data ?? [];
  // An instance from a snapshot starts with the plan of its source
  const sourceBundle = allBundles.find((bundle) => bundle.bundleId === snapshot.data?.fromBundleId);
  const planChoice: InstancePlanType = {
    ...(sourceBundle ? planOf(sourceBundle) : DEFAULT_PLAN),
    ...planChanges,
  };
  const isWindows = blueprint?.platform === WINDOWS_PLATFORM;
  const platformBundles = bundlesFor(allBundles, blueprint?.platform ?? null);
  const planTypes = offeredPlanTypes(platformBundles);
  const planType = planTypes.some((offered) => offered.id === planChoice.planType)
    ? planChoice.planType
    : 'general';
  const ipv6Problem = ipv6OnlyProblem(platformBundles, planType, blueprint);
  // A choice that the image or the plan type rules out is kept, for when they change back
  const plan: InstancePlanType = {
    planType,
    networkType: ipv6Problem ? 'dualstack' : planChoice.networkType,
  };
  const options = sizeOptions(
    allBundles,
    {
      platform: blueprint?.platform ?? null,
      minPower: blueprint?.minPower ?? 0,
      minDiskSizeInGb: snapshot.data?.sizeInGb ?? null,
    },
    plan,
    sortBy,
  );
  const effectiveBundleId = selectedBundleId(
    options,
    allBundles.find((bundle) => bundle.bundleId === bundleId) ?? sourceBundle,
  );
  const effectiveZone = zone ?? region.data?.availabilityZones[0] ?? FALLBACK_ZONE;
  const effectiveName =
    name ?? defaultInstanceName(blueprint?.name ?? snapshot.data?.fromInstanceName ?? '');
  const count = parseInstanceCount(countText);
  const names = instanceNamesFor(effectiveName, count ?? 1);

  const existingNames = new Set((instances.data ?? []).map((instance) => instance.name));
  const takenName = names.find((candidate) => existingNames.has(candidate));
  const nameError =
    instanceNameError(effectiveName) ??
    (takenName ? `An instance named ${takenName} already exists.` : null);
  const countError = count === null ? `Enter a number from 1 to ${MAX_INSTANCE_COUNT}.` : null;
  const launchScriptError =
    launchScript !== null && launchScript.length > MAX_LAUNCH_SCRIPT_LENGTH
      ? `Use at most ${MAX_LAUNCH_SCRIPT_LENGTH} characters.`
      : null;
  const tagErrors = validateTags(tags);
  const isSnapshotPending = snapshot.data?.state === 'pending';

  function changePlatform(nextPlatform: PlatformId): void {
    setPlatform(nextPlatform);
    setBlueprintId(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setSubmitted(true);
    const hasErrors =
      nameError || countError || launchScriptError || tagErrors.some(Boolean) || !effectiveBundleId;
    if (hasErrors || (!snapshotName && !blueprint) || isSnapshotPending) return;
    const input = toCreateInput({
      names,
      zone: effectiveZone,
      bundleId: effectiveBundleId,
      blueprintId: blueprint?.blueprintId ?? null,
      snapshotName,
      keyPairName,
      launchScript,
      tags,
      snapshotTimeOfDay: automaticSnapshots && !isWindows ? snapshotTimeOfDay : null,
    });
    submitOnce(input, {
      onSuccess: (created) => {
        const createdNames = created.map((instance) => instance.name);
        notify({
          type: 'success',
          content:
            createdNames.length === 1
              ? `Created the instance ${createdNames[0]}.`
              : `Created ${createdNames.length} instances: ${createdNames.join(', ')}.`,
        });
        navigate(lightsailPaths.instances);
      },
    });
  }

  if (snapshotName && isNotFound(snapshot.error)) {
    return (
      <LightsailNotFound
        heading="Create an instance"
        title="Snapshot not found"
        message={`The instance snapshot ${snapshotName} does not exist.`}
        backHref={lightsailPaths.snapshots}
        backText="View snapshots"
      />
    );
  }

  const catalogError = region.error ?? blueprints.error ?? bundles.error ?? snapshot.error;
  if (catalogError) {
    return (
      <ResourceErrorAlert
        error={catalogError}
        resourceLabel="the instance options"
        onRetry={() => {
          void region.refetch();
          void blueprints.refetch();
          void bundles.refetch();
          if (snapshotName) void snapshot.refetch();
        }}
      />
    );
  }
  if (blueprints.isPending || bundles.isPending || (snapshotName && snapshot.isPending)) {
    return <LoadingState text="Loading the instance options" />;
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create an instance</Header>}
        errorText={createInstances.error?.message}
        actions={
          <DoubleClickGuard>
            <Button
              variant="primary"
              loading={createInstances.isPending}
              disabled={isSnapshotPending}
            >
              Create instance
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection
            title="Instance location"
            resourceLabel="instance"
            zone={effectiveZone}
            onZoneChange={setZone}
          />
          {snapshot.data ? (
            <SpaceBetween size="s">
              {isSnapshotPending && (
                <Alert type="info">
                  The snapshot is still being created. You can create an instance from it once it is
                  available.
                </Alert>
              )}
              <SnapshotImageSection
                snapshot={snapshot.data}
                blueprintName={snapshotBlueprint?.name ?? null}
              />
            </SpaceBetween>
          ) : (
            <ImageSection
              blueprints={allBlueprints}
              platform={platform}
              onPlatformChange={changePlatform}
              blueprint={blueprint}
              onBlueprintChange={setBlueprintId}
            />
          )}
          <SizeSection
            planTypes={planTypes}
            plan={plan}
            onPlanChange={(changes) => setPlanChanges({ ...planChanges, ...changes })}
            ipv6OnlyProblem={ipv6Problem}
            options={options}
            sortBy={sortBy}
            onSortChange={setSortBy}
            bundleId={effectiveBundleId}
            onBundleChange={setBundleId}
          />
          <Container header={<Header variant="h2">Configure your instance</Header>}>
            <SpaceBetween size="l">
              <SpaceBetween size="s">
                <Header
                  variant="h3"
                  description="Instance names help you identify an instance once it's created. The instance name must be unique in the AWS Region for your Lightsail account."
                >
                  Instance name
                </Header>
                <FormField
                  stretch
                  constraintText={nameConstraint(names)}
                  errorText={isSubmitted ? (nameError ?? countError) : null}
                >
                  <SpaceBetween direction="horizontal" size="xs">
                    <Input
                      value={effectiveName}
                      onChange={({ detail }) => setName(detail.value)}
                      ariaLabel="Instance name"
                      invalid={isSubmitted && nameError !== null}
                    />
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={countText}
                      onChange={({ detail }) => setCountText(detail.value)}
                      ariaLabel="Number of instances to create"
                      invalid={isSubmitted && countError !== null}
                    />
                  </SpaceBetween>
                </FormField>
              </SpaceBetween>
              <SpaceBetween size="s">
                <Header
                  variant="h3"
                  description="Automatic snapshots run on a daily schedule to create a backup image of your instance and attached disks. Snapshot storage is billed based on actual disk utilization, not disk size. Successive snapshots are cost-optimized, so you're only charged for data that changed."
                  info={<InfoLink topic={AUTOMATIC_SNAPSHOTS_TITLE} />}
                >
                  {AUTOMATIC_SNAPSHOTS_TITLE}
                </Header>
                <Checkbox
                  checked={automaticSnapshots && !isWindows}
                  disabled={isWindows}
                  description={isWindows ? NO_WINDOWS_AUTO_SNAPSHOTS : undefined}
                  onChange={({ detail }) => setAutomaticSnapshots(detail.checked)}
                >
                  Enable Automatic Snapshots
                </Checkbox>
                {automaticSnapshots && !isWindows && (
                  <SnapshotTimeField value={snapshotTimeOfDay} onChange={setSnapshotTimeOfDay} />
                )}
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <LightsailTagsField
            tags={tags}
            onChange={setTags}
            keyErrors={
              isSubmitted
                ? Object.fromEntries(tagErrors.map((error, index) => [index, error]))
                : undefined
            }
          />
          <AdvancedSettings
            launchScript={launchScript}
            onLaunchScriptChange={setLaunchScript}
            launchScriptError={isSubmitted ? launchScriptError : null}
            keyPairName={keyPairName}
            onKeyPairChange={setKeyPairName}
          />
          {isSubmitted && !effectiveBundleId && (
            <Box color="text-status-error">Choose a size that fits the image.</Box>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
