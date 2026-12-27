# Amazon ECR screen specs

Amazon Elastic Container Registry, private repositories and the settings of the private registry. Labels are verbatim from the real console unless marked "(convention)". The public registry is out of scope. `docs/service-coverage/ecr.md` records what is built.

## Captures

The captures are git-ignored: they hold the account ID, repository names, image tags and digests, ARNs and the signed-in user. Never copy a value from them into the repo; write `<account>`, `<repository>`, `<tag>` and `<digest>` instead. Extract with a small Node script kept outside the repo, never read a capture whole. ECR pages have no content iframe: the page content is inline in `<main>`, and the side nav and breadcrumbs sit in the outer document.

All four are saved console pages of 2026-11-14:

| File                         | Screen                                    | Console URL                                                  |
| ---------------------------- | ----------------------------------------- | ------------------------------------------------------------ |
| `01-repositories-list.html`  | Private repositories list, 6 repositories | `/ecr/private-registry/repositories`                         |
| `02-repository-images.html`  | Repository page, Images tab, 1 image      | `/ecr/repositories/private/<account>/<repository>/_/details` |
| `03-repository-summary.html` | The same repository page, Summary tab     | the same URL: the tab is page state                          |
| `04-create-repository.html`  | Create private repository                 | `/ecr/private-registry/repositories/create`                  |

Built without a capture (from console conventions):

