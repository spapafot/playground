import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { createNotificationDraft, type NotificationErrors } from '../notification-draft';
import { NotificationFields } from '../NotificationFields';
import type { WizardNotification } from './asg-wizard-model';

interface NotificationsStepProps {
  notifications: WizardNotification[];
  errors: NotificationErrors[];
  onChange: (notifications: WizardNotification[]) => void;
}

/** Step 5: SNS topics that hear about the launches and terminations of the group. */
export function NotificationsStep({ notifications, errors, onChange }: NotificationsStepProps) {
  function add(): void {
    const key = Math.max(0, ...notifications.map((notification) => notification.key)) + 1;
    onChange([...notifications, { ...createNotificationDraft(), key }]);
  }

  return (
    <SpaceBetween size="l">
      {notifications.map((notification, index) => (
        <Container
          key={notification.key}
          header={
            <Header
              variant="h2"
              actions={
                <Button
                  ariaLabel={`Remove notification ${index + 1}`}
                  onClick={() => onChange(notifications.filter((item) => item !== notification))}
                >
                  Remove
                </Button>
              }
            >
              Notification {index + 1}
            </Header>
          }
        >
          <NotificationFields
            draft={notification}
            errors={errors[index] ?? {}}
            onChange={(draft) =>
              onChange(
                notifications.map((item) =>
                  item === notification ? { ...draft, key: notification.key } : item,
                ),
              )
            }
          />
        </Container>
      ))}
      <Button onClick={add}>Add notification</Button>
    </SpaceBetween>
  );
}
