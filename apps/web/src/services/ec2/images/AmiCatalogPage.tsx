import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ec2Paths } from '../ec2-paths';
import { AmiCatalogBrowser } from './AmiCatalogBrowser';
import { useAmiProducts } from './images-queries';
import type { ImageSummary } from './images-types';

function TabLabel({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <SpaceBetween size="xxxs">
      <span>{title}</span>
      <Box variant="small" color="text-body-secondary">
        {subtitle}
      </Box>
    </SpaceBetween>
  );
}

export function AmiCatalogPage() {
  const navigate = useNavigate();
  const quickStart = useAmiProducts('public');
  const own = useAmiProducts('self');
  const [selected, setSelected] = useState<ImageSummary | null>(null);
  const imageId = selected?.imageId;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="An AMI is a template that contains the software configuration (operating system, application server, and applications) required to launch your instance. You can select an AMI provided by AWS, our user community, or the AWS Marketplace; or you can select one of your own AMIs."
        >
          AMI Catalog
        </Header>
      }
    >
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!imageId}
                  onClick={() => navigate(ec2Paths.createLaunchTemplate({ imageId }))}
                >
                  Create Template with AMI
                </Button>
                <Button
                  variant="primary"
                  disabled={!imageId}
                  onClick={() => navigate(ec2Paths.launchInstance({ imageId }))}
                >
                  Launch Instance with AMI
                </Button>
              </SpaceBetween>
            }
          >
            AMIs
          </Header>
        }
      >
        <Tabs
          ariaLabel="AMI sources"
          tabs={[
            {
              id: 'quick-start',
              label: (
                <TabLabel
                  title={`Quick Start AMIs (${quickStart.products.length})`}
                  subtitle="Commonly used AMIs"
                />
              ),
              content: (
                <AmiCatalogBrowser
                  products={quickStart.products}
                  loading={quickStart.images.isPending}
                  error={quickStart.images.error}
                  onRetry={() => void quickStart.images.refetch()}
                  selectedImageId={imageId ?? null}
                  onSelect={setSelected}
                  empty={
                    <EmptyState
                      title="No AMIs"
                      description="The emulator has no public AMIs in this Region."
                    />
                  }
                />
              ),
            },
            {
              id: 'my-amis',
              label: (
                <TabLabel title={`My AMIs (${own.products.length})`} subtitle="Created by me" />
              ),
              content: (
                <AmiCatalogBrowser
                  products={own.products}
                  loading={own.images.isPending}
                  error={own.images.error}
                  onRetry={() => void own.images.refetch()}
                  selectedImageId={imageId ?? null}
                  onSelect={setSelected}
                  empty={
                    <EmptyState
                      title="No AMIs"
                      description="You don't own any AMIs in this Region."
                    />
                  }
                />
              ),
            },
          ]}
        />
      </Container>
    </ContentLayout>
  );
}
