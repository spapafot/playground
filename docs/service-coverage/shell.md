# Shell and Console Home

This file is the Shell and Console Home part of the service coverage. Read this file when working on Shell and Console Home. The summary counts, cross-service gaps, quick wins and the probe backlog are in [the index](../service-coverage.md).

Update this file when Shell and Console Home changes, and update its row in the index.

## How to read the table

| Column       | Values                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Kind         | `Nav`, `Tab`, `Page`, `Action`, `Setting`, `Shell`                            |
| Playground   | `Built`, `Partial` (the notes say what is missing), `Missing`, `Out of scope` |
| Emulator     | `Works`, `Partial`, `Stub (501)`, `Probe`, `-`                                |
| Improvements | Ranked, effort `S` (hours), `M` (a day or two), `L` (several days)            |

A gap marked `Missing` + `Works` can be built now. A gap marked `Missing` + `Probe` needs a probe first.

Playground has the console's frame without the AWS-only items. That means the wordmark, a Services menu (All services plus categories), service search, the Help & support menu, read-only Region and Account menus, and connection status. Below the bar are a toolbar with breadcrumbs and the help panel, and a Console Home board with three widgets.

| Console area                                                     | Kind    | Playground   | Emulator   | Notes                                                                                                        |
| ---------------------------------------------------------------- | ------- | ------------ | ---------- | ------------------------------------------------------------------------------------------------------------ |
| Logo                                                             | Shell   | Built        | -          | Playground wordmark links home                                                                               |
| Account colour strip (4px)                                       | Shell   | Out of scope | -          | No accounts to colour                                                                                        |
| Assistant button                                                 | Shell   | Out of scope | -          | Nothing behind it                                                                                            |
| Services menu - All services and categories                      | Shell   | Built        | -          | Only categories with a Playground service. Opens on All services                                             |
| Services menu - Recently visited                                 | Shell   | Missing      | -          | The console's default panel. Visits are already recorded for the widget                                      |
| Services menu - Favorites and star toggles                       | Shell   | Missing      | -          | No favorites or recents in the menu                                                                          |
| Services menu - All applications                                 | Shell   | Out of scope | -          | No application data, same as the Applications widget                                                         |
| Search                                                           | Shell   | Partial      | -          | Matches service names and descriptions, with icons. Console's result groups not in docs                      |
| CloudShell                                                       | Shell   | Out of scope | -          | Nothing behind it                                                                                            |
| Notifications                                                    | Shell   | Out of scope | -          | Nothing behind it                                                                                            |
| Help & support menu                                              | Shell   | Built        | -          | Help, AWS Emulator documentation, AWS documentation                                                          |
| Settings                                                         | Shell   | Out of scope | -          | Nothing behind it                                                                                            |
| Region menu                                                      | Shell   | Built        | Works      | Read-only, single Region with an explanation                                                                 |
| Account menu                                                     | Shell   | Partial      | Works      | Account ID, Region, Endpoint. No name, colour, federated user, Switch role, Sign out                         |
| Emulator connection status                                       | Shell   | Built        | Works      | Playground-only, where the console has icon buttons                                                          |
| Side navigation toggle                                           | Shell   | Built        | -          | Form pages and Console Home open with the nav closed                                                         |
| Breadcrumbs                                                      | Shell   | Built        | -          | Root is the service name. DynamoDB root links to Tables                                                      |
| Side navigation per service                                      | Shell   | Built        | -          | From the registry, with a navigationTitle override                                                           |
| Per-route side navigation and breadcrumbs                        | Shell   | Built        | -          | ServiceRoute.sideNavigation and breadcrumbGroup (src/shell/ServiceChrome.tsx). API Gateway is the first user |
| Console Home side navigation                                     | Shell   | Built        | -          | Lists Playground services by category                                                                        |
| Help panel - default page help                                   | Shell   | Built        | -          | Service description plus a note on what Playground supports                                                  |
| Help panel - Info topic help                                     | Shell   | Partial      | -          | Only Console Home widgets have topic help. Service Info links open the default help                          |
| Flashbar notifications                                           | Shell   | Built        | Works      | Includes the page-level "Emulator disconnected" warning                                                      |
| Footer                                                           | Shell   | Built        | -          | Independence disclaimer. Console footer links not recorded in docs                                           |
| Browser titles                                                   | Shell   | Built        | -          | Page, service, region pattern from the registry                                                              |
| Console Home header - Info, Reset to default layout, Add widgets | Page    | Built        | -          | Add widgets is a checkbox dialog. The console drags from a palette                                           |
| Board - drag, resize, remove                                     | Setting | Built        | -          | Layout kept in localStorage, falls back to the default                                                       |
| Recently visited widget                                          | Shell   | Built        | -          | Service icons (24px), "All services" opens the Services menu                                                 |
| AWS Health widget                                                | Shell   | Built        | Works      | Becomes "Emulator health": status, endpoint, Region, account                                                 |
| Cost widget                                                      | Shell   | Out of scope | Stub (501) | Cost Explorer is stubs with no recorded costs                                                                |
| Applications widget                                              | Shell   | Out of scope | Probe      | Left out because it has no real data                                                                         |
| Welcome widget                                                   | Shell   | Out of scope | -          | Left out                                                                                                     |
| Resources widget                                                 | Shell   | Built        | Works      | Playground-only. Counts per service from GET /api/services                                                   |

**Top improvements**

1. Recently visited (as the default) and Favorites in the Services menu - the console opens on Recently visited, and the visit history already exists for the widget (effort S, emulator: -)
2. Topic help for service Info links - every Info link on a service page opens the same default help today (effort L, emulator: -)
3. Resource search in the top bar (buckets, queues, tables and so on) - search only finds services, and the list APIs already exist (effort M, emulator: Works)
4. Write the console's search results, Help & support menu and footer items into the docs from the existing captures - they are not recorded, so parity cannot be planned (effort S, emulator: -)
