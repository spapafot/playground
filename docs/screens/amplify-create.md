# AWS Amplify Hosting: All apps and Create app (area spec)

The entry area of the Amplify console: the All apps page (landing and populated), Create app step 1 (source provider), the manual deployment page with its three methods and the S3 picker, and the Git step "Add repository and branch". `amplify.md` holds the shared chrome (Amplify header, breadcrumbs, the app navbar), the design system, the routes table and the emulator probe. Labels are verbatim from the saved console pages (2026-12-08) unless marked "(convention)". Values of the captured app are placeholders: `<app name>`, `<app id>`, `<branch name>`, `<bucket name>`, `<file name>`.

**Built without a capture** (convention-based sections below):

- Git create step 3 "App settings" (`/amplify/create/app-settings`).
- Git create step 4 "Review" (`/amplify/create/review`).
- The repository settings page (`/amplify/apps/:appId/general/repository`).
- The fields under "Enter repository URL" on the Git step (only the radio was captured).
- The S3 picker below the bucket list (prefixes and objects inside a bucket).
- The All apps table view (the toggle was captured, the table was not).

**Left out on purpose:**

- Landing page: the YouTube iframe under "See how it works" and the framework logo grid under "Works with the frameworks you know" (with their headings), the decorative background art, and every framework or provider logo.
- "Manage sandboxes" on All apps (Amplify Gen 2).
- Provider sign-in: the Git step takes a repository URL only. "Select from list", its repository combobox and the "Refresh" button are left out.
- The S3 picker's warning "The S3 bucket is not in current region.".

## All apps, landing (captures 01 and 34)

- Console `/amplify/apps`, Playground `/amplify/apps`. Document title "All Apps | Amplify | <region>". No breadcrumbs (the header shows the product name) and no app navbar.
- Shown when the account has no apps. Capture 34 is the same page right after a delete.
- **Hero** (centered, large): h1 "Ship fullstack apps fast", text "AWS Amplify is everything you need to build and deploy web and mobile apps. Easy to start, easy to scale."; buttons side by side: "Deploy an app" (primary) and "Start with a template" (normal).
  - "Deploy an app" opens Create app step 1.
  - "Start with a template" opens Create app step 1 with "Start with a template" expanded (convention).
- **"Develop faster"** (h2): "Automatically provision cloud resources for your apps simply by writing TypeScript application code. Use per-developer cloud sandboxes to test your code changes."; a toggle button group (small) "Backend code" (pressed by default) / "Frontend code"; then read-only `amplify-code-editor` cards with the file name in the header: "Backend code" shows `amplify/data/resource.ts`, "Frontend code" shows `src/App.tsx`. The code text is the console's sample, copied from the saved console page.
- **"Ship with confidence"** (h2, kept as text only, its diagram is left out): "Easily spin up new environments by connecting branches from Git. Pull request previews allow team members to test changes and merge to production with confidence. At deployment, managed CI/CD pipelines with full-stack branching require zero configuration."
- **"Extend without limits"** (h2): "Amplify is built on top of the AWS CDK, so you can add, extend, and customize any AWS service. Simply author CDK code inline in your project. Scale as you grow with flexible infrastructure that adapts as your requirements evolve." with a read-only `amplify/backend.ts` code card.
- **"How to get started"** (h2), two `amplify-card--elevated` cards side by side, each with an icon, an h3, a line and a button:
  - "Build your first app now", "Deploy your frontend by connecting your Git repository.", "Create new app" (normal) to Create app step 1.
  - "View the Amplify Docs", "Learn more about Amplify by reading the feature documentation.", "Read Docs" (outline link button, external to the Amplify docs, opens in a new tab).
- **Toast after Delete app (capture 34):** Mantine notification at the bottom right, green border, green check icon, close button (aria label "Close notification"). Text, verbatim: "Successfully deleted <app name>. Backend resources for all branches successfully queued for deletion."

## All apps, populated (capture 32)

- Same route and title. Shown when at least one app exists.
- **Header row** (one line): h1 "All apps" with a count badge (`amplify-badge--large`, the number of apps), a wide search field (placeholder "Search...", hidden label "Search", search icon), the view toggle (two icon toggle buttons, aria labels "Switch to cards view" (pressed) and "Switch to table view"), "Manage sandboxes" (left out), "Create new app" (primary, to Create app step 1).
- Search filters the cards by app name (convention).
- **Cards view:** `amplify-deployment-card` cards, two per row (each card half the content width). The whole card is clickable (aria label "View app") and opens the app Overview. Per card:
  - Title: the app name (link).
  - Status under it: "Deployed" (`amplify-status--success`, green with a check icon). Other statuses follow the branch statuses in `amplify-app.md` (convention).
  - A cloud icon at the top right (purpose not settled from the capture).
  - Three label-value pairs in a row: "Prod branch" (`<branch name>`), "Last update" (relative, "16 minutes ago" style), "Firewall protections" ("Not enabled"; "Enabled" when a web ACL is associated, convention).
