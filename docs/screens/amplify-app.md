# AWS Amplify Hosting: app pages (area spec)

The pages of one app: Overview, a branch's Deployments page, General settings with its edit page and the Delete app dialog, and Branch settings. `amplify.md` holds the shared chrome (Amplify header, breadcrumbs, the app navbar and the branch nav), the design system, the routes table and the emulator probe. Labels are verbatim from the saved console pages (2026-12-08) unless marked "(convention)". Values of the captured app are placeholders: `<app name>`, `<app id>`, `<branch name>`, `<site URL>` (the branch's `https://<branch name>.<app id>.amplifyapp.com` URL), `<arn>`.

**Built without a capture** (convention-based sections below):

- The "Add branch" dialog (Overview "Add branch", Branch settings "Add branch", Overview step 3 "Connect a new branch").
- The "Deploy updates" dialog (branch card on Overview).
- The deployment "Download" menu (Deployments page).
- The branch "Actions" menu on Branch settings: Edit and Delete, with their dialogs.
- The service role page (`/amplify/apps/:appId/general/service-role`).
- Branch and deployment statuses other than "Deployed", and a completed "Get to production" step.

**Left out on purpose:**

- The "Deployed backend resources" tab on the Deployments page (Amplify Gen 2 backend).
- The Delete app dialog's backend alert (see "Delete app dialog").

**Dates:** relative times ("16 minutes ago", "0 minutes ago") on cards; "M/D/YYYY, h:mm AM/PM" (for example "12/8/2026, 9:21 PM" style) in local time on the Deployments page; "M/D/YYYY, h:mm:ss AM/PM" on General settings; log lines carry an ISO time in UTC (`YYYY-MM-DDTHH:mm:ss`).

## Overview (capture 10)

- Console `/amplify/apps/<appId>/overview`, Playground `/amplify/apps/:appId/overview`. Document title "App Overview | Amplify | <region>". Crumbs "All apps" > "<app name>: Overview". Active nav item "Overview".
- **Header:** h1 `<app name>`; under it secondary text "App ID:" and a code chip with `<app id>` and a copy icon button (title "Copy to clipboard"). On the right: "Visit deployed URL" (primary, external icon, aria "(opens in a new tab)"), opening the production branch's `<site URL>`. Disabled when no branch has a successful deployment (convention).
- **"Get to production"** (`amplify-card--outlined`): an expander with a triangle (expanded) and the title "Get to production"; a small badge on the right "0 of 3 steps complete". Three steps in three columns, each with a number in a circle, a bold heading, a line of text and an outline link button:
  1. "Add a custom domain", "Use your own custom domain with free HTTPS to provide a secure, friendly URL for your app.", "Add custom domain" (to Custom domains).
  2. "Enable firewall protections", "Web traffic restrictions for Amplify Hosting are offered by AWS Web Application Firewall (WAF).", "Enable firewall" (to Firewall).
  3. "Connect new branches", "Connect another branch from your Git repository to set up multiple environments.", "Connect a new branch" (the console goes to Branch settings; Playground opens the "Add branch" dialog, convention).
  - A step counts as complete (convention) when the app has a custom domain, a firewall, or more than one branch; its number turns into a green check and the badge counts it ("1 of 3 steps complete").
- **"Branches"** (h2) with a count badge, a wide search field ("Search...", filters by branch name, convention), and "Add branch" (normal, plus icon) on the right.
- **Branch cards** (`amplify-deployment-card`, full width, one per branch). The card is clickable (aria label "View branch") and opens the branch's Deployments page:
  - Title: `<branch name>` (link). Status under it: "Deployed" (green, check icon).
  - On the right: "Deploy updates" (normal) and, for the production branch, a star icon with "Production branch".
  - Label-value pairs: "Domain" (`<site URL>`, external link, opens in a new tab) and "Last deployment" (relative time).
- **Statuses (convention, from the latest job):** `PENDING`, `PROVISIONING`, `RUNNING` "Deploying" (`amplify-status--info`, spinner); `SUCCEED` "Deployed" (success); `FAILED` "Failed" (`amplify-status--error`); `CANCELLING` / `CANCELLED` "Cancelled". A branch with no job shows no status and "Last deployment" "-". The page polls every 2 seconds while a job is in progress (convention).
- **Not found (convention):** "App not found", "The app <app id> does not exist in this Region.", "View all apps".

### Add branch dialog (built without a capture)

- `amplify-dialog` "Add branch" with the close icon button ("Dismiss dialog").
- "Branch name": text input, required ("Required"); the API's message shows under it for a taken name.
- Footer "Cancel", "Add branch" (primary). `CreateBranch`; the new card appears on Overview with no status. A manual deploy app deploys it with "Deploy updates".
- The console's Branch settings "Add branch" link (`.../add-branch`) opens this dialog in Playground.

### Deploy updates dialog (built without a capture)

