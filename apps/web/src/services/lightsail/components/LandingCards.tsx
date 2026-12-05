import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useFollowLink } from '../../../components/RouterLink';

export interface LandingCard {
  title: string;
  description: string;
  createText: string;
  createHref: string;
}

interface LandingCardsProps {
  heading: string;
  description: string;
  cards: readonly LandingCard[];
}

/**
 * The Storage, Networking and Domains & DNS landing: an h2 with an intro, then one card per
 * resource type ending with its primary "Create ..." button on the right, as captured (the
 * console's "Learn more" links and resource icons are left out).
 */
export function LandingCards({ heading, description, cards }: LandingCardsProps) {
  const followLink = useFollowLink();
  return (
    <SpaceBetween size="l">
      <Header variant="h2" description={description}>
        {heading}
      </Header>
      <ColumnLayout columns={Math.min(cards.length, 3)}>
        {cards.map((card) => (
          <Container key={card.title} header={<Header variant="h3">{card.title}</Header>}>
            <SpaceBetween size="s">
              <Box variant="p">{card.description}</Box>
              <Box float="right">
                <Button variant="primary" href={card.createHref} onFollow={followLink}>
                  {card.createText}
                </Button>
              </Box>
            </SpaceBetween>
          </Container>
        ))}
      </ColumnLayout>
    </SpaceBetween>
  );
}
