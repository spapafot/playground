# AWS Amplify Hosting: Hosting and Monitoring pages (area spec)

The app's Hosting and Monitoring sections: Access control, Build notifications, Custom domains, Custom headers and cache, Rewrites and redirects, Firewall, Access logs, Alarms and Metrics. `amplify.md` holds the shared chrome (Amplify header, breadcrumbs, the app navbar), the design system, the routes table and the emulator probe. Labels are verbatim from the saved console pages (2026-12-08) unless marked "(convention)". Values of the captured app are placeholders: `<app name>`, `<app id>`, `<branch name>`, `<site URL>` (`https://<branch name>.<app id>.amplifyapp.com`), `<default domain>` (`<app id>.amplifyapp.com`).

In the navbar, "Access control" and "Firewall" sit under "Hosting", but their crumbs say "Security: ...". Every page below sets the active nav item named in its section.

**Built without a capture** (convention-based sections below):

- The domain setup steps after "Check domain availability", and the domain card's actions.
- Build notifications with rows (populated table).
- Alarms with rows (populated table), and the "Existing" SNS topic choice in Create alarm.
- The Firewall page (`.../firewall`) in both states: not enabled (not captured) and enabled; the IP address and country fields of Add firewall; "Use existing WAF configuration".
- Access control with a restricted branch, and "Manage access for all branches" checked.
- The "Examples" side panel of Manage rewrites and redirects (closed in the capture) and the "Metrics definitions" content (collapsed, not in the page).

**Left out on purpose:** "Investigate with AI - new" on Metrics.

**Tables:** `tanstack` is the Amplify table (sort button and resizer per header, "Rows per page" select 5 to 100 with default 15, pager with previous, page number, next). `mrt` is the mantine-react-table look (sort action icons with up and down arrows, empty text "No records to display" in grey italics centered, "Rows per page" select, pager "First page", "Previous page", page numbers, "Next page", "Last page").

## Access control (capture 15)

- Console `/amplify/apps/<appId>/access`, Playground `/amplify/apps/:appId/access`. Document title "Access Control | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Security: Access control". Active nav item "Hosting" > "Access control".
- h1 "Manage access control"; "Manage access" (primary, pencil icon) on the right, to Manage access.
- Secondary text "Restrict access to your branches with a username and password." with "Learn more" (external).
- **Table** (look `tanstack`, no selection, no search): "Branch", "Access setting", "Username", "Password".
  - Captured row: `<branch name>`, "Publicly viewable", "-", "-".
  - Restricted branch (convention): "Restricted - password required", "-" for the username and "********" for the password. The console shows the username, but the emulator returns stored credentials only as a one-way hash, so Playground cannot read the username back (`amplify.md`). A restricted branch without stored credentials (possible through the API only) shows "-" for the password too.
  - With access managed for all branches (app-level basic auth), every row shows that setting (convention).

## Manage access (capture 16)

- Console `/amplify/apps/<appId>/access/edit`, Playground `/amplify/apps/:appId/access/edit`. Document title "Edit Access Control | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Security: Access control" (link) > "Manage access control". Active nav item "Access control".
- h1 "Manage access control", the same secondary text and "Learn more".
- Checkbox "Manage access for all branches" (unchecked).
- **One row per branch**, four equal columns: "Branch" (disabled text input with the branch name), "Access settings" (select: "Publicly viewable", "Restricted - password required"), "Username" (text input), "Password" (password input).
- **All branches checked (convention):** the branch rows are replaced by one row whose "Branch" input reads "All branches"; it sets the app's basic auth instead of each branch's. Saving it turns each branch's own protection off; with "Restricted - password required" it also clears the branches' stored credentials, because the emulator checks a branch's stored credentials before the app's even when the branch's protection is off (`amplify.md`). Unchecking it later needs a new username and password for each branch made restricted again.
- Validation (convention): with "Restricted - password required", "Username" and "Password" are required ("Required") unless the branch (or the app, for all branches) already has stored credentials. Saved credentials are never shown again: both fields stay empty, both empty keep the stored credentials, and a new username needs a new password (the emulator stores them together). A username cannot contain ":". Playground shows the placeholder "Unchanged" in both fields when credentials are stored.
- Footer (divider): "Cancel" (link button), "Save" (primary). `UpdateApp` (`enableBasicAuth`, `basicAuthCredentials`) or `UpdateBranch` per branch; toast "Successfully updated access control." on Access control (convention).
- **Save:** only the branches that were changed are sent, with the state the page was opened with. A save without a change closes the form and sends nothing. When one of those branches, or the setting for all branches, was changed elsewhere meanwhile, nothing is saved: the form stays open with the typed rows, the other rows show the new state, and a warning names what a second "Save" replaces. It also names the edited branches that were deleted meanwhile.

