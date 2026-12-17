import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatEnabled } from '../../../utils/format';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingContainer } from '../components/SettingContainer';
import type { Section, StaticWebsite } from '../s3-types';
import { STATIC_WEBSITE_DESCRIPTION } from './property-descriptions';

const TITLE = 'Static website hosting';
const ENDPOINT_DESCRIPTION =
  'The emulator serves the website here. Your browser may warn about its certificate, and ' +
  'objects have to be public to be shown.';
const JSON_INDENT = 2;

function toItems(website: StaticWebsite | null) {
  const status = { label: 'S3 static website hosting', value: formatEnabled(website !== null) };
  if (!website) return [status];
  const endpoint = {
    label: 'Bucket website endpoint',
    value: (
      <SpaceBetween size="xxs">
        <Box variant="small">{ENDPOINT_DESCRIPTION}</Box>
        <CopyableValue label="Bucket website endpoint" value={website.endpoint}>
          <Link href={website.endpoint} external>
            {website.endpoint}
          </Link>
        </CopyableValue>
      </SpaceBetween>
    ),
  };
  if (website.hostingType === 'redirect') {
    const protocol = website.protocol ? `${website.protocol}://` : '';
    return [
      status,
      { label: 'Hosting type', value: 'Redirect requests for an object' },
      { label: 'Redirects to', value: `${protocol}${website.hostName}` },
      endpoint,
    ];
  }
  return [
    status,
    { label: 'Hosting type', value: 'Bucket hosting' },
    { label: 'Index document', value: website.indexDocument },
    { label: 'Error document', value: website.errorDocument ?? EMPTY_VALUE },
    {
      label: 'Redirection rules',
      value:
        website.redirectionRules.length > 0 ? (
          <Box variant="pre">{JSON.stringify(website.redirectionRules, null, JSON_INDENT)}</Box>
        ) : (
          EMPTY_VALUE
        ),
    },
    endpoint,
  ];
}

interface StaticWebsiteSectionProps {
  bucketName: string;
  section: Section<StaticWebsite | null>;
}

export function StaticWebsiteSection({ bucketName, section }: StaticWebsiteSectionProps) {
  return (
    <SettingContainer
      title={TITLE}
      description={STATIC_WEBSITE_DESCRIPTION}
      section={section}
      actions={
        <EditSettingButton bucketName={bucketName} settingId="website" settingName={TITLE} />
      }
    >
      {(website) => <KeyValuePairs items={toItems(website)} />}
    </SettingContainer>
  );
}