- The push commands modal (the console's "Push commands for `<repository>`"); Playground's version also differs on purpose, see "View push commands" below.
- The Delete repository and Delete images dialogs.
- The items of the list's "Actions" dropdown.
- The Lifecycle policy, Permissions and Repository tags tabs, the Edit repository page and the image details page.
- Every empty state, and the list and Images tab with no rows.
- Everything under "Features & Settings".

## Shared chrome

- **Browser title:** the console reads "Elastic Container Registry - Private repositories" (list), "Elastic Container Registry - Private repository" (repository page) and "Elastic Container Registry - Create Private Repository". Playground builds `<page> | Elastic Container Registry | us-east-1`.
- **Breadcrumbs:** "Amazon ECR" > "Private registry" > "Repositories", then `<repository>` on the repository page or "Create private repository" on the form. As in the console, "Private registry" links to the "Features & Settings" page. The console links "Amazon ECR" to its getting-started page; Playground has none, so it goes to the repositories list.
- **Side nav** (captured verbatim):
  - Title "Amazon Elastic Container Registry".
  - Section "Private registry" (expanded): "Repositories"; on a repository page the repository name is listed under "Repositories" as the active link. Then "Features & Settings".
  - Section "Public registry": "Repositories", "Settings".
  - Divider, then "ECR public gallery", "Amazon ECS", "Amazon EKS" (external, "(Opens in a new tab)").
  - Divider, then "Getting started", "Documentation" (external).
  - Playground shows the "Private registry" section only. The public registry and the external links are left out.

## Errors in dialogs (convention)

When ECR refuses a save, the dialog stays open and shows the error inside, below its fields. The delete dialogs close and report the error in a red flash.

## Playground routes

Repository names can hold `/` (namespaces), so each name is one URL-encoded path segment, as CloudWatch log group names are.

| Route                                                        | Page                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `/ecr/private-registry/repositories`                         | Private repositories list                                                               |
| `/ecr/private-registry/repositories/create`                  | Create private repository (registered before `:name`)                                   |
| `/ecr/private-registry/repositories/:name`                   | Repository page; `?tab=images` (default), `summary`, `lifecycle`, `permissions`, `tags` |
| `/ecr/private-registry/repositories/:name/edit`              | Edit repository (built without a capture)                                               |
| `/ecr/private-registry/repositories/:name/images/:digest`    | Image details (built without a capture)                                                 |
| `/ecr/private-registry/features-settings`                    | Features & Settings (built without a capture)                                           |
| `/ecr/private-registry/features-settings/permissions`        | Registry permissions (built without a capture)                                          |
| `/ecr/private-registry/features-settings/replication`        | Replication rules (built without a capture)                                             |
| `/ecr/private-registry/features-settings/scanning/edit`      | Edit scanning configuration (built without a capture)                                   |
| `/ecr/private-registry/features-settings/pull-through-cache` | Pull through cache rules; `/create` adds one (built without a capture)                  |
| `/ecr/private-registry/features-settings/creation-templates` | Repository creation templates; `/create` and `/edit/:prefix` (built without a capture)  |

The console opens a repository on its Images tab: the Images capture was taken first, right after the list, and both tabs share one URL. Playground keeps the tab in `?tab=` so a tab can be linked.

## Private repositories list

- **Header:** "Private repositories" with the counter "(6)". No "Info" link.
- **Actions, in order:** refresh icon button (aria label "refresh repositories"), "View push commands", "Delete", "Actions" (dropdown), "Create repository" (primary).
  - Selection is single (radio buttons). "View push commands", "Delete" and "Actions" need a selected repository.
  - "Actions" items were not in the DOM. Playground lists what it builds (convention): "Edit", "Lifecycle policy", "Permissions", "Repository tags".
- **Filter:** text filter, placeholder "Find repositories".
- **No pagination and no preferences** in the capture; Playground leaves them out too.
- **Layout:** the URI wraps onto a second line; the date stays on one line (Playground gives the column a fixed width).
- **Columns:** "Repository name" (link to the repository), "URI" (with an inline copy button, aria label "Copy `<uri>`"), "Created at", "Tag immutability", "Encryption type".
- **Values seen:**
  - URI: `<account>.dkr.ecr.<region>.amazonaws.com/<repository>`. Playground shows the URI the emulator's registry answers on (see "Emulator behaviour").
  - Created at: "August 08, 2026, 16:53:24 (UTC+03)": the month name, a two-digit day, 24-hour time and an hours-only UTC offset.
  - Tag immutability: "Mutable", "Immutable + Exclusions". Playground maps `MUTABLE` "Mutable", `IMMUTABLE` "Immutable", `MUTABLE_WITH_EXCLUSION` "Mutable + Exclusions", `IMMUTABLE_WITH_EXCLUSION` "Immutable + Exclusions".
  - Encryption type: "AES-256". Playground shows "AWS KMS" for `KMS` (the create form's label) and "AWS KMS (dual-layer)" for `KMS_DSSE`.
- **Empty state (convention):** "No repositories", "No repositories to display.", "Create repository".
- **Delete (convention):** a modal "Delete `<repository>`?" with the typed confirmation "delete": "Deleting a repository also deletes all of its images. You can't undo this action." Playground deletes with `force`, so a repository with images goes too.

## Repository page

- **Title:** `<repository>`, no header actions.
- **Tabs (captured):** "Summary", "Images", "Lifecycle policy", "Permissions", "Repository tags".
- **Not found (convention):** "Repository not found", "The repository `<repository>` does not exist in this Region.", "Go to Repositories".

### Images tab

- **Header:** "Images" with the counter "(1)" and an "Info" link ("More information about images").
- **Actions, in order:** refresh icon button ("refresh images"), "Delete", "Copy URI" (with a copy icon), "Details", "Scan", "View push commands" (primary).
  - Selection is multiple (checkboxes, "select all active images", rows "Select `<tag>`"). "Delete" takes one or more images; "Copy URI", "Details" and "Scan" take one.
  - "Scan" starts a basic scan (convention): "The scan of `<tag>` was started. The image's page shows its result." A second scan within 24 hours fails with "`<tag>` was already scanned in the last 24 hours. An image can be scanned once in 24 hours."
  - "Copy URI" copies `<repository uri>:<first tag>`, or `<repository uri>@<digest>` for an untagged image (convention).
- **Filter:** placeholder "Filter active images".
- **Columns:** "Image tags" (comma separated: "`<tag>`, latest", a link to the image), "Type" ("Image"), "Created at" (push time), "Image size (MB)" ("420.85": two decimals, bytes / 1,048,576), "Image digest" (`sha256:<digest>` with a copy button, "Copy Digest for `<tag>`"), "Last pulled at".
  - Type (convention for values other than "Image"): a Docker or OCI image manifest is "Image", a manifest list or OCI index is "Image Index", anything else "Artifact".
  - An untagged image shows "-" in Image tags.
  - The columns keep their width and the table scrolls sideways: at 1440 px the capture shows only Image tags to Image size. Dates stay on one line; Playground truncates the digest with an ellipsis.
- **Empty state (convention):** "No images", "No images to display.", "View push commands".
- **Delete (convention):** a modal "Delete images" with the typed confirmation "delete" and the list of selected images; partial failures are reported per image.

### Summary tab

- **"Repository details"** container with a refresh icon button ("refresh repository") and "Edit".
  - "Repository name", "Created at", "Repository ARN" (`arn:aws:ecr:<region>:<account>:repository/<repository>`), "Repository URI", "Tag mutability" ("Mutable"), "Tag mutability exclusions" ("-"), "Encryption type" ("AES-256"), "Scan frequency" ("Scan on push").
  - Three columns: name, created at, ARN; URI, tag mutability, exclusions; encryption type, scan frequency. "Scan frequency" is "Scan on push", "Manual" or "Continuous scan", after the registry's scan rules. Playground adds "AWS KMS key" (the ARN, with a copy button) for KMS encryption. Exclusions are listed comma separated.
- **"Configuration"** container: "Lifecycle policy" ("2 rules"), "Permissions" ("1 statement"), "AWS tags" ("2 repository tags"). Each is a link to its tab; "No rules", "No statements" and "No repository tags" when empty (convention).
- **"Pull counts"** container with "Info", the console's time range control "1h 3h 12h 1d 3d 1w Custom" and "UTC timezone", and one widget "`<repository>` pull counts" with the series "Repository pull count". The empty widget reads "No data available." / "Try adjusting the dashboard time range." Playground uses `MetricChart` and `MetricTimeRangeControl` (no "Custom", no "Investigate with AI", no "Explore related"), reading `AWS/ECR` `RepositoryPullCount` (Sum).

### Lifecycle policy tab (built without a capture)

- Info alert: "The emulator stores lifecycle policies but does not run them, so no image expires. Use Preview to see which images a policy selects."
- Table "Lifecycle policy rules (<n>)" with refresh, "Delete", "Edit", "Edit JSON", "Preview" and "Create rule" (primary). Selection is single. Columns: "Priority", "Rule description", "Image status" ("Any", "Untagged", "Tagged (prefix matching): dev, test", "Tagged (wildcard matching): dev-*"), "Match criteria" ("14 days since pushed", "More than 5"), "Rule action" ("Expire"). Empty state: "No lifecycle policy", "This repository has no lifecycle policy.", "Create rule".
- "Create lifecycle rule" / "Edit lifecycle rule" dialog: "Rule priority" (a whole number of 1 or more, used once; a new rule gets the next number), "Rule description - optional", "Image status", "Tag prefixes" or "Tag patterns" (comma separated, up to 4 wildcards each) for the tagged choices, "Match criteria" ("Since image pushed", "Image count more than") and "Days" or "Image count" (1 or more). A rule for images of any status must have the highest number. The dialog makes rules that expire images. A rule that archives them (`transition`, written in "Edit JSON" or by another tool) shows "Transition" in the table, and an edit keeps it.
- "Edit JSON" edits the whole policy. Deleting the last rule deletes the policy.
- Changed elsewhere: ECR stores the policy as one document, so a save or a delete is refused when the policy is no longer the one the page loaded. Only the content counts, not the formatting. The dialog stays open with what was typed, takes the new policy and shows the warning "The lifecycle policy changed since you opened this page" with what the next save does. A delete closes with a red flash and the table shows the new rules. "Edit JSON" shows the stored policy in "Stored policy", or says that the policy was deleted.
- "Preview" runs the saved policy and shows "Images matching lifecycle rules (<n>)" under the rules: "Image tags" (link), "Image digest", "Created at", "Action", "Rule priority". It goes away when the policy changes. When a rule has more than one prefix or pattern, the description says that the emulator selects an image that matches any of them, where AWS needs all of them.

### Permissions tab (built without a capture)

- Container "Permissions" with "Edit policy JSON" and "Delete policy"; the repository policy in a read-only JSON block.
- Empty state: "No policy", "This repository has no repository policy.", "Edit policy JSON".
- Edit opens the JSON editor in a modal "Edit policy JSON", "Cancel" / "Save". Delete asks for confirmation.
- Changed elsewhere: a save or a delete is refused as in the Lifecycle policy tab, with "The repository policy changed since you opened this page". The policy that a delete removes is the one the page showed when the dialog opened.

### Repository tags tab (built without a capture)

- `TagsTable` titled "Repository tags" with "Manage tags"; the modal uses `TagsEditor` and saves the full tag set.

### Image details page (built without a capture)

- Title: the first tag, or the short digest for an untagged image.
- "Details" container: "Image tags", "Image digest" (copy), "Image URI" (copy), "Type", "Pushed at", "Image size (MB)", "Last pulled at", "Manifest media type", "Artifact media type".
- "Scanning and vulnerabilities" container with "Scan": "Scan status" with the reason of a scan that did not complete, "Scan completed at", "Severity counts" ("1 Critical, 2 High", "None") and, when there are any, the table "Vulnerabilities (<n>)" with "Name", "Package", "Severity", "Description", the most severe first. "The emulator has no vulnerability data, so a completed scan never finds anything." is its description. An image that was never scanned shows "Not scanned". It reads again every 2 seconds while a scan runs.
- "Replication status" container: a table with "Destination Region", "Account ID" and "Status" ("Complete", "In progress", "Failed: `<code>`"), or "No replication rule applied to this image."
- "Image manifest" container: the manifest JSON in a read-only block.

## Create private repository

- **Title:** "Create private repository".
- **"General settings"**:
  - "Repository name", description "Enter a concise name. Repositories support namespaces, which you can use to group similar repositories."
  - The input has the registry prefix in front of it: `<account>.dkr.ecr.<region>.amazonaws.com/` in the console, the emulator registry host in Playground. Placeholder "namespace/repo-name".
  - Constraint: "`<n>` out of 256 characters maximum (2 minimum). The name must start with a letter and can only contain lowercase letters, numbers, and special characters ._-/."
- **"Image tag settings"** with "Info":
  - "Image tag mutability", "Choose the tag mutability setting."
    - "Mutable", "Image tags can be overwritten." (default)
    - "Immutable", "Image tags can't be overwritten."
  - "Mutable tag exclusions", "Tags that match these filters will be immutable (can't be overwritten). Using wildcards (`*`) will match zero or more image tag characters." One filter input with "Add filter" next to it. Constraint: "Filters must only contain letters, numbers, and special characters (`._*-`). Each filter is limited to 128 characters, 2 wildcards (`*`), and you can add up to 5 filters in the exclusion list."
  - The capture has no filter added. Playground lists added filters as dismissible tokens under the field (convention); Enter in the field adds the filter too, and a filter typed but not added is sent with the form.
  - With "Immutable" selected the field becomes "Immutable tag exclusions" (convention: the mirror text "Tags that match these filters will be mutable (can be overwritten)...").
- **"Encryption settings"** with "Info":
  - Warning: "The encryption settings for a repository can't be changed once the repository is created."
  - "Encryption configuration", "By default, repositories use the industry standard Advanced Encryption Standard (AES) encryption. You can optionally choose to use a key stored in the AWS Key Management Service (KMS) to encrypt the images in your repository."
    - "AES-256", "Industry standard Advanced Encryption Standard (AES) encryption" (default)
    - "AWS KMS", "AWS Key Management Service (KMS)"
  - The console's key choice under "AWS KMS" was not captured. Playground shows the shared AWS KMS key field with "(Default) aws/ecr" filled in. A text that is no key ARN, key ID or alias shows "Enter a key ARN, key ID or alias, such as alias/my-key.", and a key that ECR can't use shows ECR's reason, both at the field. `KMS_DSSE` is not offered here: the captured page does not have it.
- **"Image scanning settings - deprecated"**: the deprecation warning and the toggle "Scan on push", off by default. Edit private repository has it too.
- **Footer:** "Cancel", "Create".
- On success (convention): green flash "Successfully created private repository, `<repository>`." and the repository page.

## Features & Settings (built without a capture)

The settings of the whole private registry. "Features & Settings", "These settings apply to every repository of your private registry.", then one container per feature with its state and a button to its page.

- **"Permissions"** ("View"): "Policy statements", the number of them or "No registry policy".
  - The page has "Delete policy" and "Edit policy JSON", a table "Policy statements (<n>)" with "Statement ID", "Effect", "Principals", "Actions", "Resources", and the container "Policy JSON".
  - Empty state: "No registry policy", "Only this account can use the registry.", "Edit policy JSON". The editor then starts with a policy that lets another account replicate. A save or a delete is refused when the policy changed elsewhere, as for a repository policy, with "The registry policy changed since you opened this page".
- **"Pull through cache"** ("View"): "Cache rules", the number of them.
  - The page is the table "Pull through cache rules (<n>)" with "Validate", "Edit credentials", "Delete" and "Add rule" (primary). Columns: "Cache namespace" (a prefix, or "No prefix (ROOT)"), "Upstream registry" ("Docker Hub (registry-1.docker.io)"), "Upstream namespace" (a prefix, or "All"), "AWS secret" (link), "Created at".
  - Info alert: "A pull through a rule creates its repository, but the emulator stores a placeholder image without the upstream layers. Docker refuses to run it."
  - "Validate" says that the rule is valid, or why ECR cannot reach the upstream registry. "Edit credentials" is for rules with a secret: nothing else in a rule can change.
  - "Add pull through cache rule" form: "Upstream registry" (Amazon ECR Public, Kubernetes, Quay, Docker Hub, GitHub Container Registry, GitLab Container Registry, Microsoft Azure Container Registry with its own "Upstream registry URL"), "Authentication" with "AWS secret" for the last four, "Cache namespace" ("A specific prefix" or "No prefix"), "Upstream namespace" ("A specific namespace" or "All namespaces") and the resulting "Image URI". The cache prefix starts as the name of the registry. Prefixes have 2 to 30 characters. A taken prefix shows on its field, which gets the focus; for "No prefix" the error is a red flash.
- **"Replication"** ("View"): "Replication rules", the number of them.
  - The page is the table "Replication rules (<n>)" with "Edit", "Delete" and "Create rule" (primary). ECR gives a rule no name, so the first column "Rule" is its place in the list. Then "Destination registries" ("Europe (Ireland) eu-west-1", with ", account `<account id>`" for another account) and "Repository filters" (prefixes, or "All repositories"). Up to 10 rules.
  - Info alert: "Playground shows one Region and one account, so the copies are not visible here. The details of an image show where it was replicated to."
  - "Create replication rule" / "Edit replication rule `<n>`" dialog: "Destination registries" with rows of "Destination Region" and "Account ID" (this account filled in), up to 25, and "Repository filters - optional" with "Add filter". This Region of this account is refused: "This is the source registry. Choose another Region or another account."
  - Rules that changed elsewhere since the page loaded them: a save or a delete is refused, as in the Lifecycle policy tab, with "The replication rules changed since you opened this page". The dialog finds its rule in the new list by its content. When the rule is gone, the dialog creates a new one.
- **"Repository creation templates"** ("View"): "Templates", the number of them.
  - The page is the table "Repository creation templates (<n>)" with "Edit", "Delete" and "Create template" (primary). Columns: "Prefix" (link to the edit page; "Any prefix (ROOT)"), "Applied for", "Tag mutability", "Encryption type", "Description", "Updated at".
  - Info alert: "Templates apply only to repositories that ECR creates itself. A repository that you create, or that you import an image into, does not use them."
  - The form has "Template details" ("A specific prefix" or "Any prefix in your ECR registry", "Description - optional", "Applied for" with "Pull through cache", "Replication" and "Create on push", all on for a new template), the "Image tag settings" and "Encryption settings" of the repository form (a template that already has dual-layer encryption, `KMS_DSSE`, also shows "AWS KMS (dual-layer)"), "Repository policy - optional" and "Lifecycle policy - optional" as JSON, and "Repository tags - optional". The prefix can't change later. A taken prefix shows on its field, which gets the focus; for "Any prefix in your ECR registry" the error is a red flash. A save replaces every setting, so it is refused when the template was changed elsewhere since the page loaded it. The form keeps what was typed and shows "The creation template changed since you opened this page" above the buttons; the next save replaces the stored settings.
  - AWS asks for a repository creation role for templates with a KMS key or tags. The emulator applies both without one, so the form has no role.
- **"Scanning configuration"** ("Edit"): "Scan type", "Scan on push" and, for enhanced scanning, "Continuous scan": "All repositories", the filters, or "None".
  - The form has "Basic scanning" and "Enhanced scanning". "Scan on push" and, for enhanced scanning, "Continuous scan" each have a checkbox for all repositories, or filters with `*` as a wildcard. Up to 100 filters together.
  - The form starts with the configuration of that moment. When it changed elsewhere since, the save is refused with "The scanning configuration changed since you opened this page" above the buttons, and the form then holds the user's changes on top of the new configuration.
  - Filters for manual scans (`MANUAL`), which only the API sets, have no field. The card shows them as "Manual scan", and the form says that saving keeps them, or removes them for enhanced scanning, which has no manual scans.

## View push commands

The console's modal (not captured) is "Push commands for `<repository>`" with "macOS / Linux" and "Windows" tabs and four steps, which Playground shows with the emulator's registry (`docker push` needs AWS Emulator 1.0.1407 or later, see "Emulator behaviour"):

1. "Retrieve an authentication token and authenticate your Docker client to your registry." The AWS CLI command signs with the emulator's own files: `AWS_CONFIG_FILE=<session dir>/config AWS_SHARED_CREDENTIALS_FILE=<session dir>/emulator_credentials aws ecr get-login-password --region us-east-1 --endpoint-url https://127.0.0.1:9297 --ca-bundle <session dir>/ca.pem | docker login --username AWS --password-stdin 127.0.0.1:9297`. The Windows tab runs the same through `cmd /c '...'`: in a UTF-8 console, a pipe of Windows PowerShell puts a byte order mark before the password, and the registry refuses the login. The two variables only live inside that command.
2. "Build your Docker image using the following command." `docker build -t <repository> .`
3. "After the build completes, tag your image so you can push the image to this repository:" `docker tag <repository>:latest 127.0.0.1:9297/<repository>:latest`
4. "Run the following command to push this image to your repository:" `docker push 127.0.0.1:9297/<repository>:latest`

The import route (`POST /api/ecr/repositories/<encoded name>/images/import?tag=latest`) is a Playground addition for scripts, without a page: it reads a `docker save` archive (the OCI layout of Docker 25+, or the older `manifest.json` layout) and pushes its config and layers with `InitiateLayerUpload`, `UploadLayerPart`, `CompleteLayerUpload` and `PutImage`, then answers with the image. It keeps the image's digest when the archive has an OCI index.

## Emulator behaviour (probed 2026-11-20, release 1.0.533)

Probe resources were named `lc-ecr-probe-*` and deleted; the probe logged docker out again.

- **Release 1.0.1111 (probed 2026-12-08):** `repositoryUri` is now `127.0.0.1:9301/<name>`, a port from the emulator's listener range. The main endpoint still serves the registry (`/v2/` answers 401 without a login), so the push commands keep using it.
- **Release 1.0.1341 (probed 2026-12-23):** the host of `repositoryUri` is now a name, `<account>.dkr.ecr.us-east-1.localhost:<port>/<name>`, with a port from the listener range. `proxyEndpoint` is still the main endpoint, which the push commands use.
- **Release 1.0.1407 (probed 2026-12-27):** `docker push` works, on the main endpoint and on the port of `repositoryUri`, whose host is `127.0.0.1` again; `tags/list` answers too. A push to a repository that does not exist creates it from a creation template for "create on push". Creation templates refuse `KMS_DSSE` ("KMS_DSSE encryption is not supported."), while repositories still take it. A lifecycle policy can be shorter than 100 characters, and rules that archive images (`transition`) are stored; rules by pull time or by the time since the archiving are still refused.
- **Registry:**
  - `GetAuthorizationToken` answers `proxyEndpoint` `https://127.0.0.1:9297` and a 12-hour token.
  - `docker login 127.0.0.1:9297` with that password works (Docker Desktop 29 treats `127.0.0.0/8` as an insecure registry, so the emulator's CA is not needed on the docker side).
  - `GET /v2/`, manifests and blobs work, so `docker pull` works. Up to release 1.0.1341, `tags/list`, the catalog and a manifest `PUT` answered 405 `UNSUPPORTED`, so `docker push` failed after its layers were uploaded.
  - Pushing through the ECR API works: `InitiateLayerUpload` (part size 10 MiB), `UploadLayerPart`, `CompleteLayerUpload` (checks the digest: a wrong one is `InvalidLayerException`), `BatchCheckLayerAvailability`, then `PutImage` with a Docker v2 or OCI manifest. `docker pull` then gets the image with the same digest.
- **Registry settings:**
  - `GetRegistryPolicy` without a policy is `RegistryPolicyNotFoundException`. A policy with one resource in a list comes back with the resource as a text.
  - Registry scan rules win over a repository's scan on push setting. A filter without a wildcard matches only the exact name; AWS matches every name that contains it. ENHANCED takes `CONTINUOUS_SCAN` and `SCAN_ON_PUSH`, BASIC takes `SCAN_ON_PUSH` and `MANUAL`, and both types scan alike. A repository that matches a `MANUAL` filter reads as scanned by hand, also when a scan on push filter matches it.
  - Replication to another Region of the account makes a real copy there, and creates the repository. For another account only the status reads `COMPLETE`. The Region and account of the registry itself are refused with `InvalidParameterException`, and so is an unknown Region.
  - Pull through cache rules take the registries in the form; Chainguard (`cgr.dev`) is refused. The registries with credentials need the ARN of a secret named `ecr-pullthroughcache/...` (`UnsupportedUpstreamRegistryException` without one). `ValidatePullThroughCacheRule` answers the reason as JSON text in `failure`. A pull through a rule creates the repository and an image that docker refuses ("invalid rootfs in image configuration").
  - Creation templates apply to repositories made by a pull through the cache and by `InitiateLayerUpload` ("create on push"), with every setting. `kmsKey` must be a key ARN: an alias or key ID is refused. A policy is stored without a check. `UpdateRepositoryCreationTemplate` keeps what it does not get, an empty text clears a policy, and exclusion filters stay in the answer after a change to plain `MUTABLE` or `IMMUTABLE`, where Playground hides them. A "/" at the end of a prefix is dropped.
- **Repositories:**
  - `repositoryUri` is `000000000000.dkr.ecr.us-east-1.amazonaws.com/<name>`, a host that does not resolve. Playground shows `127.0.0.1:9297/<name>` instead: the host from `proxyEndpoint`, where login and pull work.
  - Names follow AWS's pattern and 2-256 characters (`InvalidParameterException` otherwise); namespaced names such as `team/app` work.
  - All four tag mutabilities work, and so do `imageTagMutabilityExclusionFilters` (`WILDCARD` filters), in CreateRepository and PutImageTagMutability.
  - `encryptionType` `KMS` takes a key ARN, key ID or alias, and reports the key's ARN. Without a key it uses the AWS managed key `aws/ecr`. A key that is missing, disabled or pending deletion fails with `KmsException` (400), whose message Playground cuts down to the reason. `KMS_DSSE` is accepted for repositories.
  - A duplicate name is `RepositoryAlreadyExistsException` (400; Playground answers 409 and shows "A repository with this name already exists." at the name). Deleting a repository with images without `force` is `RepositoryNotEmptyException` (400; Playground answers 409). A missing repository is `RepositoryNotFoundException` (404 in Playground). `DescribeRepositories` pages with `nextToken`.
- **Images:**
  - DescribeImages returns tags, `imageSizeInBytes` (config plus layers), `imagePushedAt`, `imageManifestMediaType`, `artifactMediaType` and `imageStatus` `ACTIVE`.
  - A `docker pull` (manifest GET) sets `lastRecordedPullTime` at once and publishes an `AWS/ECR` `RepositoryPullCount` datapoint (dimension `RepositoryName`).
  - Putting a new manifest under an existing tag moves the tag; the old image stays, untagged. Putting the same manifest and tag again is `ImageAlreadyExistsException` (400; Playground answers 409). On an immutable repository another manifest under a used tag is `ImageTagAlreadyExistsException` (400; 409 in Playground); a second tag on the same digest works.
  - `PutImage` with a missing layer is `LayersNotFoundException`. `BatchDeleteImage` deletes by tag or digest and reports missing ones as `failures` (`ImageNotFound`). A missing image in DescribeImages is `ImageNotFoundException`.
- **Policies and tags:** `SetRepositoryPolicy` stores the policy re-formatted, as `PutRegistryPolicy` does, so the stored text can be longer than the one it takes (pretty-printed with spaces around colons, and a one-item list such as `"Action": ["ecr:BatchGetImage"]` written as a plain string), refuses invalid JSON (`InvalidParameterException`, "Invalid parameter at 'PolicyText' failed to satisfy constraint: '...'", as for the registry policy and the lifecycle policy; Playground shows only the text of the constraint), and `GetRepositoryPolicy` on none is `RepositoryPolicyNotFoundException`. Tags round-trip through `ListTagsForResource`, `TagResource` and `UntagResource`.
- **Lifecycle policies:** they store and preview (`StartLifecyclePolicyPreview`, then `GetLifecyclePolicyPreview` until COMPLETE), but are never run. Up to release 1.0.1341 the text needed at least 100 characters, so the API pads a shorter one with spaces. Only `imageCountMoreThan` and `sinceImagePushed` pass the validation: `sinceImagePulled` is refused. The preview selects an image that matches any of a rule's prefixes or patterns; AWS needs a match with all of them.
- **Scanning:**
  - `StartImageScan` and scan on push run a basic scan. An Alpine image ends COMPLETE without a finding, and an image with BusyBox only or no operating system ends `FAILED` "UnsupportedImageError". The emulator holds no vulnerability data, so no scan reports a finding.
  - A second scan of the same image within 24 hours is `LimitExceededException`. An image that was never scanned is `ScanNotFoundException`.
  - `DescribeImages` carries no scan status, so the Images tab cannot show one.
- **Recorded only (out of scope):**
  - `ecr-public describe-repositories` answers.
- **AWS CLI:** the emulator refuses any other credentials ("Sign the request with the emulator credentials") and the CLI needs its CA (`--ca-bundle`): without it, "certificate verify failed: self-signed certificate". The emulator's `config` file names the CA by its path inside the container, so the command passes `--ca-bundle` with the host path.
