import type { AmplifyContext } from './amplify-context.js';
import { deleteApp } from './amplify-service.js';
import { removeFirewall } from './hosting/firewall-service.js';
import { deleteNotificationTopics } from './hosting/notifications-service.js';

/**
 * Delete app. Build notifications and the firewall are Playground's own SNS topics and web ACL
 * for the app, so they go with it, as they do in the console, unless somebody uses them for more.
 * Alarms and their topics stay: they are CloudWatch and SNS resources the user can still see there. A failed clean-up does not
 * stop the delete; DeleteApp's own error (a missing app, for example) is the one reported.
 */
export async function deleteAppWithResources(
  context: AmplifyContext,
  appId: string,
): Promise<void> {
  await Promise.allSettled([
    removeFirewall(context, appId),
    deleteNotificationTopics(context, appId),
  ]);
  await deleteApp(context, appId);
}