- **Table view (convention, not captured):** Playground shows the cards view only and leaves the toggle out.
- With a search that matches nothing: the text "No apps match your search." (convention).

## Create app step 1: Choose source code provider (captures 02 and 03)

- Console and Playground `/amplify/create/add-repo`. Document title "Create app: Step 1 - Choose source code provider | Amplify | <region>". Crumbs "All apps" > "Create new app". No app navbar.
- **Layout:** two columns. Left: a white panel with the Mantine stepper (vertical, nav aria label "Steps"): "1 Choose source code provider" (current), "2 Add repository and branch", "3 App settings", "4 Review". Right: the form on the grey page background.
- h1 "Start building with Amplify", text "Amplify provides a fully-managed web hosting experience and a backend building service to build fullstack apps. If you need a starter project, please visit the docs." where "docs" is an external link (Amplify quickstart docs).
- h2 "Deploy your app" (four framework logos after it in the console: left out).
- Bold line "To deploy an app from a Git provider, select one of the options below:", then four `amplify-selectable-card` radio cards in one row (radio name `providerType`, hidden legend "Choose a source code provider"): "GitHub", "BitBucket", "CodeCommit", "GitLab". Provider logos left out (names only, or a generic glyph).
- "Amplify requires read-only access to your repository."
- Bold line "To manually deploy an app from Amazon S3 or a Zip file, select "Deploy without Git"", then one selectable card "Deploy without Git" (rocket icon; same radio group; hidden legend "Deploy without Git"), about a quarter of the row wide.
- **"Start with a template"**: an expander (triangle, collapsed in 02, expanded in 03; logos after the title left out). Expanded: "Select a template to create a repository in your GitHub account. Then return to this page, and select GitHub above to proceed." and four `amplify-card--elevated` cards in one row, each an external link (opens in a new tab) to an aws-samples template repository: "Next.js (App router)", "Vue", "Angular", "Vite".
- **Footer** (under a divider, right-aligned): "Cancel" (link button, back to All apps), "Previous" (disabled), "Next" (primary, disabled until a card is chosen).
- **Next:** a Git provider goes to step 2 (no sign-in, see "Left out"); "Deploy without Git" goes to the manual deployment page.

## Start a manual deployment (captures 04, 05, 06, 07, 09)

- Console and Playground `/amplify/create/manual-deploy/configure`. Document title "Create app: Start a manual deployment | Amplify | <region>". Crumbs "All apps" > "Create new app".
- **Stepper** (left panel): "Choose create method" (done: green check, green label) and "2 Start a manual deployment" (current). Two steps only on this path.
- h1 "Start a manual deployment", text "Manually upload objects to deploy your app. You can choose to drag and drop the artifacts directly, pull a zip from an existing S3 bucket or any other URL."
- **Names**, two equal columns: "App name" (text input, prefilled with "app" and four random digits) and "Branch name" (text input, prefilled "staging"). Validation (convention): both required ("Required"); app name 1 to 255 characters; branch name 1 to 255 characters without spaces.
- h2 **"Method"**: three selectable cards in one row (radio name `selectedManualDeployOption`; the hidden legend reads "Choose a source code provider"): "Drag and drop" (upload icon, default), "Amazon S3" (bucket icon), "Any URL" (globe icon). The selected card has a purple border and tint.
- **Info alert** (`amplify-alert--info`, all methods): heading "Zip the contents of your build output, not the top level folder", text "Make sure you zip the contents of your build output and not the top level folder. For example, if your build output generates a folder named “build” or “public”, first navigate into that folder, select all of the contents, and zip it from there.", and "Read more" (outline link button on the right, external: the manual deploys guide).
- **Drag and drop (04):** a large dashed drop zone with "Drag and drop your app's build output directory **as a zip folder** here." and "Choose .zip folder" (primary) under it. Accepts one `.zip` file.
- **Uploaded zip (09):** the drop zone is replaced by a card: folder icon and the bold file name `<file name>.zip`, under it "Uploaded" (green) with a check mark; "Remove" (normal, trash icon) on the right returns to the drop zone. Playground keeps the file in the browser until "Save and deploy" (convention).
- **Amazon S3 (05):** label "S3 location of objects to host", text input (placeholder "S3 Source URI", aria label "Enter S3 Source URI") with "Browse S3" (primary) on its right. Playground accepts `s3://<bucket name>/<key>` for a `.zip` object or `s3://<bucket name>/<prefix>/` for a prefix (convention).
- **Any URL (07):** label "Resource URL", a full-width empty text input (no placeholder). Playground requires an `http://` or `https://` URL to a zip (convention).
- **Footer** (divider, right-aligned): "Cancel" and "Previous" (normal buttons, both back to step 1), "Save and deploy" (primary; disabled until the chosen method has a source: a file, an S3 location or a URL).

