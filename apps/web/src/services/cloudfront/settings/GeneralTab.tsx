import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CertificateArn } from '../../../components/CertificateArn';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { HTTP_VERSION_LABELS, orEmpty, PRICE_CLASS_LABELS } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail } from '../cloudfront-types';
import { useLogDeliveries } from '../logging/logging-queries';
import { EditNameModal } from './EditNameModal';

/** On when access logs go to any destination. */
function StandardLogging({ distribution }: { distribution: DistributionDetail }) {
  const { data } = useLogDeliveries(distribution.id);
  if (distribution.legacyLogging.isEnabled || data?.length) return 'On';
  return data ? 'Off' : EMPTY_VALUE;
}

export function GeneralTab({ distribution }: { distribution: DistributionDetail }) {
  const navigate = useNavigate();
  const { settings } = distribution;
  const [isNaming, setIsNaming] = useState(false);
  const openForm = () => navigate(cloudFrontPaths.editSettings(distribution.id));
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" actions={<Button onClick={openForm}>Edit</Button>}>
            Settings
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Name',
              value: (
                <>
                  {orEmpty(distribution.name)}{' '}
                  <Button
                    variant="inline-icon"
                    iconName="edit"
                    ariaLabel="Edit name"
                    onClick={() => setIsNaming(true)}
                  />
                </>
              ),
            },
            { label: 'Description', value: orEmpty(settings.description) },
            {
              label: 'Price class',
              value: PRICE_CLASS_LABELS[settings.priceClass] ?? settings.priceClass,
            },
            {
              label: 'Supported HTTP versions',
              value: HTTP_VERSION_LABELS[settings.httpVersion] ?? settings.httpVersion,
            },
            { label: 'Standard logging', value: <StandardLogging distribution={distribution} /> },
            {
              label: 'Cookie logging',
              value: distribution.legacyLogging.includesCookies ? 'On' : 'Off',
            },
            { label: 'Default root object', value: orEmpty(settings.defaultRootObject) },
            { label: 'IPv6', value: settings.isIpv6Enabled ? 'On' : 'Off' },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Domains and certificate" />}
            actions={
              <Button ariaLabel="Manage domains and certificate" onClick={openForm}>
                Manage
              </Button>
            }
          >
            Domains and certificate
          </Header>
        }
      >
        {settings.aliases.length === 0 && settings.certificateArn === null ? (
          <Box textAlign="center">
            <EmptyState
              title="No domains"
              description="This distribution serves content only from its CloudFront domain name."
            />
          </Box>
        ) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Alternate domain names', value: orEmpty(settings.aliases.join(', ')) },
              {
                label: 'Custom SSL certificate',
                value: (
                  <CertificateArn arn={settings.certificateArn} label="Custom SSL certificate" />
                ),
              },
              { label: 'Security policy', value: orEmpty(settings.minimumProtocolVersion) },
            ]}
          />
        )}
      </Container>
      {isNaming && (
        <EditNameModal distribution={distribution} onDismiss={() => setIsNaming(false)} />
      )}
    </SpaceBetween>
  );
}
