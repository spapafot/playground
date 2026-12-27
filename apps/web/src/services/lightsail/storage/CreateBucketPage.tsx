import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useHealth } from '../../../api/queries';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { LocationSection } from '../components/LocationSection';
import { formatPrice, formatStorage, formatTransfer } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useBucketBundles } from '../lightsail-queries';
import type { BucketBundle } from '../lightsail-types';
import { bucketNameError, randomBucketName } from './storage-format';
import { useBuckets, useCreateBucket } from './storage-queries';
import { useSubmitOnce } from '../components/use-submit-once';

const TITLE = 'Create a new bucket';
const PLAN_TITLE = 'Choose your storage plan';
const DEFAULT_EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';

function sortedBundles(bundles: readonly BucketBundle[]): BucketBundle[] {
  return bundles
    .filter((bundle) => bundle.isActive)
    .sort((first, second) => first.price - second.price);
}

/** The console writes the summary price with a space: "$ 1 USD". */
function summaryPrice(price: number): string {
  return formatPrice(price).replace('$', '$ ');
}

function PlanDetails({ bundle }: { bundle: BucketBundle }) {
  return (
    <SpaceBetween size="xxs">
      <Box variant="span" fontWeight="bold">
        {formatPrice(bundle.price)} USD
      </Box>
      <Box variant="small" display="block">
        per month
      </Box>
      <Box variant="small" display="block">
        {`Storage ${formatStorage(bundle.storagePerMonthInGb)}`}
      </Box>
      <Box variant="small" display="block">
        {`Transfer ${formatTransfer(bundle.transferPerMonthInGb)}`}
      </Box>
    </SpaceBetween>
  );
}

/** "Create a new bucket" (captured; the console's older library becomes Cloudscape). */
export function CreateBucketPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-bucket');
  const bundles = useBucketBundles();
  const buckets = useBuckets();
  const health = useHealth();
  const createBucket = useCreateBucket();
  const submitOnce = useSubmitOnce(createBucket);
  const [bucketName, setBucketName] = useState(() => randomBucketName());
  const [selectedBundleId, setSelectedBundleId] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);

  const plans = sortedBundles(bundles.data ?? []);
  const bundleId = selectedBundleId ?? plans[0]?.bundleId ?? null;
  const bundle = plans.find((plan) => plan.bundleId === bundleId);
  const existingNames = (buckets.data ?? []).map((bucket) => bucket.name);
  const nameError = isSubmitted ? bucketNameError(bucketName, existingNames) : null;
  const endpoint = health.data?.endpoint ?? DEFAULT_EMULATOR_ENDPOINT;

  function submit(): void {
    setSubmitted(true);
    if (bucketNameError(bucketName, existingNames) || !bundleId) return;
    submitOnce(
      { bucketName, bundleId, tags: [] },
      {
        onSuccess: (bucket) => {
          flash.reportSuccess(`Created the bucket ${bucket.name}.`);
          navigate(lightsailPaths.bucket(bucket.name));
        },
        onError: (error) => flash.reportFailure(error, `Failed to create bucket ${bucketName}`),
      },
    );
  }

  function renderContent() {
    if (bundles.error) {
      return (
        <ResourceErrorAlert
          error={bundles.error}
          resourceLabel="the bucket plans"
          onRetry={() => void bundles.refetch()}
        />
      );
    }
    if (!bundles.data) return <LoadingState text="Loading bucket plans" />;

    return (
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createBucket.isPending} onClick={submit}>
              Create bucket
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection title="Bucket location" resourceLabel="bucket" />
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={PLAN_TITLE} />}
                description="Choose how much storage space and network transfer your bucket needs each month. You can change this at any time after you create your bucket. You will incur an overage charge if your bucket goes over its storage space or network transfer quota."
              >
                {PLAN_TITLE}
              </Header>
            }
          >
            <Tiles
              ariaLabel="Storage plan"
              value={bundleId}
              onChange={({ detail }) => setSelectedBundleId(detail.value)}
              columns={3}
              items={plans.map((plan) => ({
                value: plan.bundleId,
                label: formatStorage(plan.storagePerMonthInGb),
                description: <PlanDetails bundle={plan} />,
              }))}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The name of your bucket must be unique across all of Amazon Lightsail and Amazon S3. It must also be lower-case, and DNS-compliant."
              >
                Identify your bucket
              </Header>
            }
          >
            <SpaceBetween size="m">
              <FormField
                label="Bucket name"
                constraintText="3 to 54 characters: lower-case letters, numbers and hyphens, starting and ending with a letter or number."
                errorText={nameError}
              >
                <Input
                  value={bucketName}
                  placeholder="Bucket-1"
                  onChange={({ detail }) => setBucketName(detail.value)}
                />
              </FormField>
              <SpaceBetween size="xxs">
                <Box variant="p">The emulator will serve your bucket at:</Box>
                <Box variant="code">{`${endpoint}/${bucketName}`}</Box>
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Summary</Header>}>
            {bundle ? (
              <SpaceBetween size="s">
                <Box variant="p">
                  Your bucket will cost <strong>{summaryPrice(bundle.price)} USD</strong> per month.
                </Box>
                <Box variant="h3">Configuration</Box>
                <StatusIndicator type="success">
                  {`${formatStorage(bundle.storagePerMonthInGb)} storage`}
                </StatusIndicator>
                <StatusIndicator type="success">
                  {`${formatTransfer(bundle.transferPerMonthInGb)} data transfer`}
                </StatusIndicator>
              </SpaceBetween>
            ) : (
              <Box variant="p">Choose a storage plan.</Box>
            )}
          </Container>
        </SpaceBetween>
      </Form>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Create a bucket to store and retrieve data, at any time, from anywhere on the internet. You can upload files to your bucket, which are then stored as objects."
        >
          {TITLE}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
