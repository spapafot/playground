# Playground design system

The visual language of Playground, taken from saved pages of the real AWS Management Console (kept private, because they hold account data). The goal is a UI as close to the console as possible, with its own name, logo and service icons.

Source of truth in code: `apps/web/src/theme/console-theme.ts` (Cloudscape token overrides) plus the scoped CSS next to it. When a value here and the code disagree, fix the code.

## 1. Foundation

- **Component library:** [Cloudscape](https://cloudscape.design) (`@cloudscape-design/components`), the same library the console is built with, plus `@cloudscape-design/board-components` for the Console Home board. Use a Cloudscape component whenever one exists; build custom components only for the global top bar, the footer and the content of dashboard widgets.
- **Theme:** the console's current light theme (body class `awsui-one-theme`). Warm grey neutrals, near-black primary buttons, a cool blue accent. There is no dark mode.
- **Density:** comfortable.
- **Texts of the components:** `App.tsx` loads Cloudscape's English texts once (`I18nProvider`). They name the icon buttons for screen readers ("Remove <option>", "Close popover"), so set such a label only where the console uses other words.

## 2. Branding rules

- No AWS logo, no "AWS Management Console" name, no Amazon Ember fonts. These are Amazon property.
- Product name is "Playground", with its own wordmark.
- The footer states that Playground is an independent community project, not affiliated with or endorsed by AWS.
- Service names ("Amazon S3", "Amazon SQS") are used descriptively, as the console does.
- Service icons: no official AWS icons (AWS allows them in diagrams, not inside software). Each service has one [Lucide](https://lucide.dev) glyph, copied from the `lucide-static` package into `apps/web/public/service-icons/<service key>.svg` with its `@license` comment kept and `stroke="currentColor"` (and any `fill="currentColor"`) set to the colour of the service's AWS category below. The Lucide license (ISC) sits next to them in `apps/web/public/service-icons/LICENSE`. One file serves every size. Use `ServiceIcon` / `serviceIconUrl` from `src/components`. Each new service adds a file, its `{ name }` entry in `SERVICE_ICONS` (with the source glyph in a comment) and sets `icon` on its definition. Icons are decorative (`alt=""`) next to a visible name. Show icons only where the console does.

  | AWS category                               | Colour    | Services                                                                           |
  | ------------------------------------------ | --------- | ---------------------------------------------------------------------------------- |
  | Storage                                    | `#7AA116` | S3                                                                                 |
  | Application Integration, Management Tools  | `#E7157B` | SQS, SNS, EventBridge, Step Functions, CloudWatch, CloudFormation, Systems Manager |
  | Databases                                  | `#C925D1` | DynamoDB, RDS                                                                      |
  | Security, Identity and Compliance          | `#DD344C` | IAM, Cognito, Secrets Manager, KMS, Certificate Manager, WAF                       |
  | Compute, Containers                        | `#ED7100` | Lambda, EC2, Lightsail, ECR, ECS                                                   |
  | Networking and Content Delivery, Analytics | `#8C4FFF` | API Gateway, VPC, Route 53, CloudFront, Kinesis, Data Firehose                     |
  | Artificial Intelligence                    | `#01A88D` | Bedrock, Bedrock AgentCore                                                         |
  | Front-end Web and Mobile                   | `#DD344C` | Amplify                                                                            |

## 3. Color

### Neutral scale

| Step | Hex       | Typical use                                                          |
| ---- | --------- | -------------------------------------------------------------------- |
| 50   | `#fcfcfc` | Primary button text on hover                                         |
| 100  | `#f9f9f9` | Page, top bar and toolbar background; primary button text            |
| 150  | `#f8f8f7` | Normal button hover                                                  |
| 200  | `#f3f3f1` | Dropdown item hover, neutral status background, normal button active |
| 250  | `#eeedeb` | Disabled input, grey badge, secondary divider                        |
| 300  | `#e3e1de` | Default borders and dividers                                         |
| 350  | `#cbc9c3` | Tabs divider                                                         |
| 400  | `#bab7b0` | Disabled text                                                        |
| 500  | `#949088` | Input and normal button border, link underline                       |
| 600  | `#6f6b63` | Secondary text, labels, placeholders                                 |
| 650  | `#4c4942` | Column headers, secondary headings, interactive icons                |
| 700  | `#3e3b35` | Normal button text, primary button hover                             |
| 800  | `#262420` | Primary button background                                            |
| 850  | `#201e1b` | Body text, links                                                     |
| 900  | `#1b1a17` | -                                                                    |
| 950  | `#161512` | Headings                                                             |

### Blue (accent, info)

| Step | Hex       | Typical use                                                                         |
| ---- | --------- | ----------------------------------------------------------------------------------- |
| 50   | `#f5f7ff` | -                                                                                   |
| 100  | `#dbe4ff` | Blue badge background                                                               |
| 500  | `#5c7fff` | Toolbar toggle while its panel is open                                              |
| 600  | `#295eff` | Accent: focus ring, active tab, active nav item, checked controls, link hover, info |
| 700  | `#003efa` | -                                                                                   |
| 800  | `#0033cc` | Info link hover                                                                     |
| 900  | `#001a99` | -                                                                                   |

### Status

| Meaning            | Text      | Background                                                        |
| ------------------ | --------- | ----------------------------------------------------------------- |
| Success            | `#00802f` | `#effff1`                                                         |
| Error              | `#db0000` | -                                                                 |
| Warning            | `#855900` | `#fffde5` (alert `#fcfadb`)                                       |
| Info               | `#295eff` | `#eaeffc` (banner, with `#295eff` left border and `#262420` text) |
| Inactive / stopped | `#6f6b63` | `#f3f3f1`                                                         |

### Semantic roles

| Role                                        | Value                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Page background                             | `#f9f9f9`                                                                                      |
| Container, table, popover, input background | `#ffffff`                                                                                      |
| Container border                            | 1px `#e3e1de`, no shadow                                                                       |
| Body text                                   | `#201e1b`                                                                                      |
| Secondary text, labels, counters            | `#6f6b63`                                                                                      |
| Heading text                                | `#161512`                                                                                      |
| Column header text                          | `#4c4942`                                                                                      |
| Link                                        | `#201e1b`, underlined 1px `#949088`, offset 0.25em; hover `#295eff`                            |
| "Info" link                                 | `#295eff`; hover `#0033cc`                                                                     |
| Primary button                              | background `#262420`, hover `#3e3b35`; text `#f9f9f9`                                          |
| Normal button                               | background `#f9f9f9`, border `#949088`, text `#3e3b35`; hover border `#6f6b63`, text `#201e1b` |
| Input border                                | `#949088`; focused `#295eff`                                                                   |
| Focus ring                                  | `#295eff`                                                                                      |
| Active tab underline                        | `#295eff`                                                                                      |
| Modal overlay                               | `rgba(0,0,0,.7)`                                                                               |
| Grey badge / blue badge                     | `#eeedeb` + `#201e1b` / `#dbe4ff` + `#295eff`                                                  |
| Green badge                                 | `#00802f` + `#ffffff`                                                                          |

## 4. Typography

- **Font:** Inter Variable (self-hosted), then `Roboto, Arial, sans-serif`. It stands in for the console's proprietary Ember Modern. Its contextual alternates (`calt`) are off everywhere (`theme/console-theme.css`): they draw an "x" between digits as "×", which breaks IDs.
- **Monospace:** `Monaco, Menlo, Consolas, "Courier New", monospace`.
- **Base:** 14px / 20px.

| Style                       | Size / line height | Weight | Notes                             |
| --------------------------- | ------------------ | ------ | --------------------------------- |
| Heading XL (page title)     | 24 / 30            | 500    | letter-spacing -0.02em            |
| Heading L (container title) | 20 / 24            | 500    | letter-spacing -0.015em           |
| Heading M                   | 18 / 22            | 500    | also the side nav title           |
| Heading S                   | 16 / 20            | 500    |                                   |
| Heading XS                  | 14 / 20            | 500    |                                   |
| Body M                      | 14 / 20            | 400    |                                   |
| Body S                      | 12 / 16            | 400    | footer, descriptions, constraints |
| Tab label                   | 14 / 20            | 600    |                                   |
| Button                      | 14 / 20            | 500    |                                   |
| Bold, active nav item       | -                  | 600    |                                   |

## 5. Shape, spacing, motion

- **Radius:** 4px for buttons, inputs, dropdowns, nav items and focus rings; 2px for containers, cards, alerts, banners and status labels; 16px for badges.
- **Borders:** 1px. Icon strokes 1.5px.
- **Shadows:** none on containers. Sticky banners only: `0 2px 4px rgba(0,0,0,.15)`.
- **Spacing scale:** 2, 4, 8, 12, 16, 20, 24, 32, 40 px.
- **Component spacing:** containers 20px horizontal, header 12px top / 8px bottom; table cells 8px vertical, 20px horizontal; buttons 12px x 4px; inputs 30px tall; nav items 30px tall; page content 24px horizontal; grid gutter 20px.
- **Motion:** 90ms, 135ms, 180ms with `cubic-bezier(.165,.84,.44,1)`.

## 6. Page layout

```text
+--------------------------------------------------------------+
| Top bar (48px, #f9f9f9, 1px bottom border)                   |
+--------------------------------------------------------------+
| Toolbar: nav toggle | breadcrumbs       info icon (41px)     |
+-----------+--------------------------------------------------+
| Side nav  | Flashbar (notifications)                         |
| 280px     | Page header: title + Info, actions (primary last)|
| white     | Content: containers, tables, tabs                |
+-----------+--------------------------------------------------+
| Footer (about 35px, 12px text, 1px top border)               |
+--------------------------------------------------------------+
```

- **Top bar, left to right:** Playground wordmark (links home) and a divider, Services grid button (50px), search (max 540px, 30px tall), then on the right, separated by short 1px dividers (`#e3e1de`, 32px tall):
  - Emulator connection status ("Connected", "Connecting", "Disconnected").
  - "Help & support" icon button (50px): opens the page's help panel and links to the AWS Emulator and AWS documentation.
  - Region menu: the region name ("United States (N. Virginia)"), 12px weight 500, `#4c4942`, 12px caret. Its list is read-only: the emulator runs in one Region. On the pages of a global service (IAM, Route 53, CloudFront) it reads "Global".
  - Account menu with the console's two-line label: the account ID in bold on top, the emulator endpoint (`127.0.0.1:9297`) below where the console names the signed-in role. The menu shows the account ID (`0000-0000-0000`), the identity whose keys Playground uses ("IAM user", "Assumed role", "Federated user", or "Signed in as" for the root user), Region and endpoint, with copy buttons.
  - Dropdowns hang from the bar's bottom border, white with a 1px border and 8px bottom corners.
  - Narrow windows, built without a capture: up to 840px only the logo's symbol shows and the items stand closer. Up to 688px, where Cloudscape's panels start to cover the page, the connection status, the endpoint and the Region menu go away too (the account menu names the Region, and a lost connection shows as a warning), and the dropdowns open at the right edge of the window. The bar fits down to 320px.
- **Left out of the top bar:** the console's 4px account-colour strip (it shows the signed-in account's colour; Playground has no accounts to colour), and the assistant, CloudShell, notifications and settings buttons, because Playground has nothing behind them.
- **Toolbar:** on every page, Console Home included: the side navigation toggle (`#5c7fff` background while open), breadcrumbs on service pages, and the info icon on the right that opens the help panel. The help panel shows the page's default help (Console Home, or the service's description and what Playground supports); an "Info" link can replace it with topic help until the user leaves the page.
- **Topic help:** the text of an "Info" link sits in `apps/web/src/shell/help-topics/<service id>.ts` under the `topic` of the link (capitals and "- optional" do not matter; `common.ts` holds the topics that every service shares). One to three plain sentences in our own words: what the setting does, when to choose it, what cannot be undone. A topic without a text, such as the name of a resource, shows the default help. Add a text with every new "Info" link: `topic-help.test.tsx` lists the missing ones.
- **Side nav:** service name as title (links to the service's main page), then only the items Playground supports for that service. Active item is `#295eff`, weight 600. Form pages open with it closed, as in the console (`closesNavigation` on the route). Console Home opens with it closed too; there it lists the services by category. Up to 688px it covers the page, so every page opens with it closed: the toggle opens it, and the next page closes it again (`use-narrow-screen.ts`). Inside one resource the console swaps in that resource's own sections (an API Gateway API, for example): a route sets `sideNavigation`, a component that can load data such as the resource name and renders its items through the shell, so the header, active link and link handling stay the same.
- **Services menu:** "Recently visited", "Favorites" and "All services", then the console categories that have at least one Playground service (`category` on the registry entry). It opens on "Recently visited" (up to 15 services); "All services" on Console Home opens it on that section. The star in front of a service adds it to the favorites; an empty star shows only on hover and focus. Both lists are kept in `localStorage` (`playground.recentlyVisitedServices`, `playground.favoriteServices`). The favorited star and the texts of the empty lists are built without a capture.
- **Search:** from a saved console page of 2026-12-28. The box shows "[Alt+S]" while it is empty; Alt+S focuses it from anywhere but a dialog. The results hang below it in a panel 940px wide: the categories "Services" and "Features" on the left (200px, the current one blue with a line), the results in cards on the right (1px `#bab7b0`, 2px corners, 8px apart, headings 18px weight 500).
  - A service card has the 40px icon, the name as in the Services menu, the description, and the star of the favorites. A feature is a link of a service's side navigation, with "<Service> feature" under its name; a link to the home page of another service is not one. Each group shows three results; "Show more" adds 20.
  - The first result has the blue border, and Enter opens it. The arrow keys and the pointer move the border. A service that the user goes to also shows "Top features": the first five pages of its side navigation without its home page.
  - A service is also found by what its short name stands for, such as "Elastic Compute Cloud". An empty box lists every service. Escape closes the panel, and a second one clears the text.
  - The results are the `option`s of a `listbox` that owns them with `aria-owns`, because a card also holds buttons and links, which a listbox must not contain.
  - Up to 1200px the panel stands 16px from the right edge of the window. Up to 688px the open search takes the whole top bar, with a "Cancel" button, and the categories stand above the results.
  - Left out, because Playground has nothing behind them: the assistant, the categories Documentation, Knowledge articles, Marketplace, Blog posts and Tutorials, and "Were these results helpful?".
- **Breadcrumbs:** service name, then resource path. The last crumb is the current page. A crumb that needs loaded data ("`<name>` (`<id>`)") comes from the route's `breadcrumbGroup` component.
- **Browser title:** `<Page> | <Service> | us-east-1`, or `<Page> | IAM | Global` for a global service (`GLOBAL_SERVICE_IDS` in `apps/web/src/shell/regions.ts`).

## 7. Page patterns

### Resource list

- Table inside a container, title with a counter in parentheses, e.g. "Queues (3)", and an "Info" link where the console has one.
- Actions on the right of the title, in the console's order, primary action last. Refresh is an icon-only button and comes first.
- Text filter under the header on the left; pagination and the preferences cog on the right.
- EC2 lists use the console's property filter instead: Cloudscape `PropertyFilter` through `useEc2Collection` (`apps/web/src/services/ec2/components/use-ec2-collection.tsx`). The hook bundles filtering, sorting, pagination and selection (kept across refetches), with the console's filter texts, each list's own placeholder (for example "Filter Instance by attribute or tag (case-sensitive)") and a "No matches" state with "Clear filters". Spread its `propertyFilterProps`, `collectionProps` and `paginationProps` on the three components.
- Row selection matches the console (single or multi per screen). Actions that need a selection stay disabled until there is one.
- Resource names are links to the detail page.
- Empty state: bold "No <resources>", a one-line description, and the create button.

### Split panel

- EC2 lists show the selected row's details in a split panel at the bottom of the page, as the console does. The shell owns the panel; a page fills it with `useSplitPanel(panel)` from `apps/web/src/shell/split-panel.tsx`.
- Call the hook on every render with the current content: `{ header, content }` plus the optional `headerActions`, `headerDescription`, `headerInfo`, `headerBefore` and `ariaLabel`, or `null` for no panel. The panel goes away when the page unmounts. The hook returns `isOpen` and `setOpen`, for pages that open the panel when a row is selected.
- `position: 'side'` docks the panel at the right side, where the page next to it stays usable: the panels of a web ACL and "Edit record" of Route 53. `size` is the part of the window that it takes at first (0.5 for half; Cloudscape's own default is a third), until the user drags it. `hidesPreferences` leaves out the gear, where the console has none; the panel then stays where the page puts it.
- `closesNavigation: true` closes the side navigation while the panel is open, as the console does with the panels of a web ACL: half of the window is too narrow for a list next to an open side navigation. When the user opens the side navigation again, it stays open until the panel closes. After that it is as the user had it before.
- The content of a panel stays mounted when the panel moves between the side and the bottom, by the gear or because the window gets narrow, so input and the focus stay. It starts anew when another page opens a panel or when the page gives the content another `key`. A page that mounts itself anew, as the prompt builder does after a save, sets `contentKey` to keep it. For this the shell renders the content through a portal: it gets the contexts of the shell, not those of Cloudscape's panel. An error in the content shows in the panel and leaves the page alone; the next row, with another header, starts anew.
- A panel whose content has its own address sets `onClose`, which runs when the user closes the panel, and takes the panel out of the address there. Keep such an address in the query of the list page: a new path would mount the page anew, and the list would lose its filter and place.
- Nothing selected: header "Select a <resource>" and a one-line hint ("Select an instance above to see its details."). Several selected: "<n> instances selected". One selected: header "<id> (<name>)", then the resource's tabs, the same components as its detail page. Tabs without emulator data stay out, as on the detail page.

### Resource detail

- Page title is the resource name. Action buttons on the right, destructive ones before the primary.
- "Details" container with key-value pairs in columns; values that users copy (ARN, URL) get a copy button.
- Tabs below for sub-resources and settings. Only tabs backed by emulator data are shown.

### Create / edit form

- Full-page form, not a modal. Breadcrumb ends in the action name ("Create bucket").
- One container per topic; rarely used settings sit in collapsed expandable sections.
- Each field: label, optional description above the control, constraint text below it, inline error text in `#db0000`.
- Footer: "Cancel" (link button) then the primary action, right-aligned.

### Saves and changes made elsewhere

The CLI, an application or a second tab can change a resource while its form is open. A save must not undo that, and must not drop a stored setting that the form does not show.

- **One page per resource.** The shell mounts a page anew when a parameter of its path changes, and a form page (`closesNavigation`) also when one of its query changes. A form therefore never keeps the state of the last resource, and needs no `key` for that. A page that changes such a parameter itself while it is open names it in `innerParams` of its route (the resource tree of a REST API, "Explore items", the mode of Create VPC), and gives the part that belongs to one item a `key`. A page that takes its subject from the router state (the S3 object actions) keys its content by `location.key`, because the address does not name the subject.
- **Fresh start:** a form that edits a resource waits for `freshData(query)` (`apps/web/src/api/fresh-data.ts`), because the cache can hold an old state. It keeps the state that it opened with and compares with that, never with the live query. `OpenedForm` (`openedWith`) holds that state for a dialog or a form that gets it from a live query.
- **Only the changes:** where AWS keeps a field that a request leaves out, the form sends `changedFields(loaded, edited)` (`apps/web/src/utils/changed-fields.ts`). A save without a change sends nothing.
- **Settings that AWS replaces as a whole** (a policy, a list of rules, a configuration): the API reads the current state, puts the user's changes on top and keeps every field that the form does not know. Where that is not possible, the page sends the opened state as `loaded`, and the API compares it with `assertLoadedState`, `assertLoadedPolicy` or `applyListEdit` (`apps/api/src/services/shared/loaded-state.ts`). An older state gets a 409 `ChangedSinceOpened`.
- **After that 409:** the form keeps what the user typed and shows a `ChangedElsewhereAlert` (`ChangedPolicyAlert` for a policy, with the stored text). `useLoadedState` takes over the new state, so that a second save goes through on purpose.
- **A form of many fields where AWS replaces everything:** the page sends its fields and the opened ones as `loaded`, and `mergeEdit` (`apps/api/src/services/shared/merge-edit.ts`) puts the difference on top of the current state. `assertNotChangedByBoth` refuses it when a document, a list or a group of fields changed on both sides. `editBody` lets a stored value pass that the form's own check would refuse. In the page, `useEditForm` (`apps/web/src/api/use-edit-form.ts`) takes over the new state after the 409: untouched fields show the new values, changed ones stay, and `ChangedFieldsAlert` names the stored values that the next save replaces. When the form has to drop something that the user entered, such as the sources of a source type that is another one now, its `notes` say what is gone.
- **A single field** that the user changes, such as a description or a retention, wins without a warning. A text, a list or a group of fields that changed on both sides gets the 409.
- **Values that depend on each other are one unit** (`units` of `mergeEdit`, the groups of `reapplyFields`): a cron expression with its time zone, a start with its end date, a target resource with its role, input, retry policy and dead-letter queue, a resource type with the settings that belong to it. Only independent values are merged one by one. When the user changes any part of a unit and any part of it was changed elsewhere, the save gets the 409, and the next one stores the unit as the form shows it: what a review step shows is what is stored. A target that was removed or replaced elsewhere gets the 409 with a sentence that says so, and is never added back without it.
- **Stored values in the way of the form:** the opened state goes back as it is stored, not as the form writes it (`keepStored` in `apps/web/src/utils/edited-form.ts`). A stored value that the form's check would refuse does not block another change (`errorsOfChanges`).
- **Tags:** the form edits `editableTags(tags)`, shows the tags of AWS with `ReservedTags`, and sends its tags with `loaded`. The API saves the difference with `diffTags`, with `saveTags` where removing and adding are two calls, or with `applyTagsChange` where one call replaces them all (`apps/api/src/services/shared/save-tags.ts`). Each tag is a single field, and so is each environment variable: a value that the user typed wins, also over a removal elsewhere, and the keys that they left alone stay as they are in AWS.
- **Several calls for one save:** undo the finished steps with `withRollback`, or with `withReportedRollback` when the user has to know what stayed (`apps/api/src/services/shared`).
- **A refused save** is shown where the user looks: at the field, in the dialog (`error` of `FormModal`) or above the buttons of a long form.

### Console Home

- A Cloudscape board (`Board` + `BoardItem`) in a centred column of at most 1280px (`contentType="dashboard"`). Rows are 96px with 20px gaps; a wide window has 4 columns.
- Page header: "Console Home" with "Info", then "Reset to default layout" (normal) and "Add widgets" (primary, with a plus icon).
- Each widget has the console's chrome: drag handle, h2 title with "Info" (opens topic help in the help panel), optional header actions, a "More actions for <title>" menu with "Remove", and the resize corner. Handle labels are copied from the capture ("Drag handle for <title>").
- "Add widgets" opens a dialog that lists the removed widgets with checkboxes (the console drags them from a palette). "Reset to default layout" restores the default widgets and positions.
- The layout is kept in `localStorage` (`playground.consoleHomeLayout`). Reading it never fails the page: blocked storage or invalid data falls back to the default layout, and unknown widgets are skipped.
- Widgets show only real emulator data; the console's Cost, Applications and Welcome widgets are left out.
  - **Recently visited** (2 columns, 4 rows): two columns of 41px rows with a divider under each, filled column by column; the 24px service icon (no tile) and the service's console name ("Simple Queue Service", "S3"). "All services" in the header opens the Services menu.
  - **Resources** (2 columns, 5 rows): "Region: United States (N. Virginia)" under the title, then a borderless table "Service", "Resource type", "Count" for every registered service from `GET /api/services`; "-" when a count is unknown.
  - **Emulator health** (2 columns, 4 rows), laid out like the console's AWS Health widget: sections divided by 1px lines, each with a secondary label, a 24px value and a right-aligned secondary note. Status (large status icon and text, "Last checked <time>"; the error in red when disconnected), Endpoint, Region (note: the region name), Account ID. Footer link "Go to AWS Emulator".

### Destructive actions

- Always confirmed. Simple cases use a modal with "Cancel" and a primary button; the console's typed confirmations ("To confirm deletion, type ...") are kept where the console has them.
- On success: return to the list and show a green flash message.
- Open the dialog from state that holds the resource to delete, not from the table selection: the refreshed list drops the row, and a dialog that goes with it never shows its message. Render the dialog on the page, not in a table or panel that an empty list replaces.
- The page of a deleted resource stays up until the next page is ready. Drop its queries with `removeQueriesOnceUnused` or `refreshAfterDelete` (`apps/web/src/api`), so the page does not ask for it again and get a 404.

### Feedback states

| State                       | Presentation                                                              |
| --------------------------- | ------------------------------------------------------------------------- |
| Loading                     | Table loading text / spinner inside the container                         |
| Empty                       | Empty state as above                                                      |
| Error                       | Red alert with the message and a "Retry" button                           |
| Unsupported by the emulator | Blue info alert "Not supported by the emulator"; the action stays visible |
| Emulator disconnected       | Page-level warning alert, top bar status and Emulator health turn red     |
| Action result               | Flashbar message: green for success, red for failure, dismissible         |

Messages stay in view while a long page scrolls. Up to three are shown in full, such as the success and the failures of one action; more fold into one bar.

### JSON

- Read-only JSON (policies, message bodies, attributes) in a monospace block with a copy button (`JsonBlock`).
- Editable JSON uses `JsonEditor`, the Cloudscape code editor with ace loaded on first use. It shows the JSON syntax error under the editor; `language="text"` turns that off for free-form bodies.

### Spacing

- Give each item its own place in `SpaceBetween`, `ColumnLayout`, `Grid` and `ControlGroup`. Cloudscape keeps a fragment as one child, so the items in it lose their gaps. Group conditional or mapped items in a nested `SpaceBetween` with the size and direction of the outer one. Return null instead of a nested `SpaceBetween` without items: it leaves a second gap. A guard in the web test setup fails every test that renders such a fragment or an empty group. Another one fails a test when Cloudscape prints a warning about how a component is used.

### Dates

- Pass `locale={DATE_LOCALE}` (`apps/web/src/utils/date-locale.ts`) to every `DatePicker`, `DateRangePicker` and `Calendar`. They reject some locales that browsers report, such as `en-150`.

### Shared components

Use these from `apps/web/src/components` before writing a new one: `CopyableValue`, `CertificateArn` (the ARN of a certificate with a link to ACM), `CertificateSelect` with `CertificateActions` as the secondary control of its form field, `FormActions`, `ErrorOpenedSection` (an expandable section that opens for an error in it and stays open while the user corrects it; `expanded={isOpen || hasError}` closes it at the first correct character), `NotFoundState`, `TagsEditor`, `TagsTable`, `JsonEditor`, `JsonBlock`, `TypedConfirmationModal`, `TablePreferences` (optional wrap lines and page sizes), `EmptyState`, `LoadingState`, `ActionLink` (an underlined link that opens a dialog or runs an action; a Cloudscape `Link` without an address looks like a button), `ResourceErrorAlert`, `InfoLink`, `AmountWithUnitField`, `ServiceIcon`, `MetricChart`, `MetricTimeRangeControl`, `CertificateSelect` (the account's ACM certificates; only issued ones can be chosen), `LambdaFunctionField` (a function picker that falls back to typed text; `valueAs` picks ARN or name), `StreamField` (the same for a Kinesis data stream or a Firehose stream, by ARN; a stream that can't take the records is in the list with the reason, and can't be chosen), `ArnLink` (an ARN that leads to the page of its resource), `WebAclField` (chooses a regional web ACL; one that is in use stays chosen when the list doesn't have it or can't be loaded), `WebAclLink` (the name of a web ACL that leads to its page), `ResourceTable` (a resource list with search, sorting, pages, preferences and row actions; `inlineEdit` saves a cell that is edited in place, such as Name: send only the edited value, not the whole resource; `hidesRefresh` for a part of one resource, such as the rules of a policy; `hidesPages` for a short list whose rows can be moved, so that a moved row stays visible and selected), `DeleteResourceModal` (the typed confirmation for one resource with its success and error messages), `FormModal` (a dialog with "Cancel" and a primary button; pass it why the last save failed as `error`, made with `dialogFailure`, because a flash message would stand behind the dialog), `DialogError` (the same error for a dialog that is not a `FormModal`), `DateTimeField` (a date and a time; the form decides the time zone), `ChangedElsewhereAlert` and `ChangedPolicyAlert` (a save that was refused because the setting changed meanwhile), `OpenedForm` (passes the state that a form was opened with to its children, also when the live state changes), `ReservedTags` (the tags of AWS, above a `TagsEditor`), `ResourceCount` (a linked resource count on a service dashboard), `ResourceMapGraph` (`resource-map/`: columns of linked resources with connector lines; hovering, focusing or pressing one highlights its chain), `focusInvalidField` (moves the focus to the first field with an error, for an answer of the API that belongs at a field).

For a test page or an editor with panes side by side use `PaneLayout` with `Pane` and the hook `usePanes`, inside a `.pane-frame`: the panes fill the window, each scrolls by itself, a handle resizes them, and a narrow window shows one at a time. A page without a heading puts its controls above the panes in a `.pane-toolbar`, inside a `.pane-frame--with-toolbar`.

A page with unsaved input that no form holds, such as a side panel or a new order of rows, uses `useLeavePageGuard` (`apps/web/src/shell/use-leave-page-guard.ts`): it holds a link to another page until the user has answered a question, and lets the browser ask before a reload.

A button that saves outside `FormActions` and `FormModal` goes inside `DoubleClickGuard`, as theirs does: it drops the second click of a double click, which would otherwise create two resources. For a wizard use `FormWizard` instead of Cloudscape's `Wizard`: the second click of a double click on "Next" can land on the button that saves. When a step before the last one saves something too, name it with `firstSavingStepIndex`.

### Metric graphs

- `MetricChart` draws CloudWatch-style time series (Cloudscape `LineChart`, UTC ticks, optional threshold lines, `yDomain` for a fixed y axis). Its empty state is the console's "No data available." / "Try adjusting the dashboard time range."
- Every API route that returns metric data answers with `MetricSeries` (`{ id, label, points: [{ timestamp, value }] }`, ascending), so any page can graph it.
- `MetricTimeRangeControl` is the console's "1h 3h 12h 1d 3d 1w" control; `metricTimeWindow()` (`metric-time-range.ts`) turns a range into start, end and the period to aggregate by (60 s up to 3h, 300 s up to 1d, 900 s for 3d, 3600 s for 1w).
- Charts load only on lazy pages, so the main chunk does not grow.

EC2 has its own shared components in `apps/web/src/services/ec2/components`:

- `useEc2Collection`: the property filter list hook (see "Resource list").
- `Ec2StateIndicator`: the state of an instance, volume, load balancer or Auto Scaling resource, capitalised as captured ("Running", "In-use"), with the matching status icon.
- `ManageTagsModal`: "Manage tags" for any EC2 resource ID, saved through `PUT /api/ec2/tags/:resourceId`.
- `MetricsContainer`: the graphs of a Monitoring tab, three in a row, under the time range and refresh controls, with loading, error and empty states.
- `VpcSelect`, `SubnetSelect`, `AvailabilityZoneSelect`, `SecurityGroupMultiselect`: the network pickers of the create and launch forms, read from `/api/ec2/network/*`, with the console's "No preference" option and a zone limit (`zoneNames`) where the form needs them.
- `lookupStatusProps` (`network-select-status.ts`): the loading, error and Retry props the network pickers share.
- `renderWithProviders` (`ec2-component-test-utils.tsx`): renders a component with the query client, router and notifications in tests.

### Amplify pages

The Amplify Hosting console is not Cloudscape below the top bar: it is built on Amplify UI React with Mantine and CodeMirror. Playground copies it with its own kit in `apps/web/src/services/amplify/ui/` (spec: `docs/screens/amplify.md` "Design system").

- **Layout:** the service sets `layout: 'standalone'` on its definition. The shell then renders Playground's top bar, the disconnected warning, the page and the footer, with no Cloudscape app layout, side navigation, breadcrumbs, help panel or flashbar. Each page draws the Amplify header, crumbs and navbar itself (`AmplifyLayout`, `AmplifyCreateLayout`).
- **Theme:** `@aws-amplify/ui-react` with the console's theme rebuilt from the saved pages as `createTheme` tokens (primary purple `#7551c2`), with Playground's font (Inter) in place of Amazon Ember. Its CSS custom properties are scoped to `[data-amplify-theme="amplify-console"]`. The token values match every token the 34 saved pages use (checked 2026-12-09), the font excepted; fix a colour or size through the theme, not page CSS. Elevated cards carry the console's 3 px border and no shadow.
- **No CSS leakage:** CSS that a page loads stays loaded after the user leaves it, so nothing the kit loads may style an element outside the Amplify wrapper. Import only the per-component `@aws-amplify/ui-react/styles/<component>.layer.css` files, never `styles.css`, `styles.layer.css`, `base` or `reset` (they style `html`, `body` and `*`); the kit rebuilds the base rules scoped to the wrapper. Every kit selector starts with the wrapper.
- **Cascade:** Amplify UI's per-component files sit in `@layer amplify.components` below a scoped `@layer amplify.base`. Playground's global normalize rules are unlayered and would beat them, so the kit's first rule is `[data-amplify-theme="amplify-console"] [class*='amplify'] { all: revert-layer }`; the kit's own rules come after it. Within the components layer, equal-specificity rules are decided by file order, so `amplify-styles.ts` imports the component files in the order of Amplify UI's bundled `styles.layer.css` (a test checks it; alphabetical order stretches checkboxes). Kit elements use a `playground-amplify-` prefix and set their own `display`, because Amplify's base rule unsets every element whose class contains "amplify".
- **Mantine pieces are hand-built** (Playground does not add Mantine): the stepper, the navbar and nav links, the toast and the mantine-react-table look of some tables.
- **Chunks:** only Amplify's lazy pages import the kit, so Amplify UI and CodeMirror stay out of the main chunk. The service definition never imports `ui/`.
- **Icons:** Lucide glyphs inlined in the kit's `Icon` map (`lucide-static` has no brand marks, so Git providers get generic Git glyphs and S3 a storage glyph). No provider or framework logos.
- **Metrics:** the console embeds a CloudWatch dashboard (Cloudscape) there, so the Metrics page uses `MetricChart`.
- **Kit components** (`ui/index.ts`): `AmplifyLayout` (header, crumbs, app or branch navbar), `AmplifyCreateLayout` (stepper), `PageHeading`, `AmplifyDialog` (native `<dialog>`, as wide as its content up to 700 px; focus a field with `data-autofocus`), `SelectableCard` and `SelectableCardGroup`, `DeploymentCard`, `StatusLabel`, `CardField`, `CopyCode`, `CodeEditorCard` (CodeMirror 6 in its own chunk, sized to its content like the console's), `LogOutput`, `AmplifyTable` (`tanstack` and `mrt` looks), `SidePanel` (a region that takes focus and closes on Escape), `useAmplifyToast` (survives navigation between Amplify pages), `ExternalLink` (no icon unless `icon`: the console shows it only on a branch's deployed URL), `Icon`, `UnsupportedState`, `ErrorState` (shows the unsupported state for a 501) and `LoadingState`. Pages never use Cloudscape components, except `MetricChart` on Metrics.

## 8. Writing

- Sentence case for titles, buttons and labels ("Create bucket", not "Create Bucket").
- Buttons are verb + noun. Destructive buttons name the action ("Delete", "Purge", "Empty").
- Counts in parentheses after a table title. A missing value is shown as "-".
- Dates: the console's format for that screen (for example "November 14, 2026, 10:48:42 (UTC+02:00)").
- Use "-" where a dash is needed; no em dashes.

## 9. Adding a screen

1. Find the matching saved console page and note its date in the screen's spec under `docs/screens/`.
2. Compose it from Cloudscape components following the patterns above; copy labels verbatim from the capture.
3. Show only fields and actions the emulator supports.
4. Cover loading, empty, error and unsupported states.