## Build notifications (capture 17)

- Console `/amplify/apps/<appId>/notifications`, Playground `/amplify/apps/:appId/notifications`. Document title "Build Notifications | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Notifications". Active nav item "Build notifications".
- h1 "Build notifications"; "Manage notifications" (primary, gear icon) on the right.
- Secondary text "Add email notifications to notify stakeholders when a build succeeds or fails." with "Learn more" (external).
- **Table** (look `mrt`): "Branch", "Deliver to", "Status". Empty: "No records to display". Footer: "Rows per page" (15), no pager while empty.
- **Populated (built without a capture):** one row per email and branch: "Branch" (`<branch name>` or "All branches"), "Deliver to" (the email address), "Status" ("Pending confirmation" or "Confirmed", from the SNS subscription, convention). "All branches" rows come first, then the branches in name order. How the emulator stores notifications is in `amplify.md`.
- **Where Playground keeps them (convention):** one SNS topic per scope, `amplify-<app id>` for "All branches" and `amplify-<app id>_<branch name>` for one branch (a branch name with characters a topic name cannot hold gets a short hash), each with email subscriptions; a branch's `enableNotification` is on when a row covers it. Not a single topic with filter policies: SNS hides a pending subscription's ARN, so its filter policy could not be read back, and refuses to unsubscribe it. The emulator sends no email, so every row stays "Pending confirmation".

## Manage notifications (capture 18)