- `amplify-dialog` "Deploy updates" with the close icon button. Text "Deploy a new build output to <branch name>." (convention).
- The "Method" cards and fields of Start a manual deployment (`amplify-create.md`): "Drag and drop" with the drop zone and "Choose .zip folder", "Amazon S3" with "S3 location of objects to host" and "Browse S3", "Any URL" with "Resource URL". No info alert, to keep the dialog short.
- Footer "Cancel", "Save and deploy" (primary, disabled until a source is set). Runs the same `CreateDeployment` / `StartDeployment` calls, then opens the branch's Deployments page.
- Shown for apps without a repository. For a repository app the button is left out unless the emulator runs Git builds (`amplify.md`).

## Branch Deployments (capture 11)

- Console `/amplify/apps/<appId>/branches/<branch>/deployments`, Playground `/amplify/apps/:appId/branches/:branch/deployments`. Document title "Deployments | Amplify | <region>". Crumbs "All apps" > `<app name>` > "<branch name>: Deployments". The navbar is the branch nav (title `<branch name>`, one item "Deployments", active; `amplify.md`).
- h1 "Deployments".
- **Deployment card** (`amplify-deployment-card`, success variant), showing the selected job (the newest by default; a visually hidden status line "Deployment card updated showing deployment 1"):
  - h2 "Deployment 1" ("Deployment <job id>"), status "Deployed" under it.
  - "Download" (normal, download icon) on the right: a menu (see below).
  - Five label-value columns: "Started at" (local date time), "Build duration" ("2 seconds"), "Domain" (`<site URL>`, external link), "Repository" (`<app name>:<branch name>` for a manual deploy app), "Last commit" ("-").
  - **Log** (`amplify-log-output`, an accordion inside the card): one item per job step. Captured: "Deploy" with a green status chip "2 seconds" (check icon) on the right, expanded. The content is a grey log box with a line-number gutter (0, 1, 2, 3) and monospace lines:
    - "<time> [INFO]: Beginning deployment for application <app id>, branch:<branch name>, buildId 0000000001"
    - "<time> [INFO]: Message ID: <uuid>"
    - "<time> [INFO]: Deployment complete"
    - an empty last line.
  - Playground shows the step log the emulator returns (`GetJob` step `logUrl`), or the job's steps and statuses as lines when no log is available (convention, `amplify.md`).
- **Tabs** (`amplify-tabs`): "Deployment history" (active) and "Deployed backend resources" (left out; with one tab left Playground still shows the tab bar, convention).
- **"Deployment history"** panel: h2 "Deployment history" with a count badge (aria label "Deployments count 1"), a wide search field ("Search...").
- **Table** (look `tanstack`): a radio column (aria label "Select deployment <n>", the shown job is checked and its row tinted purple), then "Name", "Status", "Build duration", "Commit message", "Started at"; every header has a sort button (triangle) and a column resizer.
  - Row: "Deployment 1", "Deployed" (status with icon), "2 seconds", "-", local date time. Choosing a row shows that job in the card.
  - Footer: "Rows per page" select (5, 10, 15, 20, 25, 30, 50, 100; default 15) and the pager (previous, page number "1" in a dark circle, next).
- Polls every 2 seconds while the shown job is in progress (convention).

### Download menu (built without a capture)

