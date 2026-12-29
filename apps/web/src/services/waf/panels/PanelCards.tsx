import ActionCard from '@cloudscape-design/components/action-card';
import Icon, { type IconProps } from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

export interface PanelCard {
  title: string;
  description: string;
  icon: IconProps.Name;
  href: string;
}

/** The ways from the start panel of a web ACL or rule group to its other panels and pages. */
export function PanelCards({ cards }: { cards: readonly PanelCard[] }) {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="s">
      {cards.map(({ title, description, icon, href }) => (
        <ActionCard
          key={title}
          header={title}
          description={description}
          icon={<Icon name={icon} size="medium" />}
          iconVerticalAlignment="center"
          href={href}
          onFollow={(event) => {
            event.preventDefault();
            navigate(href);
          }}
        />
      ))}
    </SpaceBetween>
  );
}