### S3 picker dialog (capture 06)

- `amplify-dialog`, about half the page wide, over the form. Title h2 "Choose the S3 location of objects to host", close icon button (aria label "Dismiss dialog").
- In-dialog breadcrumb: "S3 buckets" (link, the root).
- The warning "The S3 bucket is not in current region." is left out.
- **Bucket list:** one row per bucket of Playground's S3 module: folder icon, the bucket name (purple), a chevron on the right. Clicking a row opens the bucket.
- **Inside a bucket (convention, not captured):** the breadcrumb grows ("S3 buckets" > `<bucket name>` > `<prefix>`); rows list prefixes (folder icon and chevron, open on click) and `.zip` objects (file icon, selectable). Choosing a prefix row or a zip selects it (highlighted row).
- **Footer** (divider): "Cancel" (normal), "Choose prefix" (primary, disabled until something inside a bucket is selected). It closes the dialog and fills the S3 Source URI.
- Empty states (convention): "No buckets" in the root, "No objects" inside an empty prefix.

### After Save and deploy (convention)

- Playground creates the app (`CreateApp`: name, platform `WEB`, and the console's default rule `/<*>` to `/index.html` with status `404-200`, as the captured app had), the branch (`CreateBranch`), then deploys:
  - Drag and drop: `CreateDeployment`, upload of the zip to the returned upload URL by the API, then `StartDeployment` with the job ID.
  - Amazon S3 and Any URL: `StartDeployment` with `sourceUrl` (and `sourceUrlType` `BUCKET_PREFIX` for an S3 prefix, `ZIP` otherwise).
- On success it opens the app Overview (capture 10 was taken right after one). A failure after the app exists keeps the app and shows the error in a red toast on the Overview; a failure before shows a red alert above the footer. What the emulator supports is in `amplify.md`.

## Create app step 2: Add repository and branch (capture 08)

- Console and Playground `/amplify/create/repo-branch`. Document title "Create app: Step 2 - Add repository and branch | Amplify | <region>". Crumbs "All apps" > "Create new app".
- **Stepper:** "Choose source code provider" (done, green check), "2 Add repository and branch" (current), "3 App settings", "4 Review".
- h1 "Add repository and branch".
- h2 **"Select repository"**: radio group (name `selectionMethod`) with "Select from list" (default in the console, left out) and "Enter repository URL". Playground shows "Enter repository URL" alone, selected, and its field (convention, not captured):
  - "Repository URL": text input, placeholder "https://github.com/<owner>/<repository>". Required ("Required"); it must be an `https://` URL (convention).
- h2 **"Select branch"**: in the console a search combobox (placeholder "Select a branch", disabled until a repository is chosen) with a "Refresh" icon button and the red error "Required". Playground cannot list branches, so it shows a plain text input with the placeholder "Enter a branch name" (convention), required ("Required"), and no refresh button.
- Checkbox **"My app is a monorepo"** (checked in the capture). When checked: "Monorepo root directory" text input, placeholder "Enter the root directory of your app (e.g. src/myapp)". The captured error "Error: Root directory cannot be found" needs repository access; Playground only checks that the field is not empty ("Required", convention). The value becomes the `AMPLIFY_MONOREPO_APP_ROOT` environment variable (convention).
- **Footer:** "Cancel" (normal, to All apps), "Previous" (normal, to step 1), "Next" (primary, disabled until the form is valid).

## Create app step 3: App settings (built without a capture)

- Route `/amplify/create/app-settings`, document title "Create app: Step 3 - App settings | Amplify | <region>" (convention, after the step 1 and 2 titles). Same stepper, step 3 current.
- h1 "App settings" (convention).
- "App name": text input, prefilled with the repository name from the URL; required.
- `amplify-card` "Build settings" (convention):
  - "Frontend build command": text input, default "npm run build".
  - "Build output directory": text input, default "dist".
  - A read-only `amplify-code-editor` "amplify.yml" showing the build spec made from the two fields (frontend `preBuild` `npm ci`, `build` the command, `artifacts.baseDirectory` the directory, `files` `**/*`).
- "Service role - optional": select of the IAM roles in Playground's IAM module, empty by default ("No service role").
- Expander "Advanced settings" (collapsed): "Environment variables" rows "Key" / "Value" with a trash icon "Remove" per row and a full-width "Add new" (the notifications editor pattern).
- Footer "Cancel", "Previous", "Next" (primary).

## Create app step 4: Review (built without a capture)

- Route `/amplify/create/review`, document title "Create app: Step 4 - Review | Amplify | <region>" (convention).
- h1 "Review". Two `amplify-card--elevated` cards of label-value pairs, each with an "Edit" button (pencil icon) that returns to its step:
  - "Repository details": "Repository" (the URL), "Branch", "Monorepo root directory" ("-" when not a monorepo).
  - "App settings": "App name", "Frontend build command", "Build output directory", "Service role" ("-" when none), "Environment variables" (count, "-" when none).
- Footer "Cancel", "Previous", "Save and deploy" (primary).
- **Save and deploy:** `CreateApp` (name, repository, platform `WEB`, build spec, environment variables, service role, the default rewrite rule) and `CreateBranch`, then the app Overview. Whether a build job runs for a repository app depends on the emulator (`amplify.md`). The form state of steps 2 to 4 lives in the browser; reloading a later step without it goes back to step 1 (convention).

## Repository settings page (built without a capture)

- Route `/amplify/apps/:appId/general/repository`, reached from "Edit repository settings" on Edit general settings (in the console that link points to the Branch settings path `.../repository`). Document title "Repository Settings | Amplify | <region>"; crumbs "All apps" > `<app name>` > "App settings: General settings" > "Repository settings"; active nav item "General settings" (convention).
- h1 "Repository settings".
- **App with a repository:** "Repository URL" text input prefilled; footer "Cancel" (to General settings), "Save" (primary, `UpdateApp` `repository`). Toast "Successfully updated <app name>." on General settings.
- **Manual deploy app:** an info alert "This app was deployed without Git and has no repository." and a "Back" button to General settings; no form.

## Playground notes (as built)

What the built pages do where the sections above leave room, and where they differ from the saved console pages:

- **Landing layout:** one centered column, as captured. The hero has a 48px h1 under a 48px rocket glyph (the console shows the product logo). Each feature section has a fading vertical line, a 48px icon, a 40px h2 in the section colour and centered text. The colours are blue "Develop faster", teal "Ship with confidence" and green "Extend without limits", each with a soft radial tint behind it. The code card is centered under the text, 640px wide. A dark line leads into a black 40px "How to get started". Its two outlined cards are sized to their text, each with a 24px icon, and both buttons are normal ("Create new app" is not primary). Generic glyphs stand in for the console's icons: `code` for the lightning bolt, `rocket`, `plus` for the outward arrows, `git-branch` for the cube and `file-text` for the book. The page has no app navbar.
- **All apps, populated:** the view toggle is left out (cards only). The count badge has the aria label "Apps count <n>". "Last update" counts in whole minutes at the least ("0 minutes ago" for a deployment under a minute old). A load failure shows "Failed to load apps" with a retry. A pending toast from another page (Delete app) shows on arrival.
- **Provider cards (step 1):** generic Lucide glyphs stand in for the provider logos: GitHub `git-branch`, BitBucket `git-fork`, CodeCommit `git-commit-horizontal`, GitLab `git-merge`. The template cards are centered and outlined, each with a code glyph instead of the framework logo.
- **Git steps:** the draft (steps 2 to 4) is kept in session storage. Opening step 2 directly without a draft starts a GitHub draft. Steps 3 and 4 without a draft go back to step 1. "Save and deploy" sends one `POST /api/amplify/create/git`. For a monorepo, the API adds `AMPLIFY_MONOREPO_APP_ROOT`, and the build spec nests the frontend under `applications:` with `appRoot: <root>`. An environment variable key must use letters, digits and underscores, not starting with a digit. A failed create shows the red alert "The app could not be created" above the footer, and both "Edit" buttons stay available.
- **After a Git create:** the emulator has no build environment, so the first job fails on its BUILD step with "This emulator has no build environment, so the job's build was never executed." The Overview shows the branch as "Failed", and Deployments shows that reason in a red "Deployment failed" alert.
- **Manual deployment layout:** the method cards, the zip alert and the source field are 32px apart. The drop zone is 216px tall, tinted, with 72px above and below its text. The uploaded zip card is 100px tall: the folder icon and name, then "Uploaded" with a check, and a normal-size "Remove" (24px trash icon) at the top right.
- **Manual deployment:** the app and branch are made with one `POST /api/amplify/create/manual`. The browser then sends the deployment: the zip as the raw request body, or `{ sourceUrl, sourceUrlType }`. A deploy failure after the create shows the red toast "Created <app name>, but the deployment failed: <message>." on the Overview. The zip must end in `.zip`, be non-empty and be at most 64 MiB ("Choose a .zip file.", "The zip file is empty.", "The zip file is larger than 64 MiB."). An S3 key ending in `.zip` is sent as `ZIP`, anything else as `BUCKET_PREFIX`.
- **S3 picker:** inside a bucket, each prefix row has a radio "Select <prefix>/" plus the name, which opens the prefix. Each `.zip` object has a radio "Select <file name>". Other objects are hidden. The rows are borderless, and the selected row is tinted.