- "Download" opens a small menu (convention): "Download logs" (the shown job's log as a `.txt` file named `<app id>-<branch name>-<job id>.txt`) and "Download artifacts" (only when the emulator returns an artifact URL, `GetArtifactUrl`).

## General settings (capture 12)

- Console `/amplify/apps/<appId>/general`, Playground `/amplify/apps/:appId/general`. Document title "General Settings | Amplify | <region>". Crumbs "All apps" > `<app name>` > "App settings: General settings". Active nav item "App settings" > "General settings".
- h1 "General settings".
- **App card** (`amplify-card--elevated`): h2 `<app name>`, "Edit" (normal, pencil icon) on the right, to Edit general settings. Label-value pairs in two columns, filled row by row:
  - "App name" | "Platform" ("WEB")
  - "Production branch URL" (`<site URL>`, external link) | "App ARN" (`<arn>`, plain text)
  - "Created at" | "Framework" ("-")
  - "Updated at"
- **Delete card** (`amplify-card--elevated`): h2 "Delete app", "Delete app" on the right (red outline button with a trash icon, `amplify-button--outlined--error`), text "Once an app is deleted it cannot be recovered."

### Delete app dialog (capture 33)

- `amplify-dialog` over General settings. Title h2 "Delete this app?", close icon button ("Dismiss dialog").
- Label "To confirm this deletion type "delete" in the field", text input placeholder "delete".
- Info alert (captured): bold heading "If this app has deployed backend resources, they will also get deleted." and "Please monitor the status of deletion in the CloudFormation console". Left out: Playground apps have no backend resources.
- Footer (divider): "Cancel" (normal), "Delete app" (`amplify-button--destructive`, disabled until the field reads "delete").
- On success: All apps with the toast "Successfully deleted <app name>." (`amplify-create.md`, capture 34). Errors show in a red alert inside the dialog (convention).

## Edit general settings (capture 13)

- Console `/amplify/apps/<appId>/general/edit`, Playground `/amplify/apps/:appId/general/edit`. Document title "Edit General Settings | Amplify | <region>". Crumbs "All apps" > `<app name>` > "App settings: General settings" (link) > "Edit general settings". Active nav item "General settings".
- h1 "Edit general settings".
- "App name": full-width text input, prefilled. Required, 1 to 255 characters (convention).
- Secondary text "Looking for Service role settings?" and the link "Edit Service role" under it (console `.../iam-roles`; Playground the service role page).
- Secondary text "Looking for branch or repo settings?" and the link "Edit repository settings" (console `.../repository`; Playground the repository settings page, `amplify-create.md`).
- Footer (divider): "Cancel" (normal, back to General settings), "Save" (primary). `UpdateApp` `name`; then General settings with the toast "Successfully updated <app name>." (convention).

## Service role page (built without a capture)

- Route `/amplify/apps/:appId/general/service-role`. Document title "Edit Service Role | Amplify | <region>"; crumbs "All apps" > `<app name>` > "App settings: General settings" > "Edit service role"; active nav item "General settings" (convention).
- h1 "Edit service role", secondary text "The IAM role Amplify uses to access other services for this app." (convention).
- "Service role": select of the roles in Playground's IAM module (role names), plus "No service role" first; the current `iamServiceRoleArn` chosen.
- Footer "Cancel", "Save" (primary). `UpdateApp` `iamServiceRoleArn` (empty to remove); toast "Successfully updated <app name>." on General settings.

## Branch settings (capture 14)

- Console `/amplify/apps/<appId>/repository`, Playground `/amplify/apps/:appId/repository`. Document title "Branch Settings | Amplify | <region>". Crumbs "All apps" > `<app name>` > "App settings: Branch settings". Active nav item "App settings" > "Branch settings".
- h1 "Branch settings".
- h2 "Branches" with, on the right, "Actions" (normal button with a chevron, a menu; disabled until a row is chosen) and "Add branch" (outline link button; Playground opens the Add branch dialog).
- **Table** (look `tanstack`, no search): "Branch" (each cell a radio with the branch name as its label, radio group "Branch name", single selection), "URL Prefix", "Skew protection" (the header ends with an external "info" link to the skew protection docs). Sort buttons and resizers as on Deployments.
  - Row: `<branch name>`, `<branch name>` (the branch's display name), "Disabled" ("Enabled" when on).
  - Footer: "Rows per page" (default 15) and the pager.

### Actions menu (built without a capture)

- Items "Edit" and "Delete" (convention).
- **Edit:** `amplify-dialog` "Edit branch" with "Branch" (read-only text input), "URL Prefix" (text input, the display name), and a switch "Skew protection" labelled "Enabled" / "Disabled". Footer "Cancel", "Save" (primary). `UpdateBranch` (`displayName`, `enableSkewProtection`); toast "Successfully updated <branch name>." Which fields the emulator stores is in `amplify.md`.
- **Delete:** `amplify-dialog` "Delete this branch?" with "To confirm this deletion type "delete" in the field" (placeholder "delete"), footer "Cancel", "Delete branch" (destructive, disabled until "delete"). `DeleteBranch`; toast "Successfully deleted <branch name>." The production branch can be deleted too; the app's production branch then shows "-" on All apps (convention).

## Playground notes (as built)

What the built pages do where the sections above leave room, and where they differ from the saved console pages.

- **Production branch:** the emulator never reports `productionBranch`, so the Overview marks (with a star) the branch whose stage is PRODUCTION, otherwise the oldest branch.
- **Get to production** counts three steps: a custom domain (from the domains list; a failed request counts as none), a firewall (`wafConfiguration`) and a second branch, shown as "<n> of 3 steps complete".
- **Visit deployed URL** opens the branch's site on its own loopback host (`http://<display name>.<app id>.localhost:<port>/`); it is hidden for a branch whose display name cannot be a host name.
- **Deploy updates** is shown only on apps without a repository. The dialog offers the three methods of the manual deployment page; "Save and deploy" opens the branch's Deployments page. When the emulator refuses with "The last job(deployment) ... was not finished", the dialog offers "Stop unfinished deployments" and then reports "Stopped deployment <ids>.".
- **Add branch:** the console's "Connect a new branch" leads to Branch settings; Playground opens an Add branch dialog there and on the Overview. Its success toast "Successfully added <branch>." is a convention.
- **Deployments:** "Stop deployment" on an unfinished job; the page polls every 2 s while a job is unfinished. The Download menu saves the logs as `<app id>-<branch>-<job id>.txt`; "Download artifacts" shows "Download artifacts is not supported by the emulator (ListArtifacts)." because ListArtifacts is a stub. The log accordion has a section only for steps with log lines. Relative times count whole minutes ("0 minutes ago").