- Console `/amplify/apps/<appId>/notifications/edit`, Playground `/amplify/apps/:appId/notifications/edit`. Document title "Edit Build Notifications | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Notifications" (link) > "Manage notifications". Active nav item "Build notifications".
- h1 "Manage notifications", the same secondary text and "Learn more".
- **Rows**, each: "Email" (text input, placeholder "example@email.com"; error "Email is required" when empty, shown in the capture on the empty first row), "Branch" (search combobox with a search icon, no placeholder; options: "All branches" and the app's branches, convention), and a trash icon button (aria label "Remove").
- "Add new" (full-width normal button, plus icon) adds a row.
- Footer (divider): "Cancel" (link button), "Save" (primary). Invalid email (convention): "Enter a valid email address." Toast "Successfully updated notifications." on Build notifications (convention).
- Save sends the rows with the ones the page was opened with, and only the difference is applied, so an email or another subscription that was added to a topic elsewhere stays. When an email that the user changed was removed elsewhere, the save is refused (409), and the warning names the emails that saving again adds and removes. A save without a change sends nothing.
- Removing a pending email replaces its scope's topic (delete, create, subscribe the kept emails again), since SNS cannot unsubscribe it; a confirmed one is unsubscribed. A topic that also has a confirmed subscription or one that is not an email is never replaced: the save is refused and says so. A topic is deleted only when its last subscription leaves.

## Custom domains (capture 19)

- Console `/amplify/apps/<appId>/domains`, Playground `/amplify/apps/:appId/domains`. Document title "Custom Domains | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Domain management". Active nav item "Custom domains".
- h1 "Custom domains"; "Add domain" (primary) on the right.
- Secondary text "Use your own custom domain with free HTTPS to provide a secure, friendly URL for your app. Register your domain on Amazon Route53 for a one-click setup, or connect any domain registered on a 3rd party provider." where "Amazon Route53" is an external link (Playground: the hosted zones of its Route 53, in a new tab).
- **One card per domain** (`amplify-card--elevated`). The first card is the default domain:
  - h2 "amplifyapp.com" with a count badge (number of URLs, "1"). Playground keeps the title "amplifyapp.com" while its rows list the branches' Playground site URLs.
  - "Status" label, then "Available" as a large green status with a check icon.
  - **Table** (look `mrt`, inside the card): "URL", "Branch", "Redirects to". Row: `<site URL>` (plain text), `<branch name>`, "-". Footer "Rows per page" (15) and the full pager (first, previous, "1", next, last).
- **Custom domain card (built without a capture):** h2 the domain name, the badge, "Status" with the capitalised `domainStatus` (for example "Creating", "Requesting certificate", "Pending verification", "In progress", "Available", "Failed"; convention), the same table with one row per subdomain (`https://<prefix>.<domain>` or `https://<domain>`), and an "Actions" menu on the card: "Manage subdomains", "Delete domain" (convention). Delete opens a dialog "Delete domain?" with "Cancel" and "Delete" (destructive); toast "Successfully deleted <domain>."
  - "Failed" shows the `statusReason` under the status (convention). In the emulator a reserved name (`example.com`, `.test`) without a public hosted zone fails after about a second with the certificate's "additional verification" reason; any other domain stays "Pending verification" (`amplify.md`), so the card keeps polling. Under "Pending verification" the card says so: "The emulator does not finish the verification, so the domain stays in this state."
  - "Redirects to" shows the target of a 301 or 302 rewrite rule whose source is the row's URL (the root redirect below), else "-".
  - **"Manage subdomains" (built without a capture):** a dialog "Manage subdomains" with the domain name, the domain's subdomain rows ("Subdomain", "Branch", "Remove") and "Add new", as on the domain setup below; footer "Cancel", "Save" (primary). Save sends `UpdateDomainAssociation` with the rows, then closes with the toast "Successfully updated <domain>.". It sends the rows with those that the dialog was opened with, and only the difference is applied; a subdomain with its branch is one unit: when one that the user changed or removed was changed or removed elsewhere, the save is refused (409), and the warning names what saving again replaces and adds. The emulator does not implement it yet: Save answers 501 and the dialog shows the "Not supported by the emulator" state. The action works without a Playground change once the emulator implements the operation.
- The default domain's pager shows even with one page, as in the capture. The kit's `mrt` table shows its pager only from two pages, so Playground lacks it until the kit has an option for it.

## Add domain (capture 20)

- Console `/amplify/apps/<appId>/domains/add`, Playground `/amplify/apps/:appId/domains/add`. Document title "Add Custom Domain | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Domain management" (link) > "Add domain". Active nav item "Custom domains".
- h1 "Add domain", the same secondary text as Custom domains.
- A full-width search combobox (search icon; placeholder and hidden label "Enter your root domain (e.g. yourdomain.com)") with a refresh icon button on its right (title "Refresh hosted zones"). Its options are the public hosted zones of Playground's Route 53, each name once; typing any domain is allowed (convention). When the list can't be loaded, a line under the field says why, and a typed domain still works.
- Info line with an info icon: "Enter the name of your root domain".
- Below it, Playground's own sentence: "When Route 53 has a hosted zone for the domain, the emulator writes a CNAME record for each subdomain into it, in place of a CNAME record of the same name, and deletes these records with the domain."
- Footer (divider): "Cancel" (normal), "Check domain availability" (primary, disabled until the field has a value).

### Domain setup after "Check domain availability" (built without a capture)

- The page stays on the route and grows (convention). A green alert "<domain> is available." (or a red one with the API's message for a domain the app already has).
- **"Subdomains"** (h2): rows of "Subdomain" (text input, empty for the root) and "Branch" (select of the app's branches), each with a trash icon "Remove"; "Add new" (full width). Defaults: one row for the root and one for `www`, both on the production branch.
- Checkbox "Set up redirect from https://<domain> to https://www.<domain>" (checked by default). When the redirect cannot be saved, the new domain is deleted again.
- Footer "Cancel", "Add domain" (primary). `CreateDomainAssociation` (domain, sub-domain settings); Custom domains with the toast "Successfully added <domain>." and the new card polling every 5 seconds while its status is not "Available" or "Failed".
- The redirect checkbox adds the rewrite rule `https://<domain>` to `https://www.<domain>` with status 302 before the app's other rules (convention), so it shows on Rewrites and redirects. Deleting the domain leaves the rule.
- The emulator accepts a subdomain for a branch that does not exist; Playground refuses it ("The branch <name> does not exist.").
- Left out (convention): certificate choice (Amplify managed only), Route 53 DNS record setup.

## Custom headers and cache (capture 21)

- Console `/amplify/apps/<appId>/headers`, Playground `/amplify/apps/:appId/headers`. Document title "Custom Headers | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Manage custom headers". Active nav item "Custom headers and cache".
- h1 "Custom headers and cache"; on the right "Download YML" (normal, download icon; downloads `customHttp.yml`) and "Edit" (normal, pencil icon, aria label "Edit custom headers") to the Edit custom headers dialog.
- Text "Custom HTTP headers allow you to specify headers for every HTTP response. Response headers can be used for debugging, security, and informational purposes." with "Learn more" (external).
- Info alert: "To modify your app's custom headers, choose 'Edit'. Alternatively, you may download the YML file and deploy it in the root of your repository as customHttp.yml to override this setting."
- Read-only `amplify-code-editor` card: header with a file icon and "customHttp.yml", body the app's `customHeaders` (empty in the capture: one empty line numbered 1).
  - The emulator stores the headers as JSON, so Playground renders them back as `customHttp.yml` (`customHeaders:` with `pattern`, `headers`, `key` and `value`, every value in single quotes). Comments and the layout typed in the editor are not kept. Text the emulator could not parse is stored and shown as typed, and the site ignores it.
- **"Cache key settings"** card (`amplify-card--elevated`): h2, "Edit" (normal, pencil icon, aria label "Edit cache config") on the right; label "Keep cookies in cache key", value "Not enabled" ("Enabled" when on, convention).

### Edit custom headers dialog (capture 22)

- `amplify-dialog`, title "Edit custom headers", close icon button.
- Text "Edit inline and save to store your custom header settings on our servers as an alternative to storing customHttp.yml in your repository root customHttp.yml." with "Learn more" (external).
- Editable `amplify-code-editor` "customHttp.yml" (YAML), prefilled with the current value.
- Footer (divider): "Cancel" (normal), "Save" (primary). `UpdateApp` `customHeaders`. Invalid YAML (convention): the emulator stores it and the site ignores it, so the page then shows the warning "The site sends none of these headers" under the text. A refused save keeps the dialog open with its message. Toast "Successfully updated custom headers." (convention).
- When the headers changed elsewhere since the dialog was opened, nothing is saved: the typed text stays, and a warning shows the stored headers that a second "Save" replaces. A save without a change closes the dialog and sends nothing.
- The site sends the custom headers only with a served file: a 404 or a redirect carries none.

### Edit cache key settings (capture 23)

- Not a dialog: "Edit" turns the "Cache key settings" card into edit mode in place.
- "Keep cookies in cache key" with a switch, its label after the track: "Not enabled" (off) / "Enabled" (on, convention).
- Warning alert: "Changing this setting can impact your app's performance." with "Learn more" (outline link button on the right, external).
- Footer inside the card (divider): "Cancel" (normal), "Save" (primary). `UpdateApp` `cacheConfig.type`: on is `AMPLIFY_MANAGED`, off is `AMPLIFY_MANAGED_NO_COOKIES` (convention; `amplify.md` settles what the emulator stores).

## Rewrites and redirects (capture 24)

- Console `/amplify/apps/<appId>/redirects`, Playground `/amplify/apps/:appId/redirects`. Document title "Rewrites and Redirects | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Rewrites and redirects". Active nav item "Rewrites and redirects".
- h1 "Rewrites and redirects"; "Manage redirects" (primary) on the right.
- Secondary text "Redirects are a way for a web server to reroute navigation from one URL to another. Support for the following HTTP status codes: 200, 301, 302, 404." with "Learn more" (external).
- **Table** (look `tanstack`, no selection): "Source address", "Target address", "Type", "Country Code".
  - Captured row (the console's default rule): `/<*>`, `/index.html`, "404 (Rewrite)", empty.
  - Type labels (convention except the captured one): `200` "200 (Rewrite)", `301` "301 (Redirect - Permanent)", `302` "302 (Redirect - Temporary)", `404` "404 (Redirect)", `404-200` "404 (Rewrite)". Country Code shows the rule's `condition`, empty when none.
  - Empty (convention): "No rewrites or redirects".

## Manage rewrites and redirects (capture 25)

- Console `/amplify/apps/<appId>/redirects/edit`, Playground `/amplify/apps/:appId/redirects/edit`. Document title "Edit Rewrites and Redirects | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Hosting: Rewrites and redirects" (link) > "Manage rewrites and redirects". Active nav item "Rewrites and redirects".
- h1 "Manage rewrites and redirects" with the link "See examples" right after it (opens the side panel).
- The same secondary text and "Learn more"; info alert "Redirects are evaluated in the order they are defined."
- Editable `amplify-code-editor` card, header "redirects", JSON: an array of objects with `"source"`, `"status"`, `"target"` (and `"condition"` when set). Captured content: the default rule `{ "source": "/<*>", "status": "404-200", "target": "/index.html" }`.
- "Cancel" (normal) and "Save" (primary), right-aligned under the editor. `UpdateApp` `customRules`. Invalid JSON or a rule without `source`, `target` or `status` (convention): red text under the editor, no save. Toast "Successfully updated rewrites and redirects." (convention).
- A stored rule without a `status`, which Amplify takes from the CLI, shows without one and does not block a change of the other rules.
- When the rules changed elsewhere since the page was opened, nothing is saved: the typed text stays, and a warning shows the stored rules that a second "Save" replaces. A save without a change sends nothing.
- **"Examples" side panel** (`amplify-side-panel`): heading h2 "Examples" and a close icon button (aria label "Close editor"); closed in the capture, content not captured. Convention: a list of titled JSON snippets with a "Copy" button each: "Single page app" (the default rule), "Permanent redirect (301)", "Temporary redirect (302)", "Trailing slash", "Country-based redirect".

## Firewall (built without a capture)

- Route `/amplify/apps/:appId/firewall`, document title "Firewall | Amplify | <region>", crumbs "All apps" > `<app name>` > "Security: Firewall", active nav item "Firewall" (convention; the page was not captured in its empty state).
- **Not enabled:** h1 "Firewall", the Add firewall description with "Learn more", and a card "Firewall protections" with "Not enabled" and "Add firewall" (primary) to Add firewall.
- **Enabled:** a card "Firewall protections" with "Enabled" (green status), label-value pairs "Web ACL" (its name as a link to AWS WAF), "Amplify-recommended Firewall protection", "Restrict access to amplifyapp.com", "IP address protection", "Country protection" (each "Enabled" / "Not enabled"; only for a web ACL that they describe, see below), and actions "Edit" (Add firewall prefilled, footer "Save") and "Remove firewall" (dialog "Remove firewall?" with "Cancel" and "Remove", destructive).
  - **The four protections** show when Playground manages the web ACL, or when at least one rule in it is exactly as Playground writes it. For any other web ACL ("Use existing WAF configuration") "Not enabled" would say that it protects nothing, so the card shows only "Web ACL" and **"Rules of the web ACL"**: all its rules, or "None". There a rule with Playground's name is one like any other.
  - While `wafStatus` is `ASSOCIATING` (about 3 seconds in the emulator) the status reads "Associating" (info, spinner) and the page polls (convention).
  - **What stands for a switch:** only the rule that Playground writes for it, with its name, its statement and its action. The countries, the IP sets and a custom response of the Block action can differ. The recommended protection is enabled when all three of its rules are there. A rule that somebody added in WAF never stands for a switch, also not when it blocks the same requests.
  - **"Other rules of the web ACL"** (next to the four protections) lists the rules that somebody added, in the order WAF evaluates them, with their action and rule group: "allow-germany (Allow), test (Count, AWS/AWSManagedRulesCommonRuleSet)".
  - **Warnings (convention),** each only when it applies: "Somebody changed these rules in AWS WAF, so their protections are not enabled: CountryProtection (Count)." for a rule with Playground's name and another action or statement ("other settings"); "Only these rules of the Amplify-recommended protection are in place: ..."; "These rules only count requests and block nothing: ..."; "These rules allow requests before the protections can block them, so what they match gets through: ..." for the Allow rules that WAF evaluates before one of the protections. The rules inside a rule group that somebody added are not looked at.
  - "Edit" is offered only for the web ACL Playground made (`amplify-<app id>`); for another one it reads "Use existing WAF configuration".
- **What Playground creates (convention):** a web ACL `amplify-<app id>` with scope CLOUDFRONT and default action Allow; the recommended protection is three AWS managed rule groups (`AWSManagedRulesAmazonIpReputationList`, `AWSManagedRulesCommonRuleSet`, `AWSManagedRulesKnownBadInputsRuleSet`); "Restrict access to amplifyapp.com" blocks requests whose `Host` ends with `amplifyapp.com`; IP and country protection are Block rules on IP sets (`amplify-<app id>-ipv4`, `-ipv6`) and a geo match, inside a NotStatement for "Allow". "Remove firewall" disassociates the web ACL and deletes the one Playground made with its IP sets, unless another app uses it or it holds a rule that isn't exactly Playground's own: one that somebody added, or one of Playground's that somebody changed. The dialog says before what happens to the web ACL, and names the rules that keep it: "The app stops using its web ACL. The web ACL and its IP sets stay in AWS WAF, because somebody added or changed these rules there: ...". An IP set that a rule of another web ACL or rule group uses stays too, and the success message names it: "Successfully removed firewall. The IP set `amplify-<app id>-ipv4` stays in AWS WAF, because other rules still use it." A save that turns the IP protection off or changes the web ACL says the same after its own success message.
- **IP protection with another IP set:** a rule "IpAddressProtection" stands for the switch only while it points to the IP sets that Playground made. One that points to the IP set of somebody else counts as changed in WAF: the protection reads "Not enabled", the rule keeps the web ACL, and turning the switch on replaces it.
- **An IP set that rules of somebody else use too** (in another web ACL, a rule group, or another rule of the same web ACL) keeps its addresses, because they decide what those rules block. A changed list goes into a new set, `amplify-<app id>-ipv4-2` (or the next free number), and Playground's rule points to it. The same happens when the protection is turned on and an earlier set stayed in WAF. A new action with the same list keeps the set. The success message names a set that the protection used until then: "The IP set ... stays in AWS WAF as it is, because other rules still use it."
- The emulator associates web ACLs with apps (`amplify.md`) but does not apply their rules to the hosted site: a web ACL that blocks every address still lets the site answer.

## Add firewall (capture 26)

- Console `/amplify/apps/<appId>/firewall/add`, Playground `/amplify/apps/:appId/firewall/add`. Document title "Add Firewall | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Security: Firewall". Active nav item "Firewall".
- h1 "Add firewall", secondary text "Amplify uses the AWS Web Application Firewall (WAF) service to provide firewall protections for our customers." with "Learn more" (external).
- Two selectable cards side by side (hidden legend "Select firewall source"), each with a bold title and a grey description:
  - "Create new" (selected): "Select this option if you want to create a new AWS WAF configuration."
  - With "Create new", an app whose own web ACL is still in AWS WAF (after a removal that kept it, or when the app uses another web ACL) shows an info alert above the switches: "The web ACL `amplify-<app id>` of this app is still in AWS WAF. Saving uses it again instead of creating a new one, and sets its protections as they are below.", then the protections that it has: "Stored there now: IP address protection: Enabled - Block 192.0.2.0/24." When these change before the save, nothing is saved and a warning names them (409). With another app on it: "Another app uses it too, so the change applies to that app as well." The warnings and the "Other rules of the web ACL, ..." line of Edit follow, for the rules in it (convention).
  - Edit shows a note when another app uses the web ACL as its existing configuration: "This edits the web ACL `amplify-<app id>`. Another app uses it too, so the change applies to that app as well." (convention)
  - "Use existing WAF configuration": "Select this option if you have already created an AWS WAF configuration that you would like to use instead." When chosen (convention): a "Web ACL" select of existing web ACLs with "Refresh web ACLs" and "Create web ACL" (AWS WAF in a new tab), and the switches below are hidden. The web ACL that the app has stays selected, also when the list can't be loaded.
- Switch "Enable Amplify-recommended Firewall protection" (on), then a bulleted list:
  - "Protect against the most common vulnerabilities found in web applications"
  - "Protect against malicious actors discovering application vulnerabilities"
  - "Block IP addresses from potential threats based on Amazon internal threat intelligence"
- Switch "Restrict access to amplifyapp.com" (off).
- h2 "IP addresses", secondary text "Specify IP addresses to either block or allow access to this app. If you select “Allow” any IP address not on the list will be blocked. If you select “Block” any IP address not on the list will be granted access.", switch "Enable IP address protection" (off). When on (convention): radio "Allow" / "Block" and a textarea "IP addresses" ("One IPv4 or IPv6 CIDR per line, for example 192.0.2.0/24.").
- h2 "Countries", secondary text "Specify countries to either block or allow access to this app. If you select “Allow” any country not on the list will be blocked. If you select “Block” any country not on the list will be granted access.", switch "Enable country protection" (off). When on (convention): radio "Allow" / "Block" and "Countries": a searchable combobox of the country names (from the browser's `Intl.DisplayNames`, without the withdrawn codes that WAF refuses) that adds each chosen country as a removable badge.
- Cost note, right-aligned and small: bold "Amplify Firewall incurs additional costs", "WAF will charge an estimated $8 per month (pro-rated hourly) + $1.40 for 1M requests per month", "In addition to WAF, Amplify will charge $15 per month (pro-rated hourly)", and the link "Amplify Firewall pricing" (external).
- Footer (divider): "Add firewall" (primary) only, no Cancel. Toast "Successfully added firewall." on Firewall (convention).
- **Edit (built without a capture):** the Firewall page's "Edit" opens this route with the saved settings, h1 "Edit firewall" and the footer "Cancel" and "Save"; toast "Successfully updated firewall.".
  - **Save:** only the switches that were changed are sent. Everything else in the web ACL stays as it is: rules added in WAF, the default action, custom responses and token domains. A changed IP or country list gets a new statement in its own rule. No save changes, moves or deletes a rule that somebody else added: turning a switch on adds Playground's rule after all others, also when another rule has the same rule group or statement, and turning it off takes only Playground's rule away. A rule with Playground's name that somebody changed in WAF is replaced, in its place, when its switch is turned on, and stays as it is otherwise.
  - The warnings of the Firewall page stand above the switches, for the protections that are turned on in the form. The Allow warning so appears as soon as a protection is turned on that such a rule would undo. The order of the rules stays as it is, because an Allow before the protections can be on purpose. "Other rules of the web ACL, which stay as they are when you save: ..." lists the rest.
  - When the web ACL of the app, or the rule or the addresses of a switch that was edited, changed elsewhere meanwhile, nothing is saved and a warning names what a second "Save" replaces. A change of the other rules alone is no conflict: the save works on the rules as they are then.

## Access logs (captures 27 and 28)

- Console `/amplify/apps/<appId>/access-logs`, Playground `/amplify/apps/:appId/access-logs`. Document title "Access Logs | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Monitoring: Access logs". Active nav item "Monitoring" > "Access logs".
- h1 "Access logs", secondary text "Access logs in the Amplify console provide detailed records about requests that are made to your app. Log information can be useful in security and access audits." with "Learn more" (external).
- "Domain source": a full-width search combobox (hidden label "Select a domain to view logs") showing `<default domain>`, with a clear button ("Clear input"). Options: the default domain and the app's custom domains (convention).
- h2 "Access logs - <default domain>" (truncated when long); on the same row, right: a search field ("Search...", hidden label "search-domain-access-log"), a refresh icon button ("Refresh access logs"), "Edit time range" (normal), "Download" (primary; the CSV from `GenerateAccessLogs`).
- **Table** (look `mrt`): "Date" (sorted descending by default), "Time (UTC)", "Hostheader", "Status", "Useragent". Values: "YYYY-MM-DD", "HH:mm:ss", the CloudFront host name (truncated), the HTTP status code, the URL-encoded user agent (truncated with an ellipsis). Footer "Rows per page" (default 10 here) and the full pager with page numbers (first five, an ellipsis, the last).
- Empty (convention): "No records to display". The search filters the loaded rows (convention).
- Playground asks its API for the range; the API calls `GenerateAccessLogs`, reads the log file from the emulator itself and answers the rows and the CSV text. "Download" saves that CSV text as a file: the log file's pre-signed URL never reaches the browser.
- `GenerateAccessLogs` is a stub in the emulator today (`amplify.md`), so the page shows the unsupported state under the toolbar instead of the table.

### Edit time range dialog (capture 28)

- `amplify-dialog` "Edit time range", close icon button.
- Text "You can access logs for any two week period starting with the date and time provided below, if you wish to access older logs, you will need to setup a Lambda function that runs every two weeks and stores the results in S3." with "Learn more" (external).
- "Date range", then four fields in one row: "Start date" (date input), "Start hour (UTC)" (select of whole hours), "End date" (date input), "End hour (UTC)" (select).
  - Captured: both dates the same day, start "16:00", end "17:00"; the start list ran "00:00" to "22:00" and the end list "17:00" to "23:00" (only hours after the start on the same day).
  - Validation (convention): the end after the start and at most two weeks later.
- Footer (divider): "Cancel" (normal), "Confirm" (primary). The default range is the last hour (convention; the capture does not settle it).

## Alarms (capture 29)

- Console `/amplify/apps/<appId>/alarms`, Playground `/amplify/apps/:appId/alarms`. Document title "Alarms | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Monitoring: Alarms". Active nav item "Alarms".
- h1 "Alarms"; on the right a refresh icon button, "Delete" (normal, disabled until rows are selected), "Create alarm" (primary).
- Secondary text "Amplify integrates with Amazon CloudWatch, providing the ability to configure automated alerts on your app's health and performance metrics." with "Learn more" (external).
- **Table** (look `mrt`, multiple selection with a "Toggle select all" checkbox): "Alarm name", "State", "Last state update", "Conditions", "More options". Empty: "No records to display".
- **Populated (built without a capture):** "Alarm name"; "State" ("OK" green, "In alarm" red, "Insufficient data" grey); "Last state update" (local date time); "Conditions" ("Requests >= 1 for 1 datapoints within 1 minute" style); "More options": a "View in CloudWatch" link to Playground's CloudWatch alarm page when it exists, else "-". Alarms are the CloudWatch alarms on the `AWS/AmplifyHosting` metrics with the `App` dimension `<app id>` (convention, `amplify.md`).
- **Delete (convention):** dialog "Delete alarms?" listing the selected names, "Cancel", "Delete" (destructive); `DeleteAlarms`; toast "Successfully deleted <n> alarm(s)." The SNS topics the alarms notify are kept, as in CloudWatch.
- The emulator stores alarms and their state but evaluates nothing, so every alarm stays "Insufficient data".

### Create alarm dialog (capture 30)

- `amplify-dialog` "Create alarm", close icon button.
- "Metric": select "Requests" (default), "Bytes downloaded", "Bytes uploaded", "4xx errors", "5xx errors", "Time to first byte".
- "Name of alarm": text input, empty. Required (convention).
- "Set up notifications": two selectable cards side by side: "New" (selected), "We will create a new SNS topic for you with an email address"; "Existing", "Select an SNS Topic of recipient(s)". "Existing" (convention): an "SNS topic" select of Playground's SNS topics replaces the email rows.
- "Email address": rows of an email input (placeholder "user@domain.com", hidden label "Alarm notification email 1") with "Remove" (normal, trash icon, aria label "Remove alarm notification email 1"); "Add new" (full width, plus icon).
- Condition, legend "Whenever the Sum of Requests..." (the metric's label and statistic; "Average" for "Time to first byte", convention), then small inline controls in a sentence:
  - operator select: ">", ">=" (default), "<", "=" (captured label of `LessThanOrEqualToThreshold`, sic);
  - threshold number input (1); "for at least"; evaluation periods number input (1); "consecutive period(s) of"; period select "1 minute" (default), "5 minutes", "1 hour".
- Footer (divider): "Cancel" (normal), "Confirm" (primary). `PutMetricAlarm`, plus `CreateTopic` and `Subscribe` for "New" (convention); toast "Successfully created <alarm name>."
  - "New" names the topic `amplify-<app id>-alarm-<alarm name>` (characters a topic name cannot hold become "-"). A topic of that name can be left from an earlier, deleted alarm, with its subscribers: the new one then ends in "-2", "-3" and so on. If the alarm cannot be created, only the new topic is deleted again.
  - A name already used by any alarm in the account is refused (`PutMetricAlarm` would overwrite it): "An alarm named <name> already exists." Evaluation periods times the period may not exceed 7 days.

## Metrics (capture 31)

- Console `/amplify/apps/<appId>/metrics`, Playground `/amplify/apps/:appId/metrics`. Document title "Metrics | Amplify | <region>". Crumbs "All apps" > `<app name>` > "Monitoring: Metrics". Active nav item "Metrics".
- h1 "Metrics", secondary text "Amplify integrates with Amazon CloudWatch, providing metrics for monitoring traffic, errors, data transfer, and latency of your app." with "Learn more" (external).
- **"Metrics definitions"**: `amplify-card--elevated` expander (triangle, collapsed); its content is not in the capture. Convention: one line per metric ("Requests", "Data transfer", "4xx errors", "5xx errors", "Time to first byte") with a one-sentence definition.
- **Dashboard** (an embedded CloudWatch dashboard in the console; Playground draws its own charts, convention):
  - Toolbar, right-aligned: a segmented time range "1h", "3h" (selected), "12h", "1d", "3d", "1w", "Custom" (calendar icon); "UTC timezone" (dropdown); "Refresh" with a "Refresh interval" dropdown half; "More widget actions" (kebab). "Investigate with AI - new" is left out. Playground shows the six fixed ranges (Playground's `MetricTimeRangeControl`), the plain text "UTC timezone" and a "Refresh" icon button: no "Custom" range, timezone dropdown, refresh interval or widget menus. The range control is the Cloudscape one, so the selected range is a blue filled segment instead of the dashboard's own style (an accepted difference).
  - Line chart widgets in two columns, each with a title and a kebab ("<title> widget options"), a y axis, a time x axis (ticks every 15 minutes for 3h), and a legend:
    - "Requests (sum)", legend "Requests".
    - "Data transfer (sum)", unit "Bytes", legend "BytesDownloaded", "BytesUploaded".
    - "4xx errors (sum)", legend "4xxErrors".
    - "5xx errors (sum)", legend "5xxErrors".
    - "Time to first byte (average)", legend "Latency".
  - In the capture the dashboard frame is narrower than its widgets, so the right column is cut off; Playground fits both columns in the content width (convention).
  - Data: `GetMetricData` on `AWS/AmplifyHosting` with the `App` dimension (convention, `amplify.md`). No data: each chart shows "No data available." (convention).
  - The emulator publishes no Amplify Hosting metrics for hosted sites, so the charts stay empty unless data was put with `PutMetricData`.
