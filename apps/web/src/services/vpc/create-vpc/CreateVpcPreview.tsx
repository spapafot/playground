import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useMemo, useState } from 'react';

import { previewResourceMapModel } from '../components/resource-map/preview-model';
import { ResourceMap } from '../components/resource-map/ResourceMap';
import { planVpcAndMore, type VpcAndMoreLayout } from './vpc-and-more-plan';

interface CreateVpcPreviewProps {
  layout: VpcAndMoreLayout;
  vpcCidrBlock: string;
}

/** The "VPC and more" Preview: the resource map of what Create VPC will create. */
export function CreateVpcPreview({ layout, vpcCidrBlock }: CreateVpcPreviewProps) {
  const [showDetails, setShowDetails] = useState(false);
  const model = useMemo(
    () => previewResourceMapModel(planVpcAndMore(layout), vpcCidrBlock),
    [layout, vpcCidrBlock],
  );
  return (
    <Container header={<Header variant="h2">Preview</Header>}>
      <ResourceMap
        model={model}
        variant="preview"
        showDetails={showDetails}
        onShowDetailsChange={setShowDetails}
      />
    </Container>
  );
}
