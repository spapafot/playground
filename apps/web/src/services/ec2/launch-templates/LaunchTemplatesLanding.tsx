import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { ec2Paths } from '../ec2-paths';
import './launch-templates-landing.css';

// Public AWS documentation pages, as the captured landing page links them
const AUTO_SCALING_TEMPLATES_DOCS =
  'https://docs.aws.amazon.com/autoscaling/ec2/userguide/launch-templates.html';
const LAUNCH_TEMPLATES_DOCS =
  'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-launch-templates.html';
const LAUNCH_TEMPLATE_PERMISSIONS_DOCS =
  'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/permissions-for-launch-templates.html';
const CREATE_LAUNCH_TEMPLATE_API_DOCS =
  'https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_CreateLaunchTemplate.html';

/** The captured columns: text from the third column, a side column on the right. */
const MAIN_COLUMN: GridProps.ElementDefinition = {
  colspan: { default: 12, s: 8, m: 6 },
  offset: { default: 0, m: 2 },
};
const SIDE_COLUMN: GridProps.ElementDefinition = { colspan: { default: 12, s: 4, m: 3 } };

const BENEFITS = [
  {
    title: 'Streamline provisioning',
    text: 'Minimize steps to provision instances. With EC2 Auto Scaling, updates to a launch template can be automatically passed to an Auto Scaling group.',
    href: AUTO_SCALING_TEMPLATES_DOCS,
  },
  {
    title: 'Simplify permissions',
    text: 'Create shorter, easier to manage IAM policies.',
    href: LAUNCH_TEMPLATE_PERMISSIONS_DOCS,
  },
  {
    title: 'Governance',
    text: 'Ensure best practices are used across your organization.',
    href: LAUNCH_TEMPLATES_DOCS,
  },
];

/** The console's landing page for an account without launch templates. */
export function LaunchTemplatesLanding() {
  const navigate = useNavigate();
  return (
    <ContentLayout
      headerVariant="high-contrast"
      disableOverlap
      header={
        <Box padding={{ vertical: 'xxl' }}>
          <Grid gridDefinition={[MAIN_COLUMN]}>
            <SpaceBetween size="m">
              <Box color="inherit" fontWeight="light">
                Compute
              </Box>
              <div>
                <Box
                  variant="h1"
                  fontSize="display-l"
                  fontWeight="heavy"
                  color="inherit"
                  padding="n"
                >
                  EC2 launch templates
                </Box>
                <Box fontSize="display-l" fontWeight="light" color="inherit">
                  Streamline, simplify and standardize instance launches
                </Box>
              </div>
              <Box variant="p" color="inherit" fontWeight="light">
                Use launch templates to automate instance launches, simplify permission policies,
                and enforce best practices across your organization. Save launch parameters in a
                template that can be used for on-demand launches and with managed services,
                including EC2 Auto Scaling and EC2 Fleet. Easily update your launch parameters by
                creating a new launch template version.
              </Box>
            </SpaceBetween>
          </Grid>
        </Box>
      }
    >
      <Box margin={{ top: 'xxxl' }}>
        <Grid gridDefinition={[MAIN_COLUMN, SIDE_COLUMN]}>
          <SpaceBetween size="m">
            <Box variant="h1" tagOverride="h2">
              Benefits and features
            </Box>
            <Container>
              <ColumnLayout columns={2} variant="text-grid">
                {BENEFITS.map((benefit) => (
                  <div key={benefit.title}>
                    <Box variant="h3" padding={{ top: 'n' }}>
                      {benefit.title}
                    </Box>
                    <Box variant="p">
                      {benefit.text}{' '}
                      <Link variant="primary" external href={benefit.href}>
                        Learn more
                      </Link>
                    </Box>
                  </div>
                ))}
              </ColumnLayout>
            </Container>
          </SpaceBetween>
          <div className="playground-launch-templates-landing-side">
            <SpaceBetween size="xxl">
              <Container header={<Header variant="h2">New launch template</Header>}>
                <Button variant="primary" onClick={() => navigate(ec2Paths.createLaunchTemplate())}>
                  Create launch template
                </Button>
              </Container>
              <Container header={<Header variant="h2">Documentation</Header>}>
                <SpaceBetween size="s">
                  <Link variant="primary" external href={LAUNCH_TEMPLATES_DOCS}>
                    Documentation
                  </Link>
                  <Link variant="primary" external href={CREATE_LAUNCH_TEMPLATE_API_DOCS}>
                    API reference
                  </Link>
                </SpaceBetween>
              </Container>
            </SpaceBetween>
          </div>
        </Grid>
      </Box>
    </ContentLayout>
  );
}
