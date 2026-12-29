# Amazon VPC screen specs

Amazon Virtual Private Cloud (Wave 4). Labels are verbatim from the real console unless marked "(convention)". VPC calls are EC2 API calls: the API module `vpc` builds its own EC2 client, and the web service `vpc` sits next to EC2. Security groups, Elastic IPs and network interfaces stay in the EC2 service; the VPC side nav links to the EC2 pages. `docs/service-coverage/vpc.md` records what is built. `vpc-gateways.md` specifies NAT gateways and the other gateways, `vpc-security.md` network ACLs, `vpc-endpoints.md` endpoints, `vpc-endpoint-services.md` endpoint services, `vpc-route-servers.md` route servers, `vpc-vpn.md` the Site-to-Site VPN pages, `vpc-client-vpn.md` Client VPN endpoints, `vpc-transit-gateways.md` transit gateways, `vpc-traffic-mirroring.md` Traffic Mirroring.

## Captures

The captures are git-ignored: they hold the account ID, VPC, subnet, route table, internet gateway, network ACL and DHCP option set IDs, and the signed-in user and role. Never copy a value from them into the repo; write `<account id>`, `<vpc id>`, `<subnet id>`, `<rtb id>`, `<igw id>`, `<acl id>`, `<dopt id>` and `<az id>` instead. Extract with a small Node script kept outside the repo, never read a capture whole.

**Extraction tip:** the side nav, breadcrumbs, top bar and drawer triggers are in the outer document. The page content sits HTML-escaped in the `srcdoc` of `iframe#networking-react-frame`, the only iframe with content (no nesting). `parse5` from the root `node_modules` parses the unescaped `srcdoc`.

All 11 are saved console pages of 2026-11-14:

| File                                | Screen                                       | Browser title       |
| ----------------------------------- | -------------------------------------------- | ------------------- |
| `01-dashboard.html`                 | VPC dashboard                                | Home                |
| `02-vpcs-list.html`                 | Your VPCs, the default VPC                   | Your VPCs           |
| `03-vpc-detail-resource-map.html`   | VPC details, Resource map tab                | VPC details         |
| `04-create-vpc-only.html`           | Create VPC, "VPC only"                       | Create VPC          |
| `05-create-vpc-and-more.html`       | Create VPC, "VPC and more" with the Preview  | Create VPC          |
| `06-subnets-list.html`              | Subnets, the 3 default subnets               | Subnets             |
| `07-subnet-detail.html`             | Subnet details, Flow logs tab                | Subnet details      |
| `08-create-subnet.html`             | Create subnet, default VPC selected          | Create subnet       |
| `09-route-tables-list.html`         | Route tables, the main route table           | Route tables        |
| `10-route-table-detail-routes.html` | Route table details, Routes tab              | Route table details |
| `11-internet-gateways-list.html`    | Internet gateways, the default VPC's gateway | Internet gateways   |

**Built without a capture** (from console conventions):

- The Actions menus of the VPC, subnet and route table detail pages (never opened); Playground uses each list's Actions items.
- Every dropdown option list: Tenancy, Availability Zone, VPC ID, IPv4 VPC CIDR block, "IP version", the first and second AZ selects.
- The VPC and subnet Tags tabs, the route table Subnet associations and Tags tabs, and every split panel with a row selected.
- Edit CIDRs, Edit IPv6 CIDRs and Edit CIDR reservations, and the CIDRs and CIDR reservations tabs.
- Edit VPC settings, Edit subnet settings, Edit route table association, Attach internet gateway (from a VPC).
- Create route table, Edit routes, Edit subnet associations, Set main route table.
- The internet gateway detail page, Create internet gateway, Attach to VPC, Detach from VPC.
- Every delete dialog (VPC, subnet, route table, internet gateway).
- The "Create VPC workflow" result page of "VPC and more".
- Every empty state and every flash message.

**Playground deviations:**

- **Default VPC protected.** "Delete VPC" is disabled for the default VPC, and "Delete subnet" for default subnets, with the reason as a tooltip-like description (convention): "Playground does not delete the default VPC: the EC2 launch form and other pages use it." / "Playground does not delete default subnets." The API refuses both with 409 `DEFAULT_VPC_PROTECTED`. The console allows both.
- Left out everywhere: "Preview code", the Console-to-Code and Related resources drawers, the Amazon Q flash, "Last updated <n> minutes ago". Links to AWS pages (such as "Additional charges apply" in the encryption control description) are plain text.
- The captured VPC, route table and internet gateway lists allow several rows; Playground selects one row there (every action works on one), and several on Subnets for Delete subnet. List split panels start collapsed, as on the EC2 lists. Preferences offer the page size only.
- Enter in a field submits the pages built as native forms (Create route table, Edit routes, Edit VPC settings, the typed confirmations) but not Create VPC and Create subnet, whose stepper buttons would otherwise be pressed.
- The dashboard cards show one region row ("N. Virginia"), without the "Regions" expandable: the emulator runs one Region.
- "AWS Global View" is left out of the side nav.

## Shared chrome

- **Browser title:** `<page> | VPC | us-east-1`, pages as captured: "Home" (dashboard), "Your VPCs", "VPC details", "Create VPC", "Subnets", "Subnet details", "Create subnet", "Route tables", "Route table details", "Internet gateways". Built without a capture: "Edit VPC settings", "Edit subnet settings", "Edit route table association", "Create route table", "Edit routes", "Edit subnet associations", "Internet gateway details", "Create internet gateway", "Attach to VPC", "Attach internet gateway", "Create VPC workflow".
- **Breadcrumbs:** "VPC" > list > `<id>` or the form name, as captured: "VPC > Your VPCs > `<vpc id>`", "VPC > Your VPCs > Create VPC", "VPC > Subnets > Create subnet", "VPC > Route tables > `<rtb id>`", "VPC > Internet gateways". The dashboard has none in the console; Playground's shell shows "VPC > VPC dashboard", as every Playground service page has crumbs.
- **Info links** open the service's default help (the VPC description and what Playground supports); topic help is a shell-wide gap.
- **Missing resources:** a detail or form page shows the not-found state for an unknown ID and for an ID that is not an ID at all (`/vpc/vpcs/garbage` or an ID of the wrong length: the API's 400 `VALIDATION_ERROR` and EC2's `...Malformed` count as not found). A form about a deleted resource that the emulator still lists shows it too, with "The `<resource>` `<id>` is deleted." The details page of such a resource still opens.
- **Lists** (all four): every property offers ":" so the filter's free text searches it, and a "Tag" property matches "key: value" (the placeholders promise "by attribute or tag"). A list that fails to load shows the error with Retry inside the table, without the empty state and the "(0)" count; a failed refetch with data shows the alert above the table.
- **Dialogs:** a dialog that runs one action closes only after a success. After a failure it stays open with its input, shows the error at its end, and the lists behind it load again.
- **Deleted resources:** the emulator keeps deleted NAT gateways, peering connections, customer gateways, virtual private gateways, VPN connections, transit gateways, their attachments, route servers with their endpoints and peers, and Instance Connect endpoints in its lists until it restarts. Their actions are disabled with "It is deleted. The emulator lists it until it restarts."
- **Edits:** a page compares its form with the state that it was filled from when it opened, never with data that was loaded again later. It sends only the settings that the user changed, and the API writes only the settings it gets, so an option that someone else changed meanwhile stays. The group, format and stream of a VPN log go one by one too, and the API takes the others from EC2; when the log was turned off meanwhile, it answers 409 `ChangedSinceOpened`. When two people change the same single setting, the last save wins. A save without a change closes the page or dialog, sends nothing and shows no message. Where EC2 replaces a whole list or document (routes, network ACL rules, the subnets of a route table or network ACL, an endpoint policy, the entries of a prefix list, the DNS servers of a Client VPN endpoint, the static routes of a VPN connection), the page also sends what it showed when it opened. The API compares it with EC2 just before the write and answers 409 `ChangedSinceOpened`, "`<list>` changed since you opened this page. Nothing was saved. Open the page again to see the current state." So an entry added elsewhere is never deleted by an older page. What the page sends for this comparison and what it lets the user edit come from one answer: the entries of a prefix list carry the version they were read at. Where EC2 takes a difference (the route tables, subnets and security groups of an endpoint, the load balancers and address types of an endpoint service, the subnets of an attachment, the CIDR blocks of a transit gateway, the security groups of a Client VPN endpoint, the exclusions of an encryption control), the page sends only what was added and removed, and what was added elsewhere stays. A save of several calls that fails halfway takes the earlier calls back and shows the error of the one that failed; when that does not work, the message ends with "Some changes before the failure could not be taken back. Open the page again to see what was saved."
- **What the emulator only stores:** an info alert says so, once on a page:
  - Details and Edit inbound or outbound rules of a network ACL: "The emulator filters the connections between instances with these rules. It does not filter pings or the traffic from a load balancer to its targets." (Up to release 1.0.1341 the emulator only stored the rules.)
  - "Route propagation" tab and Edit route propagation: "The emulator stores route propagation, but it adds no route of a VPN connection to the route table. Add these routes in Edit routes."
  - Create VPN connection, its details and Modify VPN tunnel options: "The emulator stores VPN connections, but it brings no tunnel up: the status stays Down, no traffic flows and nothing is written to the tunnel logs."
  - Create Client VPN endpoint, its details and Modify Client VPN endpoint: "The emulator stores Client VPN endpoints, but no client can connect to them, and nothing is written to the connection log."
  - The private DNS name of an endpoint service in its form, and the dialog that verifies the domain: "The emulator looks up no DNS record: every check succeeds, and endpoints can use the name before it."
  - Create traffic mirror session and its details: "The emulator stores traffic mirror sessions, but it mirrors no traffic."
  - Create route server and its details: "The emulator stores route servers, but it opens no BGP session: every peer stays Down and no route reaches a route table."
- **Side nav** open on lists and details, closed on the form pages (captured closed on 04, 05, 08).
  - Captured: header "VPC dashboard" (link), "Filter by VPC" select ("Choose a VPC"), "AWS Global View" (external), then expandable sections: "Virtual private cloud" (Your VPCs, Subnets, Route tables, Internet gateways, Egress-only internet gateways, Carrier gateways, DHCP option sets, Elastic IPs, Managed prefix lists, NAT gateways, Peering connections, Route servers), "Security" (Network ACLs, Security groups), "PrivateLink and Lattice", "DNS firewall", "Network Firewall", "Virtual private network (VPN)", "AWS Verified Access", "Transit gateways", "Traffic Mirroring", then the external links and "Settings".
  - **Filter by VPC**, as built: options `<vpc id>` ("(default)" for the default VPC) with the name and the CIDR block, and "All VPCs" while a VPC is chosen. The lists of VPCs, encryption controls, subnets, route tables, internet gateways, egress-only internet gateways, NAT gateways, peering connections (either side), route servers, network ACLs, endpoints, virtual private gateways and Client VPN endpoints then show that VPC only, with the line "Filtered by the VPC `<vpc id>`. Show all VPCs" under the title. The browser keeps the choice (`playground.vpc.filter-vpc`); a VPC that no longer exists is ignored.
  - Playground: header "VPC dashboard", "Filter by VPC", then the captured sections and items that have a page, in the captured order. "Elastic IPs" and "Security groups" open the EC2 pages. What is left out is in `docs/service-coverage/vpc.md`.

## Playground routes

Static segments are registered before the ID parameters.

| Route                                                                 | Page                                                                                                                              |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `/vpc/home`                                                           | VPC dashboard (the service's home)                                                                                                |
| `/vpc/vpcs`                                                           | Your VPCs                                                                                                                         |
| `/vpc/vpcs/encryption-controls`                                       | VPC encryption controls                                                                                                           |
| `/vpc/vpcs/encryption-controls/create`                                | Create encryption control                                                                                                         |
| `/vpc/vpcs/encryption-controls/:encryptionControlId`                  | Encryption control details, `?tab=exclusions` (default), `blocking-resources`, `tags`                                             |
| `/vpc/vpcs/encryption-controls/:encryptionControlId/modify`           | Modify encryption control                                                                                                         |
| `/vpc/vpcs/create`                                                    | Create VPC; `?mode=more` opens "VPC and more"                                                                                     |
| `/vpc/vpcs/create/workflow`                                           | Create VPC workflow (result of VPC and more)                                                                                      |
| `/vpc/vpcs/:vpcId`                                                    | VPC details; `?tab=resource-map` (default), `cidrs`, `flow-logs`, `tags`                                                          |
| `/vpc/vpcs/:vpcId/edit-settings`                                      | Edit VPC settings                                                                                                                 |
| `/vpc/vpcs/:vpcId/edit-cidrs`                                         | Edit CIDRs                                                                                                                        |
| `/vpc/vpcs/:vpcId/attach-internet-gateway`                            | Attach internet gateway                                                                                                           |
| `/vpc/vpcs/:vpcId/attach-virtual-private-gateway`                     | Attach virtual private gateway (`vpc-vpn.md`)                                                                                     |
| `/vpc/flow-logs/create`                                               | Create flow log; `?resourceIds=` a VPC, or subnets or network interfaces separated by commas                                      |
| `/vpc/subnets`                                                        | Subnets                                                                                                                           |
| `/vpc/subnets/create`                                                 | Create subnet; `?vpcId=` preselects the VPC                                                                                       |
| `/vpc/subnets/:subnetId`                                              | Subnet details; `?tab=flow-logs` (default), `route-table`, `network-acl`, `cidr-reservations`, `tags`                             |
| `/vpc/subnets/:subnetId/edit-settings`                                | Edit subnet settings                                                                                                              |
| `/vpc/subnets/:subnetId/edit-ipv6-cidrs`                              | Edit IPv6 CIDRs                                                                                                                   |
| `/vpc/subnets/:subnetId/edit-cidr-reservations`                       | Edit CIDR reservations                                                                                                            |
| `/vpc/subnets/:subnetId/edit-route-table-association`                 | Edit route table association                                                                                                      |
| `/vpc/subnets/:subnetId/edit-network-acl-association`                 | Edit network ACL association                                                                                                      |
| `/vpc/route-tables`                                                   | Route tables                                                                                                                      |
| `/vpc/route-tables/create`                                            | Create route table; `?vpcId=`                                                                                                     |
| `/vpc/route-tables/:routeTableId`                                     | Route table details; `?tab=routes` (default), `subnet-associations`, `edge-associations`, `tags`                                  |
| `/vpc/route-tables/:routeTableId/edit-routes`                         | Edit routes                                                                                                                       |
| `/vpc/route-tables/:routeTableId/edit-subnet-associations`            | Edit subnet associations                                                                                                          |
| `/vpc/route-tables/:routeTableId/edit-edge-associations`              | Edit edge associations                                                                                                            |
| `/vpc/route-tables/:routeTableId/edit-route-propagation`              | Edit route propagation (`vpc-vpn.md`)                                                                                             |
| `/vpc/internet-gateways`                                              | Internet gateways                                                                                                                 |
| `/vpc/internet-gateways/create`                                       | Create internet gateway                                                                                                           |
| `/vpc/internet-gateways/:internetGatewayId`                           | Internet gateway details; `?tab=tags`                                                                                             |
| `/vpc/internet-gateways/:internetGatewayId/attach`                    | Attach to VPC                                                                                                                     |
| `/vpc/nat-gateways`                                                   | NAT gateways (`vpc-gateways.md`)                                                                                                  |
| `/vpc/nat-gateways/create`                                            | Create NAT gateway                                                                                                                |
| `/vpc/nat-gateways/:natGatewayId`                                     | NAT gateway details; `?tab=secondary-addresses` (default), `monitoring`, `tags`                                                   |
| `/vpc/nat-gateways/:natGatewayId/edit-secondary-addresses`            | Edit secondary IP address associations                                                                                            |
| `/vpc/egress-only-internet-gateways`                                  | Egress-only internet gateways (`vpc-gateways.md`)                                                                                 |
| `/vpc/egress-only-internet-gateways/create`                           | Create egress-only internet gateway                                                                                               |
| `/vpc/egress-only-internet-gateways/:egressOnlyInternetGatewayId`     | Egress-only internet gateway details                                                                                              |
| `/vpc/dhcp-option-sets`                                               | DHCP option sets (`vpc-gateways.md`)                                                                                              |
| `/vpc/dhcp-option-sets/create`                                        | Create DHCP option set                                                                                                            |
| `/vpc/dhcp-option-sets/:dhcpOptionsId`                                | DHCP option set details                                                                                                           |
| `/vpc/managed-prefix-lists`                                           | Managed prefix lists (`vpc-gateways.md`)                                                                                          |
| `/vpc/managed-prefix-lists/create`                                    | Create prefix list                                                                                                                |
| `/vpc/managed-prefix-lists/:prefixListId`                             | Prefix list details; `?tab=entries` (default), `associations`, `tags`                                                             |
| `/vpc/managed-prefix-lists/:prefixListId/modify`                      | Modify prefix list                                                                                                                |
| `/vpc/managed-prefix-lists/:prefixListId/restore`                     | Restore prefix list                                                                                                               |
| `/vpc/peering-connections`                                            | Peering connections (`vpc-gateways.md`)                                                                                           |
| `/vpc/peering-connections/create`                                     | Create peering connection; `?vpcId=` preselects the requester                                                                     |
| `/vpc/peering-connections/:peeringConnectionId`                       | Peering connection details; `?tab=` `dns` (default), `route-tables`, `tags`                                                       |
| `/vpc/peering-connections/:peeringConnectionId/edit-dns-settings`     | Edit DNS settings                                                                                                                 |
| `/vpc/route-servers`                                                  | Route servers (`vpc-route-servers.md`)                                                                                            |
| `/vpc/route-servers/create`                                           | Create route server                                                                                                               |
| `/vpc/route-servers/:routeServerId`                                   | Route server details; `?tab=` `association` (default), `route-server-endpoints`, `route-server-peers`, `propagations`, `tags`     |
| `/vpc/route-servers/:routeServerId/create-endpoint`                   | Create route server endpoint                                                                                                      |
| `/vpc/route-servers/:routeServerId/create-peer`                       | Create route server peer                                                                                                          |
| `/vpc/network-acls`                                                   | Network ACLs (`vpc-security.md`)                                                                                                  |
| `/vpc/network-acls/create`                                            | Create network ACL; `?vpcId=`                                                                                                     |
| `/vpc/network-acls/:networkAclId`                                     | Network ACL details; `?tab=inbound-rules` (default), `outbound-rules`, `subnet-associations`, `tags`                              |
| `/vpc/network-acls/:networkAclId/edit-inbound-rules`                  | Edit inbound rules                                                                                                                |
| `/vpc/network-acls/:networkAclId/edit-outbound-rules`                 | Edit outbound rules                                                                                                               |
| `/vpc/network-acls/:networkAclId/edit-subnet-associations`            | Edit subnet associations                                                                                                          |
| `/vpc/endpoints`                                                      | Endpoints (`vpc-endpoints.md`)                                                                                                    |
| `/vpc/endpoints/create`                                               | Create endpoint                                                                                                                   |
| `/vpc/endpoints/:endpointId`                                          | Endpoint details; `?tab=` `route-tables` or `subnets` (default by type), `security-groups`, `policy`, `tags`                      |
| `/vpc/endpoints/:endpointId/manage-route-tables`                      | Manage route tables                                                                                                               |
| `/vpc/endpoints/:endpointId/manage-subnets`                           | Manage subnets                                                                                                                    |
| `/vpc/endpoints/:endpointId/manage-security-groups`                   | Manage security groups                                                                                                            |
| `/vpc/endpoints/:endpointId/manage-policy`                            | Manage policy                                                                                                                     |
| `/vpc/endpoint-services`                                              | Endpoint services (`vpc-endpoint-services.md`)                                                                                    |
| `/vpc/endpoint-services/create`                                       | Create endpoint service                                                                                                           |
| `/vpc/endpoint-services/:serviceId`                                   | Endpoint service details; `?tab=load-balancers` (default), `endpoint-connections`, `tags`                                         |
| `/vpc/endpoint-services/:serviceId/load-balancers`                    | Associate or disassociate load balancers                                                                                          |
| `/vpc/customer-gateways`                                              | Customer gateways (`vpc-vpn.md`)                                                                                                  |
| `/vpc/customer-gateways/create`                                       | Create customer gateway                                                                                                           |
| `/vpc/customer-gateways/:customerGatewayId`                           | Customer gateway details                                                                                                          |
| `/vpc/virtual-private-gateways`                                       | Virtual private gateways (`vpc-vpn.md`)                                                                                           |
| `/vpc/virtual-private-gateways/create`                                | Create virtual private gateway                                                                                                    |
| `/vpc/virtual-private-gateways/:virtualPrivateGatewayId`              | Virtual private gateway details                                                                                                   |
| `/vpc/virtual-private-gateways/:virtualPrivateGatewayId/attach`       | Attach to VPC                                                                                                                     |
| `/vpc/vpn-connections`                                                | Site-to-Site VPN connections (`vpc-vpn.md`)                                                                                       |
| `/vpc/vpn-connections/create`                                         | Create VPN connection                                                                                                             |
| `/vpc/vpn-connections/:vpnConnectionId`                               | VPN connection details                                                                                                            |
| `/vpc/vpn-connections/:vpnConnectionId/edit-static-routes`            | Edit static routes                                                                                                                |
| `/vpc/vpn-connections/:vpnConnectionId/modify-options`                | Modify VPN connection options                                                                                                     |
| `/vpc/vpn-connections/:vpnConnectionId/modify-tunnel-options`         | Modify VPN tunnel options                                                                                                         |
| `/vpc/client-vpn-endpoints`                                           | Client VPN endpoints (`vpc-client-vpn.md`)                                                                                        |
| `/vpc/client-vpn-endpoints/create`                                    | Create Client VPN endpoint                                                                                                        |
| `/vpc/client-vpn-endpoints/:clientVpnEndpointId`                      | Client VPN endpoint details; `?tab=` `target-networks` (default), `security-groups`, `authorization-rules`, `route-table`, `tags` |
| `/vpc/client-vpn-endpoints/:clientVpnEndpointId/modify`               | Modify Client VPN endpoint                                                                                                        |
| `/vpc/transit-gateways`                                               | Transit gateways (`vpc-transit-gateways.md`)                                                                                      |
| `/vpc/transit-gateways/create`                                        | Create transit gateway                                                                                                            |
| `/vpc/transit-gateways/:transitGatewayId`                             | Transit gateway details                                                                                                           |
| `/vpc/transit-gateways/:transitGatewayId/modify`                      | Modify transit gateway                                                                                                            |
| `/vpc/transit-gateway-attachments`                                    | Transit gateway attachments                                                                                                       |
| `/vpc/transit-gateway-attachments/create`                             | Create transit gateway attachment, `?transitGatewayId=` and `?vpcId=` preselect                                                   |
| `/vpc/transit-gateway-attachments/:transitGatewayAttachmentId`        | Transit gateway attachment details                                                                                                |
| `/vpc/transit-gateway-attachments/:transitGatewayAttachmentId/modify` | Modify transit gateway attachment                                                                                                 |
| `/vpc/transit-gateway-route-tables`                                   | Transit gateway route tables                                                                                                      |
| `/vpc/transit-gateway-route-tables/create`                            | Create transit gateway route table, `?transitGatewayId=` preselects                                                               |
| `/vpc/transit-gateway-route-tables/:transitGatewayRouteTableId`       | Transit gateway route table details                                                                                               |
| `/vpc/traffic-mirror-sessions`                                        | Traffic mirror sessions (`vpc-traffic-mirroring.md`)                                                                              |
| `/vpc/traffic-mirror-sessions/create`                                 | Create traffic mirror session                                                                                                     |
| `/vpc/traffic-mirror-sessions/:trafficMirrorSessionId`                | Traffic mirror session details                                                                                                    |
| `/vpc/traffic-mirror-sessions/:trafficMirrorSessionId/modify`         | Modify session                                                                                                                    |
| `/vpc/traffic-mirror-targets`                                         | Traffic mirror targets                                                                                                            |
| `/vpc/traffic-mirror-targets/create`                                  | Create traffic mirror target                                                                                                      |
| `/vpc/traffic-mirror-targets/:trafficMirrorTargetId`                  | Traffic mirror target details                                                                                                     |
| `/vpc/traffic-mirror-filters`                                         | Traffic mirror filters                                                                                                            |
| `/vpc/traffic-mirror-filters/create`                                  | Create traffic mirror filter                                                                                                      |
| `/vpc/traffic-mirror-filters/:trafficMirrorFilterId`                  | Traffic mirror filter details; `?tab=` `inbound-rules` (default), `outbound-rules`, `tags`                                        |

## VPC dashboard (01)

- No H1 (the document title is "Home"). Left column on top: buttons "Create VPC" (primary) and "Launch EC2 Instances" (opens the EC2 launch page; external in the console), then the note "Note: Your Instances will launch in the US East region." (the capture reads "in the Europe region").
- **Container "Resources by Region"**, header action "Refresh Resources", description "You are using the following Amazon VPC resources". A grid of cards: each card has an h3 title link and one row with the region's short name "N. Virginia" and a count link (aria label "`<n>` `<title>`", for example "3 Subnets").
  - Captured order: VPCs, Subnets, Route Tables, Internet Gateways, Egress-only Internet Gateways, DHCP option sets, Elastic IPs, Endpoints, Instance Connect Endpoints, Endpoint Services, NAT Gateways, VPC Peering Connections, Network ACLs, Security Groups, Customer Gateways, Virtual Private Gateways, Site-to-Site VPN Connections, Running Instances.
  - Playground shows the cards that have a page, in the captured order. Elastic IPs, Security Groups and Running Instances open the EC2 pages, and Running Instances opens the instance list filtered to running.
- Left out: "Service Health", "Settings", "Additional Information", "AWS Network Manager", "Site-to-Site VPN Connections", "AWS Firewall Manager" (AWS pages and services Playground does not have).

## Your VPCs (02)

- H1 "Your VPCs". Tabs "VPCs" | "VPC encryption controls" (captured). Each tab has its own path.
- Table header "Your VPCs (`<n>`)" + Info. Actions, in order: refresh icon button ("Refresh VPCs"), "Actions", "Create VPC" (primary).
- **Actions menu**, captured order: Create VPC; Create default VPC; Create flow log; Edit VPC settings; Edit CIDRs; Attach > Internet gateway, Transit gateway, Virtual private gateway; Manage middlebox routes; Create encryption control; Manage tags; Delete VPC. Playground lists: "Create VPC", "Create default VPC" (disabled while the Region has a default VPC: "This Region already has a default VPC."), "Create flow log", "Edit VPC settings", "Edit CIDRs", "Attach" > "Internet gateway", "Transit gateway" (opens Create transit gateway attachment) and "Virtual private gateway", "Create encryption control" (disabled when the VPC has one: "This VPC already has an encryption control."), "Manage tags", "Delete VPC". Single selection; the selection-dependent items stay disabled until a row is selected.
- **Create default VPC** (built without a capture): a dialog with the button "Create default VPC" and the text "This Region has no default VPC. A new one gets:" with a list of the VPC (`172.31.0.0/16`), a default subnet in each Availability Zone, an internet gateway with its route, the default security group and the default network ACL. Flash "The default VPC was created.". Playground never deletes the default VPC, so the action is for one deleted with another tool.
- Property filter, placeholder "Filter VPCs by attribute or tag"; pagination and Preferences.
- **Columns**, captured order: Name | VPC ID | State | Encryption control ID | Encryption control mode | Block Public Access | IPv4 CIDR | IPv6 CIDR | DHCP option set | Main route table | Main network ACL | Tenancy | Default VPC | Owner ID.
  - Name is edited in place (pencil), as in the console: it saves the Name tag alone (`PUT /api/vpc/names/:resourceId`), so the other tags stay as they are; an empty name removes the tag. Failure flash "Failed to save the name". The lists of subnets, route tables, internet gateways, egress-only internet gateways, DHCP option sets, NAT gateways, peering connections, network ACLs and endpoints work the same.
  - VPC ID links to the details page; Main route table links to its page. Main network ACL links to its page. DHCP option set links to its page; a VPC without one reads "No DHCP option set".
  - Values: State "Available" / "Pending"; Block Public Access "Off" with the stopped (circle-slash) status icon, as captured (also on Subnets and both details pages); Tenancy "default" / "dedicated" (lower case, as captured); Default VPC "Yes" / "No"; missing values "-".
  - Encryption control mode: "Monitor" / "Enforce" (convention, capitalised). Encryption control ID links to its page, here and on the details page.
- **Split panel:** "Select a VPC above" when nothing is selected, with the hint "Select a VPC above to see its details." (convention); with a VPC selected, header `<vpc id> / <name>` (the bare ID without a name, convention) and the details page's Details container and Resource map.
- Filter properties (convention): Name, VPC ID, State, Encryption control ID, Encryption control mode, IPv4 CIDR, IPv6 CIDR, DHCP option set, Main route table, Main network ACL, Tenancy, Default VPC, Owner ID, Tag (values "key: value").
- "Delete VPC" for the default VPC is disabled with the deviation's reason (Cloudscape `disabledReason`), on the details page too.
- Empty state (convention): "No VPCs" / "You don't have any VPCs in this Region." + "Create VPC".

### VPC encryption controls (built without a capture)

- Second tab of "Your VPCs". Table "VPC encryption controls (`<n>`)", one row at a time, search over ID, name, VPC, mode, state and tags. Columns Name | Encryption control ID | VPC ID | Mode | State. Actions: "Modify encryption control", "Delete encryption control"; "Create encryption control" (primary). Empty: "No encryption controls".
- **Details page:** H1 the ID. Details: Encryption control ID (copy), Mode, State, VPC ID (copy, link), State message. Tabs:
  - "Exclusions": columns Traffic | Exclusion ("Enabled" / "Disabled"), one row for each of Internet gateway, Egress-only internet gateway, NAT gateway, Virtual private gateway, VPC peering, Lambda, VPC Lattice, Elastic File System, Global Accelerator, API Gateway.
  - "Blocking resources": Resource ID | Resource type | Description, the resources that cannot encrypt their traffic. Empty: "No blocking resources" / "Every resource in the VPC can encrypt its traffic."
  - "Tags", read-only.
- **Create encryption control:** "Name - optional", "VPC", tags. The VPC's Actions menu preselects the VPC. Errors: "Select a VPC.", "This VPC already has an encryption control." A new control is in Monitor mode.
- **Modify encryption control:** "Mode" tiles "Monitor mode" and "Enforce mode" (the texts of Create VPC). With Enforce mode, "Exclusions - optional" with one checkbox per kind of traffic, and a warning that names the blocking resources. Monitor mode keeps the exclusions. Only the exclusions that were switched are sent (see "Edits").
- **Delete encryption control:** typed confirmation, "The VPC `<vpc id>` is no longer monitored, and unencrypted traffic is allowed."
- Emulator: Enforce mode is accepted while resources block it. It reports instances whose type cannot encrypt traffic and attachments to transit gateways without encryption support. It does not block traffic or new resources. CreateTags refuses a `vec-` ID, so the tags can only be set at creation. The last page of the blocking resources has a token too; the page after it is empty.

## VPC details (03)

- H1 the bare `<vpc id>`. "Actions" button only in the capture (menu never opened); Playground: "Actions" with the list's items except "Create VPC".
- **Container "Details"** + Info, 4 columns read column by column, as captured:
  - VPC ID (copy), DNS resolution, Main network ACL, IPv6 CIDR (Network border group), Encryption control ID
  - State, Tenancy, Default VPC, Network Address Usage metrics, Encryption control mode
  - Block Public Access, DHCP option set, IPv4 CIDR, Route 53 Resolver DNS Firewall rule groups
  - DNS hostnames, Main route table, IPv6 pool, Owner ID (copy)
  - Values: "Enabled" / "Disabled"; IPv6 CIDR as `<cidr> (<network border group>)`; IPv6 pool "Amazon" for Amazon-provided blocks.
  - Playground leaves out "Route 53 Resolver DNS Firewall rule groups" (no Route 53 Resolver pages).
- **Tabs:** captured "Resource map" | "CIDRs" | "Flow logs" | "Tags" | "Related resources" | "Integrations". Playground: "Resource map", "CIDRs", "Flow logs" and "Tags".
- **Resource map tab:** H2 "Resource map" + Info; one control, the toggle "Show all details". Four columns, each a white card with an h4 title, a count and a description, on a grey canvas that scrolls sideways; node names stay on one line (columns at least 240 px wide):
  - "VPC" - "Your AWS virtual network": one node, the VPC.
  - "Subnets (`<n>`)" - "Subnets within this VPC": grouped by Availability Zone (h5 "us-east-1a"), each node with the zone letter badge (a green circle with "A") and the subnet's name or ID.
  - "Route tables (`<n>`)" - "Route network traffic to resources".
  - "Network Connections (`<n>`)" (capitalised this way on 03) - "Connections to other networks": internet gateways, NAT gateways and VPC endpoints.
  - Nodes are toggle buttons. Hovering, focusing or pressing a node highlights its chain: the node, everything downstream towards the connections and upstream towards the VPC (VPC to every subnet; subnet to its route table; route table to the connections its routes target). At rest the subnet, route table and connection connectors are drawn faintly and the VPC's lines to its subnets are hidden, as captured; the active chain is drawn in the accent blue (VPC lines included) and the other nodes are dimmed. A pressed node keeps its highlight until it is pressed again; hover and focus override it while they last (convention).
  - "Show all details" adds each node's detail line (convention): VPC and subnet CIDR, "`<n>` routes" / "1 route", "Internet gateway" / "NAT gateway" / "VPC endpoint".
  - A node with a Playground page (subnet, route table and the connections that have one) has a separate arrow icon link next to its toggle, aria label "Open `<id>`", because a link cannot sit inside a button; the VPC node links only in the split panel.
- **Tags tab** (built without a capture): `TagsTable` "Tags (`<n>`)" with "Manage tags"; EC2's modal flashes "Tags saved successfully."
- **Not found** (convention): "VPC not found" / "The VPC `<vpc id>` does not exist in this Region." with "Back to Your VPCs". The subnet, route table and internet gateway pages use the same pattern.

### CIDRs tab and Edit CIDRs (built without a capture)

- **CIDRs tab:** tables "IPv4 CIDRs (`<n>`)" with the button "Edit CIDRs" (columns CIDR | Status | Primary) and "IPv6 CIDRs (`<n>`)" (CIDR | Status | Pool | Network border group), empty "No IPv6 CIDRs". Status "Associated" / "Associating" and so on.
- **Edit CIDRs:** H1 "Edit CIDRs (`<vpc id>`)", the same tables with "Remove" per row, "Close" below (back to the CIDRs tab). Each Save and Remove takes effect at once.
  - "Add new IPv4 CIDR" opens a form under the table: "IPv4 CIDR block" with the stepper buttons, "Cancel", "Save". Errors: the format and size texts, and "The CIDR block overlaps `<cidr>`, which the VPC already has." The other rules (same private range as the VPC) are left to the emulator.
  - "Add new IPv6 CIDR" adds an Amazon-provided /56 at once.
  - The primary IPv4 block has a disabled "Remove" with the reason "The primary CIDR block of a VPC cannot be removed." A block that a subnet uses is refused by the emulator.
  - Info alert (deviation): "In the emulator, a new block gets no local route in the route tables that exist already. Route tables created afterwards have one."
- Flashes: "IPv4 CIDR block `<cidr>` was added to `<vpc id>`.", "IPv6 CIDR block `<cidr>` was added to `<vpc id>`.", "CIDR block `<cidr>` was removed from `<vpc id>`."

### Edit VPC settings (built without a capture)

- H1 "Edit VPC settings". Container "VPC details": VPC ID (text). Container "DHCP settings": select "DHCP option set" with "No DHCP option set" and every set, constraint text "Instances take the new settings when they renew their DHCP lease." Container "DNS settings": checkboxes "Enable DNS resolution" + Info and "Enable DNS hostnames" + Info. Container "Network Address Usage metrics settings": checkbox "Enable Network Address Usage metrics". Footer "Cancel", "Save".
- DNS hostnames need DNS resolution: unchecking "Enable DNS resolution" also unchecks "Enable DNS hostnames", which stays disabled while resolution is off. The API refuses the combination with 400 "DNS hostnames can only be enabled while DNS resolution is enabled."
- Saves the DHCP option set first, then one ModifyVpcAttribute per changed setting (the emulator refuses two attributes in one call), resolution on before hostnames, hostnames off before resolution. When one is refused, the ones before it are taken back. Saving without changes goes back with the flash. Flash (convention): "You have successfully modified the settings for `<vpc id>`."; failure "Failed to modify the settings for `<vpc id>`".

### Attach internet gateway (from a VPC; built without a capture)

- H1 "Attach internet gateway". Container "VPC": VPC ID (text). "Internet gateway" select listing the detached internet gateways ("`<igw id>` | `<name>`"), placeholder "Select an internet gateway", constraint "Only detached internet gateways are listed." with a "Create internet gateway" link, empty text "No detached internet gateways", error "Select an internet gateway.". Footer "Cancel", "Attach internet gateway".
- When the VPC already has a gateway (the emulator allows one per VPC): info alert "This VPC already has an internet gateway" / "`<igw id>` is attached to `<vpc id>`. A VPC can have one internet gateway.", with the select and the button disabled.
- Flash "Internet gateway `<igw id>` successfully attached to `<vpc id>`", then the VPC details; failure "Failed to attach `<igw id>`".

### Delete VPC (built without a capture)

- Modal "Delete VPC": a bold "`<vpc id>` / `<name>`" line, then "Are you sure that you want to delete this VPC? The following resources will also be deleted:" and one line per resource type the VPC has, in this order: "`<n>` subnet(s)", "`<n>` route table(s)", "`<n>` internet gateway(s) (detached and deleted)", "`<n>` egress-only internet gateway(s)", "`<n>` carrier gateway(s)", "`<n>` network ACL(s)" (without the default one), "`<n>` security group(s)" (without the default one), "`<n>` NAT gateway(s)", "`<n>` VPC endpoint(s)", "`<n>` EC2 Instance Connect endpoint(s)", "`<n>` peering connection(s)", "`<n>` flow log(s)", "`<n>` virtual private gateway(s) (detached, not deleted)", "`<n>` transit gateway attachment(s)", "`<n>` encryption control(s)". With NAT gateways, the note "Elastic IP addresses of the NAT gateways are not released. Release them on the Elastic IPs page." ("Elastic IPs page" links to the EC2 page). Typed confirmation `To confirm deletion, type "delete" in the field:`, buttons "Cancel", "Delete".
- Warning alerts before confirming, which are also the API's 409 messages (code `DependencyViolation`), each with the names of the first five resources: "Terminate the instances in this VPC first: `<ids>`.", "Delete the load balancers in this VPC first: `<names>`.", "Delete the network interfaces in this VPC first: `<ids>`." and "Take the security groups of this VPC off the network interfaces of other VPCs first: `<ids>`." (a group can be associated with another VPC). Interfaces of instances, NAT gateways and endpoints do not count. Route server endpoints (`vpc-route-servers.md`) and Client VPN target networks (`vpc-client-vpn.md`) are named the same way. The emulator does not list the interface of an EFS mount target, so nothing warns about a file system and the VPC goes without it. Every refusal comes before the first removal. A rule of a peer VPC that names a group of this one does not block the delete: EC2 deletes the group and the rule stays as a stale one.
- The API then removes, in this order: flow logs of the VPC, its subnets and interfaces; VPC endpoints; Instance Connect endpoints; NAT gateways; transit gateway attachments; open peering connections (active or waiting for an answer); virtual private gateways (detach only); internet gateways (detach, delete); egress-only internet gateways; carrier gateways; subnets; the rules in which a security group of the VPC names another one, then the non-default security groups; the encryption control; the VPC. It waits until endpoints, NAT gateways and attachments are gone and gateways are detached. Route tables and network ACLs go with the VPC.
- Two of these protect the user from the emulator: `DeleteVpc` succeeds while a virtual private gateway is attached, and that gateway can then be neither detached nor deleted; and it leaves peering connections "active" and flow logs in place.
- A refusal shows inside the modal ("Failed to delete VPC `<vpc id>`"). When a later step fails all the same, the message ends with "The VPC is still there. Already removed: `<ids>`.", and the list and the warnings in the modal are loaded again: a warning stays beside the failure unless the failure says the same. Flash "Successfully deleted VPC `<vpc id>`", then Your VPCs (from the details page) or a cleared selection (from the list).

## Create VPC (04, 05)

- H1 "Create VPC" + Info. Description "A VPC is an isolated portion of the AWS Cloud populated by AWS objects, such as Amazon EC2 instances." ("VPC and more" adds " Mouse over a resource to highlight the related resources.")
- Container "VPC settings", first field "Resources to create" + Info, "Create only the VPC resource or the VPC and other networking resources.", tiles "VPC only" | "VPC and more".
- Footer "Cancel", "Create VPC" (primary). "Preview code" is left out.

### VPC only (04)

- "Name tag - optional", "Creates a tag with a key of 'Name' and a value that you specify.", placeholder "my-vpc-01".
- "IPv4 CIDR block" + Info, radios "IPv4 CIDR manual input" (checked) | "IPAM-allocated IPv4 CIDR block". Playground shows the manual input only (no IPAM pools).
- "IPv4 CIDR", placeholder "10.0.0.0/24", constraint "CIDR block size must be between /16 and /28." Playground validates the format and the size; the emulator answers `InvalidVpc.Range` otherwise.
- "IPv6 CIDR block" + Info, radios "No IPv6 CIDR block" (checked) | "IPAM-allocated IPv6 CIDR block" | "Amazon-provided IPv6 CIDR block" | "IPv6 CIDR owned by me". Playground: "No IPv6 CIDR block" and "Amazon-provided IPv6 CIDR block" (the network border group is us-east-1).
- "Tenancy" + Info, select "Default" | "Dedicated" (convention: the options were not captured).
- "VPC encryption control ($)" + Info, description "Monitor mode provides visibility into encryption status without blocking traffic. Enforce mode prevents unencrypted traffic. Additional charges apply", tiles "None" (selected), "Monitor mode" ("See which resources in your VPC are unencrypted but allow the creation of unencrypted resources."), "Enforce mode" ("Requires all resources, except exclusions, in your VPC to be encryption-capable and blocks creation of unencrypted resources.").
- Container "Tags": "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs." Empty "No tags associated with the resource.", "Add tag", "You can add 50 more tags".
- Create: one CreateVpc with the Name and tags as TagSpecifications, then CreateVpcEncryptionControl (and ModifyVpcEncryptionControl for Enforce). If the encryption control fails, the API deletes the VPC again and answers the error. Then the VPC's details page with the flash (convention) "You successfully created `<vpc id>` / `<name>`" (the bare ID without a name); failure "Failed to create VPC".
- Validation (convention): "Enter a CIDR block in the format 10.0.0.0/16.", "CIDR block size must be between /16 and /28.", "The name can be up to 256 characters long.", and for a Name key among the tags 'Set the Name tag with "Name tag - optional" above.'. "You can add `<n>` more tags" has no period, as captured.
- The page is not a native form: "Create VPC" submits on click, and Enter in a field does nothing.

### VPC and more (05)

Fields in captured order:

- "Name tag auto-generation" + Info, "Enter a value for the Name tag. This value will be used to auto-generate Name tags for all resources in the VPC.", checkbox "Auto-generate" (checked), input "project".
- "IPv4 CIDR block" + Info, "Determine the starting IP and the size of your VPC using CIDR notation.", value "10.0.0.0/16", counter "65,536 IPs", icon buttons "Previous address", "Next address", "Next CIDR mask", "Previous CIDR mask", constraint "CIDR block size must be between /16 and /28."
  - "Next CIDR mask" enlarges the block (prefix - 1; disabled at /16, as captured); "Previous CIDR mask" shrinks it (prefix + 1; disabled at /28). The address buttons move by one block of the current size.
- "IPv6 CIDR block" + Info, radios "No IPv6 CIDR block" (checked) | "Amazon-provided IPv6 CIDR block". With a block every subnet gets a /64, the public subnets first.
- "Tenancy" + Info, select "Default" | "Dedicated".
- Expandable "Encryption settings - optional" (collapsed): "VPC encryption control ($)" as segmented "None" | "Monitor mode" | "Enforce mode".
- "Number of Availability Zones (AZs)" + Info, "Choose the number of AZs in which to provision subnets. We recommend at least two AZs for high availability.", segmented "1" | "2" (default) | "3".
  - Expandable "Customize AZs": selects "First availability zone", "Second availability zone", "Third availability zone", options "`<zone id>` (`<zone name>`)", for example "use1-az1 (us-east-1a)". A zone another AZ already uses is not offered.
- "Number of public subnets" + Info, "The number of public subnets to add to your VPC. Use public subnets for web applications that need to be publicly accessible over the internet.", segmented "0" | `<AZs>` (default).
- "Number of private subnets" + Info, "The number of private subnets to add to your VPC. Use private subnets to secure backend resources that don't need public access.", segmented "0" | `<AZs>` (default) | `<2 x AZs>`.
  - Expandable "Customize subnets CIDR blocks": one field per subnet, "Public subnet CIDR block in us-east-1a" (and "Private ..."), each with its "4,096 IPs" counter and the four stepper buttons.
  - Default layout (captured for 10.0.0.0/16, 2 AZs): public 10.0.0.0/20, 10.0.16.0/20; private 10.0.128.0/20, 10.0.144.0/20. Subnets are 4 bits smaller than the VPC (at most /28); public subnets start at the VPC address, private ones at its second half.
- "NAT gateways ($) - updated" + Info, "NAT gateway allows private resources to access the internet from any availability zone within a VPC, providing a single managed internet exit point for the entire region. Additional charges apply.", segmented "None" (default) | "Regional - new" | "Zonal". Playground: "None" | "Zonal"; "Regional - new" and the "Introducing regional NAT gateway" alert are left out (501). "Zonal" creates one NAT gateway per AZ in its public subnet (convention: the follow-up choice was not captured) and needs at least one public subnet.
- "Egress-only internet gateway" + Info (convention), "Lets the private subnets start IPv6 connections to the internet, and blocks the connections that start there.", segmented "No" (default) | "Yes". Shown only with an IPv6 block and private subnets.
- "VPC endpoints" + Info, "Endpoints can help reduce NAT gateway charges and improve security by accessing S3 directly from the VPC. By default, full access policy is used. You can customize this policy at any time.", segmented "None" | "S3 Gateway" (default).
- "DNS options" + Info, checkboxes "Enable DNS hostnames" (checked), "Enable DNS resolution" (checked).
- Expandable "Additional tags": "Add tags to the VPC and all resources within the VPC. Do not set the Name tag here. Set the Name tag under Name tag auto-generation above or directly in the visualizer.", "Add new tag", "You can add 49 more tags."
- **Preview** (H2 "Preview", next to the form; as captured the form takes a third of the page and the Preview two thirds): the resource map with the resources to create and their generated names. Column titles "VPC" (with a "Show details" link button), "Subnets (`<n>`)", "Route tables (`<n>`)", "Network connections (`<n>`)". Names, as captured for "project": `project-vpc`; `project-subnet-public1-us-east-1a`, `project-subnet-private1-us-east-1a`, `project-subnet-public2-us-east-1b`, `project-subnet-private2-us-east-1b`; `project-rtb-public`, `project-rtb-private1-us-east-1a`, `project-rtb-private2-us-east-1b`; `project-igw`, `project-vpce-s3`. NAT gateways (convention): `project-nat-public1-us-east-1a`, with Elastic IPs `project-eip-us-east-1a`. Without auto-generation the nodes show the resource type only, and connections then have no detail line (convention). Private subnets get a blue square zone badge, public ones the green circle, as captured.
- **What it creates:** the VPC (DNS settings, tenancy, encryption control); the subnets; with public subnets an internet gateway and one public route table (`0.0.0.0/0` to the gateway) associated with every public subnet; one private route table per private subnet (`0.0.0.0/0` to the NAT gateway of its AZ when NAT is "Zonal"); with an IPv6 block a `::/0` route to the internet gateway on the public route table and, with "Egress-only internet gateway", that gateway (`project-eigw`) with a `::/0` route on every private route table; with "S3 Gateway" an S3 gateway endpoint on the private route tables (else the public one, else none). Private subnets go round the AZs (private3 is in the first AZ). Every resource gets the generated Name and the additional tags.
- **Form behaviour (convention):**
  - Unchecking "Auto-generate" disables the value input; errors "Enter a value for the Name tag." and "The value can be up to 200 characters long."
  - AZ counts above the Region's zone count are disabled. "Customize AZs" errors: "Choose a different Availability Zone for each AZ." and "Choose an Availability Zone."
  - Changing the VPC block, the AZ count or the subnet counts resets "Customize subnets CIDR blocks" to the default layout. Field errors: "The CIDR block must be within the VPC CIDR block." and "The CIDR block overlaps another subnet." When the layout does not fit (a /28 VPC), the IPv4 CIDR block field shows "The subnets do not fit in the VPC CIDR block. Choose a larger VPC CIDR block or fewer subnets."
  - "Zonal" is disabled, and reset to "None", while there are 0 public subnets. "Enable DNS hostnames" is disabled while resolution is off.
  - Additional tags: at most 49; a Name key shows "Do not set the Name tag here."
  - Preview nodes without auto-generated names read "VPC", "Public subnet", "Private subnet", "Public route table", "Private route table", "Internet gateway", "NAT gateway", "VPC endpoint". "Show details" switches to "Hide details". The Preview columns have no descriptions.
  - "Create VPC" stays loading during the one API call, then opens the workflow page. The API checks the input, the subnet blocks inside the VPC and their overlaps (400) before it creates anything.

### Create VPC workflow (built without a capture)

- H1 "Create VPC workflow". A container with a status line ("Success" / "Failed") and the step list (convention, the console's wording): "Create VPC: `<vpc id>`", "Enable DNS hostnames", "Enable DNS resolution", "Create encryption control", "Verifying VPC creation: `<vpc id>`", "Create subnet: `<subnet id>`" (one per subnet), "Create internet gateway: `<igw id>`", "Attach internet gateway to the VPC", "Create route table: `<rtb id>`", "Create route", "Associate route table", "Allocate elastic IP: `<eipalloc id>`", "Create NAT gateway: `<nat id>`", "Wait NAT Gateways to activate", "Create S3 endpoint: `<vpce id>`", "Verifying route table creation". Each with a status icon ("Success", "Failed" with the emulator's message, "Not started").
- As built, the steps run in this order: VPC, DNS hostnames, DNS resolution ("Disable DNS resolution" when off), encryption control (with its `vec-` ID), verify VPC; subnets, public then private; internet gateway create and attach; public route table, its route and associations; Elastic IPs, NAT gateways and the wait; for each private subnet its route table, route (with NAT) and association; S3 endpoint; verify route tables. Each step is a status indicator ("Success", "Failed", "Not started") reading "`<label>`: `<id>`"; the IDs link to their pages; a failed step's message shows below it in red.
- A failed run shows the warning "The workflow stopped at the failed step": "The resources of the steps before it were created and stay. To remove them, delete the VPC, then release the Elastic IP addresses on the Elastic IPs page." Without an Elastic IP the second part is left out.
- Button "View VPC" (primary) in the header once the VPC exists.
- The API runs every step in one call (`POST /api/vpc/vpc-workflows`, 201) and returns the step log; a failed step stops the run and leaves what was created, as the console does. If CreateVpc itself fails, the normal error response is returned.
- The result lives in the page's state: opened without one (after a reload), the page shows the info alert "No workflow to show" / 'The steps of "VPC and more" are shown right after Create VPC runs them. Find the VPC in Your VPCs.' with a link.

## Subnets (06)

- H1 "Subnets (`<n>`)" + Info. Actions: refresh icon button ("Refresh subnets"), "Actions", "Create subnet" (primary).
- **Actions menu**, captured order: Create subnet; View details; Create flow log; Edit subnet settings; Edit IPv6 CIDRs; Replace network ACL; Replace route table; Edit CIDR reservations; Share subnet; Manage tags; Delete subnet. Playground lists: "Create subnet", "View details", "Create flow log", "Edit subnet settings", "Edit IPv6 CIDRs", "Replace network ACL" (opens Edit network ACL association), "Replace route table" (opens Edit route table association), "Edit CIDR reservations", "Manage tags", "Delete subnet". Multi selection in the console; Playground allows several rows for "Create flow log" and "Delete subnet" and needs exactly one for the other items.
- Property filter, placeholder "Find subnets by attribute or tag".
- **Columns**, captured order: Name | Subnet ID | State | VPC | Block Public Access | IPv4 CIDR | IPv6 CIDR | IPv6 CIDR association ID | Available IPv4 addresses | Availability Zone | Network border group | Route table | Internet access | Network ACL | Default subnet | Auto-assign public IPv4 address | Auto-assign customer-owned IPv4 address | Customer-owned IPv4 pool | Auto-assign IPv6 address | Owner ID.
  - Playground leaves out the columns that are always empty in the emulator: Auto-assign customer-owned IPv4 address, Customer-owned IPv4 pool.
  - VPC shows "`<vpc id>` | `<name>`" (convention) and links to the VPC; Route table "`<rtb id>` | `<name>`" links to the route table (the explicit association or the VPC's main route table). Availability Zone reads "`<zone id>` (`<zone name>`)" as captured. Internet access "Yes (public)" when the subnet's route table has a route to an internet gateway, "No" otherwise (convention). Network ACL links to the network ACL. Network border group comes from DescribeAvailabilityZones (subnets have no such field in the emulator).
- Split panel "Select a subnet" with the hint "Select a subnet above to see its details."; with one selected, header `<subnet id> / <name>` and the details container; with several, "`<n>` subnets selected" / "Select one subnet to see its details.". The single-subnet Actions items are then disabled with the reason "Select one subnet." (conventions).
- The list takes `?subnetId=` (repeatable) and `?vpcId=` as URL filters, used after Create subnet.
- Empty state (convention): "No subnets" / "You don't have any subnets in this Region."; the route table and internet gateway lists use the same pattern.

## Subnet details (07)

- H1 the bare `<subnet id>`. "Actions" with the list's items except "Create subnet" and "View details".
- **Container "Details"** (no Info), 4 columns as captured, without the fields the emulator never fills:
  - Subnet ID (copy), IPv4 CIDR (copy), Availability Zone (copy), Network ACL
  - Subnet ARN (copy), Available IPv4 addresses (copy), Network border group (copy), Default subnet, IPv6-only, DNS64
  - State, IPv6 CIDR, IPv6 CIDR association ID, VPC (link), Auto-assign public IPv4 address, Hostname type ("IP name" / "Resource name"), Owner (copy)
  - Block Public Access, Route table (link), Auto-assign IPv6 address, Resource name DNS A record, Resource name DNS AAAA record
  - Left out: Auto-assign customer-owned IPv4 address, Customer-owned IPv4 pool, Outpost ID, IPv4 and IPv6 CIDR reservations (they have their own tab).
- **Tabs:** captured "Flow logs" (selected) | "Route table" | "Network ACL" | "CIDR reservations" | "Sharing" | "Tags" | "Related resources". Playground: "Flow logs" (default), "Route table", "Network ACL" (both in `vpc-security.md` "From a subnet"), "CIDR reservations" and "Tags".

### Edit subnet settings (built without a capture)

- H1 "Edit subnet settings". Container "Subnet": Subnet ID, Name (text). Container "Auto-assign IP settings": checkbox "Enable auto-assign public IPv4 address". Container "Resource-based name (RBN) settings": "Hostname type" radios "Resource name" | "IP name"; checkbox "Enable resource name DNS A record on launch". Footer "Cancel", "Save".
- With an IPv6 block: "Enable auto-assign IPv6 address" (first in "Auto-assign IP settings"), "Enable resource name DNS AAAA record on launch" (last in the RBN container) and a container "DNS64 settings" + Info with "Enable DNS64". The emulator keeps these settings on after the block is removed, so the page also shows them while one of them is on.
- Only changed settings are sent, one ModifySubnetAttribute each; without changes the page goes back without a request. When one is refused, the ones before it are taken back. Flash (convention): "You have successfully modified the settings for `<subnet id>`."

### Edit IPv6 CIDRs (built without a capture)

- H1 "Edit IPv6 CIDRs (`<subnet id>`)". Table "IPv6 CIDRs (`<n>`)", columns CIDR | Association ID | Actions ("Remove"), button "Add IPv6 CIDR", empty "No IPv6 CIDRs" / "This subnet has no IPv6 CIDR block.". Button "Close" below, back to the details page.
- "Add IPv6 CIDR" opens a form under the table: "IPv6 VPC CIDR block" select and "IPv6 subnet CIDR block" with "Previous IPv6 address" and "Next IPv6 address", filled in with the first /64 that no subnet of the VPC uses. "Cancel", "Save". Each Save and Remove takes effect at once.
- A subnet has at most one IPv6 block: the button is then disabled with "A subnet can have one IPv6 CIDR block.". For a VPC without an IPv6 block an info alert "The VPC has no IPv6 CIDR block" links to the VPC's Edit CIDRs page.
- Errors: "Enter an IPv6 CIDR block such as 2001:db8::/64.", "The size of an IPv6 subnet CIDR block must be /64.", "The subnet CIDR block must be within the VPC CIDR block `<cidr>`.", "Another subnet uses this CIDR block."
- Flashes: "IPv6 CIDR block `<cidr>` was added to `<subnet id>`.", "IPv6 CIDR block `<cidr>` was removed from the subnet."

### CIDR reservations (built without a capture)

- **Tab:** tables "IPv4 CIDR reservations (`<n>`)" with the button "Edit CIDR reservations", and "IPv6 CIDR reservations (`<n>`)". Columns CIDR | Reservation ID | Reservation type ("Prefix" / "Explicit") | Description. Empty "No IPv4 CIDR reservations" / "This subnet reserves no IPv4 addresses." (and the same for IPv6).
- **Edit CIDR reservations:** H1 "Edit CIDR reservations (`<subnet id>`)", the same tables with "Remove" per row and the buttons "Add IPv4 CIDR reservation" and "Add IPv6 CIDR reservation" (disabled without an IPv6 block: "The subnet has no IPv6 CIDR block."), "Close" below. The form has "Reservation type" ("Prefix", "Only for the prefixes that are assigned to network interfaces." | "Explicit", "Only for the addresses that you assign by hand."), "CIDR block" and "Description - optional" (up to 255 characters). A reservation cannot be changed, only removed.
- Errors: "Enter an IPv4 CIDR block such as 10.0.0.16/28.", "Enter an IPv6 CIDR block such as 2001:db8::/80.", "The CIDR block must be within the subnet CIDR block `<cidr>`.", "The CIDR block overlaps the reservation `<cidr>`."
- Flashes: "CIDR reservation `<cidr>` was created.", "CIDR reservation `<cidr>` was removed."

### Edit route table association (built without a capture)

- H1 "Edit route table association". Container "Subnet route table settings": Subnet ID (text), "Route table ID" select (the VPC's route tables, "`<rtb id>` | `<name>`"), then the chosen table's routes (Destination, Target). Footer "Cancel", "Save".
- An explicit association is replaced (ReplaceRouteTableAssociation); a subnet on the main table gets a new association. Choosing the main route table removes the explicit association (DisassociateRouteTable: replacing onto the main table would create an explicit association with it). A table of another VPC answers 400.
- Options "`<rtb id>` | `<name>`" with the description "Main route table" on the main one, placeholder "Select a route table"; the chosen table's routes under "Routes (`<n>`)". Flash (convention): "You have successfully changed the route table association of `<subnet id>` to `<rtb id>`."

### Create subnet (08)

- H1 "Create subnet" + Info.
- Container "VPC": "VPC ID", "Create subnets in this VPC.", VPC select; then "Associated VPC CIDRs" with the keys "IPv4 CIDRs" and "IPv6 CIDRs" and the VPC's blocks.
- Container "Subnet settings", "Specify the CIDR blocks and Availability Zone for the subnet." One section per subnet, H4 "Subnet `<i>` of `<n>`":
  - "Subnet name", "Create a tag with a key of 'Name' and a value that you specify.", placeholder "my-subnet-01", constraint "The name can be up to 256 characters long."
  - "Availability Zone" + Info, "Choose the zone in which your subnet will reside, or let Amazon choose one for you.", select "No preference" plus the zones ("`<zone id>` (`<zone name>`)").
  - "IPv4 VPC CIDR block" + Info, "Choose the VPC's IPv4 CIDR block for the subnet. The subnet's IPv4 CIDR must lie within this block.", select of the VPC's blocks.
  - "IPv4 subnet CIDR block", placeholder the VPC block with a /20 (for example "172.31.0.0/20"), with the four stepper buttons (disabled while empty) and the IP counter.
  - With an IPv6 VPC (convention): "IPv6 VPC CIDR block - optional" + Info, "Choose the VPC's IPv6 CIDR block to give the subnet IPv6 addresses.", select "No IPv6 CIDR block" plus the VPC's blocks; then "IPv6 subnet CIDR block", filled in with the first free /64, with the buttons and errors of Edit IPv6 CIDRs. Two sections with the same block: "Subnet `<j>` uses this CIDR block."
  - Expandable "Tags - optional" (expanded), "No tags associated with the resource.", "Add new tag", "You can add 50 more tags."
  - "Remove" (aria label "Remove subnet `<i>`").
- "Add new subnet" below the container. Footer "Cancel", "Create subnet".
- As built: the placeholder is the VPC address with /20 (or the VPC's own size when it is smaller); "IPv4 VPC CIDR block" starts with the VPC's primary block; "Remove" shows from two sections on. Errors (convention): "Select a VPC.", "Enter an IPv4 CIDR block.", the format and size texts, "The subnet CIDR block must be within the VPC CIDR block `<cidr>`.", "This CIDR block overlaps with the CIDR block of subnet `<j>`.", "The name can be up to 256 characters long." Overlap with existing subnets is left to the emulator (`InvalidSubnet.Conflict`, 409).
- The subnets are created one by one in order (`POST /api/vpc/subnets`, 201 `{ subnets, failure }`); the first failure stops and keeps the ones created. Flash (convention): "You have successfully created `<n>` subnets: `<subnet id>`, ..." and the Subnets list filtered to them. On a partial failure: the success flash for the created ones plus the error flash "Failed to create subnet `<cidr>`" with "`<message>` The subnets after it were not created."; the created sections leave the form and the rest stay for another try. When the first subnet fails, nothing is created and the error shows as usual.
- The page is not a native form, so Enter in a field does nothing.

### Delete subnet (built without a capture)

- Modal "Delete subnet", "Are you sure that you want to delete the following subnets?" with the IDs and names, typed confirmation `To confirm deletion, type "delete" in the field:`, "Cancel", "Delete". A subnet with instances, interfaces or a NAT gateway answers DependencyViolation (409), shown in the modal as "Failed to delete subnet `<subnet id>`" with the emulator's message. A subnet with route server endpoints (`vpc-route-servers.md`) or a Client VPN target network (`vpc-client-vpn.md`), or one that a transit gateway attachment uses (`vpc-transit-gateways.md`), is refused by the API. Flash "Successfully deleted subnet `<subnet id>`" or "Successfully deleted `<n>` subnets" (conventions).

## Flow logs (built without a capture)

### Flow logs tab

On the VPC details and Subnet details pages, on the page of a network interface (`ec2-network-security.md`) and on the one of a transit gateway (`vpc-transit-gateways.md`). It lists the flow logs made for exactly that resource: a VPC's tab does not repeat the ones of its subnets.

- **Header:** "Flow logs (n)", search "Find flow logs", Refresh, "Actions" > "Manage tags", "Delete flow log", and the button "Create flow log". One row at a time.
- **Columns:** Name | Flow log ID | Filter (Accept, Reject, All) | Destination type (CloudWatch Logs, S3) | Destination name (link to the log group or the bucket) | Log file format (Text, Parquet, "-" for CloudWatch Logs) | IAM role (link) | Maximum aggregation interval | Status | Creation time.
- A transit gateway has no "Filter" column, because its flow logs have no traffic type.
- **Empty:** "No flow logs", "No flow log records the traffic of this resource.", "Create flow log".
- **Delete flow log:** the shared delete dialog, with "The records it has already written are kept."

### Create flow log

From "Create flow log" in the Actions menu of a VPC, of a transit gateway or of one or more subnets or network interfaces, or from the tab. After a create or "Cancel" the page returns to the tab, or to the list for several resources. The breadcrumbs name that list and a single resource.

- **Selected resources (n):** Name | Resource ID | State. An ID that is not in the list shows the not-found state.
- **Flow log settings:**
  - "Name - optional".
  - "Filter": "Accept", "Reject", "All" (default).
  - "Maximum aggregation interval": "10 minutes" (default), "1 minute".
  - "Destination": "Send to CloudWatch Logs" (default), "Send to an Amazon S3 bucket". The console's Amazon Data Firehose destinations are left out: the emulator writes no records to them.
  - CloudWatch Logs: "Destination log group" (choose one or enter a new name) and the shared service role field for `vpc-flow-logs.amazonaws.com`, which can create the role.
  - S3: "S3 bucket ARN" with an optional folder, "Log file format" ("Text", the default, or "Parquet"), "Hive-compatible S3 prefix", "Partition logs by hour".
- **For a transit gateway** the form has no "Filter" and shows the "Maximum aggregation interval" as the text "1 minute". The log fields and the default format are the ones of a transit gateway (`vpc-transit-gateways.md` "Flow logs").
- **Log record format:** "AWS default format" (default) or "Custom format" with "Log fields" (the records keep the order of the choice), and "Format preview".
- **Tags - optional.** Button "Create flow log".
- Several subnets or network interfaces get one flow log each. When one of them fails, none is kept, and a role made for them is deleted again. The name of a role that exists is refused before anything is made, so a failure never deletes an older role.

## Route tables (09)

- H1 "Route tables (`<n>`)" + Info. Actions: refresh icon button ("Refresh route tables"), "Actions", "Create route table" (primary).
- **Actions menu**, captured order: Create route table; View details; Set main route table; Edit subnet associations; Edit edge associations; Edit route propagation; Edit routes; Manage tags; Delete route table. Playground lists: "Create route table", "View details", "Set main route table", "Edit subnet associations", "Edit edge associations", "Edit route propagation", "Edit routes", "Manage tags", "Delete route table".
- Property filter, placeholder "Find route tables by attribute or tag".
- **Columns**, captured order: Name | Route table ID | Explicit subnet associations | Edge associations | Main | VPC | Owner ID. Edge associations lists the gateway IDs, "-" for none. Explicit subnet associations lists the subnet IDs ("-" for none, "`<n>` subnets" from three on, convention); Main "Yes" / "No"; VPC "`<vpc id>` | `<name>`" links to the VPC.
- Split panel "Select a route table" with the hint "Select a route table above to see its details."; with one selected, header `<rtb id> / <name>`, the details container and the Routes tab.

### Set main route table (built without a capture)

- Modal "Set main route table", "Are you sure that you want to set `<rtb id>` as the main route table for VPC `<vpc id>`? Subnets that are not explicitly associated with a route table use the main route table." "Cancel", "OK". Disabled for the current main table with the reason "This is already the main route table.". Flash (convention): "`<rtb id>` is now the main route table for `<vpc id>`."

### Delete route table (built without a capture)

- Modal "Delete route table", "Are you sure that you want to delete the route table `<rtb id>` (`<name>`)?", typed confirmation `To confirm deletion, type "delete" in the field:`. Disabled for the main route table with the reason "The main route table cannot be deleted. Set another route table as the main route table first." (also the API's 409 `MAIN_ROUTE_TABLE`); a table with subnet associations answers DependencyViolation (409), shown in the modal. Flash "Successfully deleted route table `<rtb id>`".

## Route table details (10)

- H1 the bare `<rtb id>`. "Actions" with the list's items except "Create route table" and "View details".
- **Container "Details"** + Info, captured: Route table ID (copy), VPC | Main (copy), Owner ID (copy) | Explicit subnet associations | Edge associations.
- **Tabs:** captured "Routes" | "Subnet associations" | "Edge associations" | "Route propagation" | "Tags" | "Related resources". Playground: "Routes", "Subnet associations", "Edge associations", "Route propagation" (`vpc-vpn.md`), "Tags".
- **Routes tab** (captured): H2 "Routes (`<n>`)" with the select "IP version" ("Both" | "IPv4" | "IPv6", options by convention) and the button "Edit routes" in the header actions, the text filter "Filter routes" below (with "`<n>` matches" while filtering; the count in the title follows the IP version), pagination and Preferences, no selection column. Columns: Destination | Target | Status | Propagated | Route Origin. Values: Status "Active" / "Blackhole"; Propagated "No"; Route Origin "Create Route Table" / "Create Route". The target is the gateway, NAT gateway, interface or instance ID ("local" for the local route), linked where Playground has the page; a prefix list destination shows its ID.
  - As built: Details has 3 columns, explicit associations as subnet links; Main has a copy button, as captured. Status "Active" with a success icon, "Blackhole" with an error icon; prefix list routes show under every IP version. Gateways, peering connections and endpoints link to their VPC pages, interfaces and instances to the EC2 pages; a target without a page is text. A prefix list destination links to the list.
- **Subnet associations tab** (built without a capture): table "Explicit subnet associations (`<n>`)" with "Edit subnet associations", columns Name | Subnet ID | IPv4 CIDR, empty "No subnet associations" / "You do not have any subnet associations."; then "Subnets without explicit associations (`<n>`)", "The following subnets have not been explicitly associated with any route tables and are therefore associated with the main route table:", same columns, empty "No subnets" / "Every subnet of this VPC has an explicit association.", shown on the main route table only.
- **Edge associations tab** (built without a capture): "Edge associations (`<n>`)", "The gateways whose incoming traffic follows the routes of this table.", button "Edit edge associations", columns Gateway ID | Type ("Internet gateway" / "Virtual private gateway") | State, empty "No edge associations" / "No gateway uses this route table."
- **Tags tab** (built without a capture): `TagsTable` with "Manage tags".

### Create route table (built without a capture)

- H1 "Create route table" + Info, description "A route table specifies how packets are forwarded between the subnets within your VPC, the internet, and your VPN connection."
- Container "Route table settings": "Name - optional" ("Create a tag with a key of 'Name' and a value that you specify."), "VPC" ("The VPC to use for this route table."). Container "Tags". Footer "Cancel", "Create route table".
- No VPC is preselected (the default VPC is not chosen for the user); without one, "Select a VPC.". Name placeholder "my-route-table-01". Flash: "Route table `<rtb id>` | `<name>` was created successfully." (without " | `<name>`" when there is none), then the details page.

### Edit routes (built without a capture)

- H1 "Edit routes". One row per route with "Destination" (input with suggestions: all IPv4 traffic, all IPv6 traffic and the prefix lists of the account), "Target" (target type select, then the target select), "Status" and "Propagated" (text), "Remove". "Add route" below. Footer "Cancel", "Save changes".
- The local routes cannot be edited or removed (the emulator refuses).
- Target types, in the select's order: "Egress Only Internet Gateway", "Gateway Load Balancer Endpoint", "Instance", "Internet Gateway", "NAT Gateway", "Network Interface", "Peering Connection", "Transit Gateway", "Virtual Private Gateway". The console also lists Carrier gateway, Core network, Outpost Local Gateway and local. The pickers list the VPC's resources (`GET /api/vpc/route-tables/:id/targets`) that are not on their way out: attached gateways, open peering connections, the transit gateways the VPC is attached to. The routes of a gateway endpoint are managed by the endpoint, and propagated routes by the propagation; both are read-only.
- Destinations must be valid CIDR blocks and unique, whatever the spelling (`2001:0db8::/32` is `2001:db8::/32`); the emulator refuses a second route with another target (`RouteAlreadyExists`) and takes an identical one without an error. Saving diffs the routes: DeleteRoute for removed, ReplaceRoute for a changed target, CreateRoute for new. The API answers 400 `VALIDATION_ERROR` for duplicate destinations and 400 `ROUTE_NOT_EDITABLE` for a change to a read-only route. Flash (convention): "Updated routes for `<rtb id>` successfully."
- As built: read-only rows (local route, gateway endpoint routes, any other target type) have no Remove; at most 50 routes. Placeholders "0.0.0.0/0", "Choose a target type", "Choose a target"; empty target list "No resources of this type in the VPC". Target options show the ID, the name as description and the state as a tag; a saved target no longer offered stays selectable. Errors: "Enter a destination.", "Enter a valid IPv4 or IPv6 CIDR block, such as 0.0.0.0/0 or ::/0, or choose a prefix list." (IPv4 blocks must be aligned), "Another route already uses this destination." (read-only rows count), "Choose a target type.", "Choose a target.", "An egress-only internet gateway takes IPv6 destinations only, such as ::/0.", "A Gateway Load Balancer endpoint takes a CIDR block as its destination."

### Edit edge associations (built without a capture)

- H1 "Edit edge associations". Table "Available gateways (`<selected>`/`<n>`)", "A gateway uses one route table. If you select a gateway of another table, it moves to this one.", multi selection, columns Name | Gateway ID | Type | State | Route table ID (the table the gateway uses today). It lists the internet gateway and the virtual private gateway of the VPC, and a detached gateway that still has its association with this table. Footer "Cancel", "Save changes". Empty: "No gateways" / "This VPC has no internet gateway and no virtual private gateway."
- Flash "You have successfully updated edge associations for `<rtb id>`.", then the tab.
- Emulator: detaching an internet gateway leaves its edge association, which then blocks the delete of the route table. A released association stays listed as `disassociated`, which Playground leaves out. A table can serve subnets and gateways at the same time.
- Emulator: a route cannot use a prefix list of AWS ("not found"). A route to a Gateway Load Balancer endpoint reads back like the one of a gateway endpoint, so Playground refuses that target for a prefix list.

### Edit subnet associations (built without a capture)

- H1 "Edit subnet associations". Table "Available subnets (`<selected>`/`<n>`)", multi selection, columns Name | Subnet ID | IPv4 CIDR | Route table ID (the subnet's current table). Below, "Selected subnets" as tokens. Footer "Cancel", "Save associations".
- Saving: subnets added get AssociateRouteTable (or ReplaceRouteTableAssociation when they have another explicit table); subnets removed get DisassociateRouteTable and fall back to the main table. Subnets of another VPC answer 400.
- As built: text filter "Filter subnet associations"; the Route table ID column reads "`<rtb id>` | `<name>`"; "Selected subnets" shows tokens or "No subnets selected.". Flash (convention): "You have successfully updated subnet associations for `<rtb id>`.", then the details page on the Subnet associations tab.

## Internet gateways (11)

- H1 "Internet gateways (`<n>`)" + Info. Actions: refresh icon button ("Refresh internet gateways"), "Actions", "Create internet gateway" (primary).
- **Actions menu**, captured: Create internet gateway; View details; Attach to VPC; Detach from VPC; Manage tags; Delete internet gateway. Playground builds all of them.
- Property filter, placeholder "Find internet gateways by attribute or tag".
- **Columns**, captured: Name | Internet gateway ID | State | VPC ID | Owner. State "Attached" / "Detached" (the emulator answers `available` for an attachment; Playground shows "Attached"); VPC ID links to the VPC.
- Split panel "Select an internet gateway above" with the hint "Select an internet gateway above to see its details."; with one selected, header `<igw id> / <name>` and its details.
- Disabled reasons (convention): "Attach to VPC" while attached "The internet gateway is already attached to a VPC."; "Delete internet gateway" while attached "Detach the internet gateway from its VPC first."

### Internet gateway details (built without a capture)

- H1 the bare `<igw id>`. Actions as the list's, without "Create internet gateway" and "View details". Container "Details": Internet gateway ID (copy), State, VPC ID, Owner (copy). Tab "Tags".

### Create internet gateway (built without a capture)

- H1 "Create internet gateway" + Info, description "An internet gateway is a virtual router that connects a VPC to the internet. To create a new internet gateway specify the name for the gateway below."
- Container "Internet gateway settings": "Name tag" ("Creates a tag with a key of 'Name' and a value that you specify."). Container "Tags - optional". Footer "Cancel", "Create internet gateway".
- Then the details page with the flash "The following internet gateway was created: `<igw id>` - `<name>`. You can now attach to a VPC to enable the VPC to communicate with the internet." (without " - `<name>`" when there is none) and the action button "Attach to a VPC". Name tag placeholder "my-internet-gateway-01".

### Attach to VPC (built without a capture)

- H1 "Attach to VPC (`<igw id>`)". Container "VPC", "Attach an internet gateway to a VPC to enable the VPC to communicate with the internet. Specify the VPC to attach below.", "Available VPCs" select (VPCs without an internet gateway), placeholder "Select a VPC", empty text "No VPCs without an internet gateway", error "Select a VPC.". Footer "Cancel", "Attach internet gateway". Flash: "Internet gateway `<igw id>` successfully attached to `<vpc id>`".
- An attached gateway gets the info alert "This internet gateway is already attached to `<vpc id>`. Detach it before you attach it to another VPC." and the form is disabled (convention).

### Detach from VPC, Delete internet gateway (built without a capture)

- "Detach from VPC": modal, "Are you sure that you want to detach the internet gateway `<igw id>` from VPC `<vpc id>`?", typed confirmation `To confirm detachment, type "detach" in the field:`, "Cancel", "Detach internet gateway". Flash "Internet gateway `<igw id>` successfully detached from `<vpc id>`". Detaching a gateway that is not attached answers 409 `Gateway.NotAttached`.
- "Delete internet gateway": modal, "Are you sure that you want to delete the internet gateway `<igw id>` (`<name>`)?", typed confirmation `To confirm deletion, type "delete" in the field:`, button "Delete internet gateway"; disabled while attached (the emulator answers DependencyViolation). Flash "Successfully deleted internet gateway `<igw id>`". The API describes the gateway first, so a missing ID answers 404 instead of the emulator's `Malformed`.

## Manage tags

EC2's "Manage tags" modal (`ManageTagsModal`, saved through `PUT /api/ec2/tags/:resourceId`) on VPCs, subnets, route tables and internet gateways. The Name tag edits the Name column.

## EC2 links

EC2 pages show VPC and subnet IDs as links to these pages (`VpcLink`, `SubnetLink` in `apps/web/src/services/vpc/components/network-links.tsx`): the instance summary and Networking tab, network interfaces, security groups, load balancers (details, network mapping, list), target groups, Auto Scaling group subnets, launch template versions and the EC2 dashboard's Default VPC.

## Emulator behaviour

Release 1.0.553 (commit `d587c760`, 2026-11-21). An operation is a stub when its `src/ops/<op>.rs` holds `//! SCAFFOLDED, NOT IMPLEMENTED:`; it answers 501 `NotImplemented`, which Playground maps to `UNSUPPORTED`.

### Source scan (2026-11-21)

`services/service-com-amazonaws-ec2-amazonec2/src/ops` has 815 operation files. Of the VPC operations, two were stubs on that release: `DisassociateVpcCidrBlock` and `EnableVgwRoutePropagation`. Both work on 1.0.1341. Implemented (among others): Describe, Create and Delete for VPCs, subnets, route tables, routes, internet gateways, egress-only internet gateways, NAT gateways, network ACLs, DHCP option sets, VPC endpoints and peering connections; Attach and Detach internet gateway; Associate, Disassociate and ReplaceRouteTableAssociation; ReplaceRoute; Describe and ModifyVpcAttribute; ModifySubnetAttribute; ModifyVpcTenancy; AssociateVpcCidrBlock; Associate and DisassociateSubnetCidrBlock; the subnet CIDR reservation operations; ReplaceNetworkAclAssociation; CreateFlowLogs; DescribeManagedPrefixLists, DescribePrefixLists; the carrier, customer, VPN and transit gateway describes; DescribeVpcBlockPublicAccessOptions; the VPC encryption control operations.

### Read-only probe (2026-11-21)

- **Default network:** one default VPC `172.31.0.0/16` (DNS resolution and DNS hostnames on, Network Address Usage metrics off, tenancy default, DHCP option set with `ec2.internal` and `AmazonProvidedDNS`), one default subnet `/20` in each of the six Availability Zones us-east-1a to us-east-1f (zone IDs `use1-az1` to `use1-az6`), a main route table with no explicit subnet associations, one default network ACL associated with every subnet, the default security group.
- **The default VPC has an internet gateway** on this release, attached, with a `0.0.0.0/0` route in the main route table. EC2's spec (written on 1.0.385) says it had none.
- `DescribeVpcBlockPublicAccessOptions` answers `off`; every VPC and subnet reports `InternetGatewayBlockMode` `off`.
- Every other list is empty: NAT gateways, endpoints, egress-only internet gateways, peering connections, customer and virtual private gateways, VPN connections, carrier gateways, encryption controls. Managed prefix lists hold the AWS lists; `DescribeVpcEndpointServices` lists many services.

### Write probe (2026-11-21)

Probe resources were named `lc-vpc-probe-*` in `10.240.0.0/12` and deleted; no instance, interface, NAT gateway or Elastic IP was left.

- **VPCs:**
  - CreateVpc answers state `pending`; DescribeVpcs reports `available` right after. Sizes outside /16-/28 answer `InvalidVpc.Range` (400) "The CIDR '`<cidr>`' is invalid."; an unaligned block (`10.252.0.1/16`) is accepted and normalised (`10.252.0.0/16`); overlapping VPC blocks are accepted (as in AWS).
  - Amazon-provided IPv6 gives a `/56` from `2600:1f00:...` (`associating`, `associated` within 300 ms), network border group `us-east-1`, `IpSource` `amazon`. Dedicated tenancy works; ModifyVpcTenancy back to default works.
  - A new VPC gets a main route table with the local route, a default network ACL (allow all, deny all) and a default security group. DNS resolution is on, DNS hostnames and Network Address Usage metrics off.
  - ModifyVpcAttribute changes one attribute per call; two answer `InvalidParameterCombination`. Each setting reads back.
  - CreateVpcEncryptionControl creates a Monitor control (`creating`, then `available`); ModifyVpcEncryptionControl `Mode=enforce` works. DescribeVpcs has no encryption fields: Playground reads DescribeVpcEncryptionControls. **A VPC's encryption control stays listed after the VPC is deleted**, so Playground deletes it first.
- **Subnets:**
  - Overlap answers `InvalidSubnet.Conflict` (400, mapped to 409); a block outside the VPC or smaller than /28 or larger than /16 answers `InvalidSubnet.Range` (400); an unaligned block is normalised (`10.248.65.5/24` became `10.248.65.0/24`). An unknown zone answers `InvalidParameterValue` naming the three zones. Without a zone the subnet goes to us-east-1a.
  - Available IPv4 addresses are the block minus 5 (4,091 for a /20, 251 for a /24). New subnets join the VPC's default network ACL.
  - CreateSubnet with an IPv6 block answered 501 on this release; it works on 1.0.1341 ("CIDR blocks and IPv6" below). IPv6-only subnets still answer 501.
  - ModifySubnetAttribute works for MapPublicIpOnLaunch, the hostname type and the resource name A record, and also accepts the IPv6 settings (AAAA record, DNS64, AssignIpv6AddressOnCreation) on IPv4-only subnets, which AWS refuses.
- **Internet gateways:** an attachment reads `available` (the console shows "Attached"). One internet gateway per VPC: a second answers `InvalidParameterValue` "Network `<vpc id>` already has an internet gateway attached". Attaching an attached gateway answers `Resource.AlreadyAssociated`; detaching from the wrong VPC `Gateway.NotAttached`; deleting an attached one `DependencyViolation`. Describing a missing ID answers `InvalidInternetGatewayID.NotFound`, but deleting a missing ID answers `InvalidInternetGatewayId.Malformed` (400).
- **Route tables and routes:**
  - CreateRouteTable adds the local routes (IPv4, and IPv6 for an IPv6 VPC). The local route cannot be created, replaced or deleted (`InvalidParameterValue`).
  - **A duplicate CreateRoute succeeds** and replaces the route (AWS answers `RouteAlreadyExists`), so the Edit routes page checks for duplicate destinations itself.
  - Routes to an internet gateway, a NAT gateway (also while pending), a network interface and an instance work; `::/0` to an internet gateway works. An unattached interface's or a pending instance's route reads `blackhole`. A route to a gateway of another VPC answers `InvalidParameterValue` "... belong to different networks"; a missing gateway `InvalidGatewayID.NotFound`; ReplaceRoute or DeleteRoute of a missing destination `InvalidRoute.NotFound`. A route to a deleted NAT gateway or a peering connection that waits for its answer reads `blackhole` (up to release 1.0.1341 the route to a deleted NAT gateway stayed `active`).
  - Route origins: `CreateRouteTable` (local) and `CreateRoute`.
  - AssociateRouteTable twice, or to a second table, answers `Resource.AlreadyAssociated`: changing a subnet's table needs ReplaceRouteTableAssociation. ReplaceRouteTableAssociation on the main association sets the main table (a new association ID each time). DeleteRouteTable while associated or main answers `DependencyViolation`.
  - CreateTags and DeleteTags work on `vpc-`, `subnet-`, `rtb-` and `igw-` IDs.
- **NAT gateways:** a public zonal gateway needs an Elastic IP (`MissingParameter` otherwise); `pending` to `available` in about 500 ms. Private gateways work. **`AvailabilityMode=regional` answers 501.** DeleteNatGateway reaches `deleted` in about 600 ms; deleted gateways stay listed (with `DeleteTime`). The Elastic IP cannot be released while the gateway uses it (`InvalidIPAddress.InUse`) and is freed when it is deleted. A subnet with a live NAT gateway cannot be deleted.
- **VPC endpoints:** an S3 Gateway endpoint (`com.amazonaws.us-east-1.s3`) is `available` at once and adds a prefix list route (`pl-...` to `vpce-...`) to its route tables; deleting it removes the route.
- **DeleteVpc:** answers `DependencyViolation` while the VPC has subnets, an attached internet gateway, a non-default security group or a VPC endpoint (and instances and interfaces, through their subnets). Custom route tables, the main route table, the default network ACL and security group and deleted NAT gateways go with the VPC.
- **Missing IDs:** describes answer `InvalidVpcID.NotFound`, `InvalidSubnetID.NotFound`, `InvalidRouteTableID.NotFound`, `InvalidInternetGatewayID.NotFound` (400; Playground maps `*.NotFound` to 404); the deletes of a missing VPC, subnet or route table answer the same `NotFound` names.

### Found while building (2026-11-21)

- The main route table of a VPC created with an Amazon-provided IPv6 block has only the IPv4 local route; CreateRouteTable adds both. Amazon-provided IPv6 blocks have no `Ipv6Pool`, only `IpSource` `amazon` (Playground shows "Amazon").
- ModifyVpcEncryptionControl `Mode=enforce` works right after Create while the control is `creating`; it reads `enforce-in-progress`, then `available`. DeleteVpc succeeds with an encryption control, which stays listed; DeleteVpcEncryptionControl removes it at once. DescribeVpcEncryptionControls with the ID of a deleted VPC answers `InvalidVpcID.NotFound`.
- Hostnames on while resolution is off answers `InvalidParameterCombination` "You cannot enable enableDnsHostnames for VPC '`<vpc id>`' while enableDnsSupport is disabled for it".
- ModifySubnetAttribute also takes one attribute per call ("Only one subnet attribute can be modified at a time.").
- Since release 1.0.1407 DescribeNetworkInterfaces lists the interface of a NAT gateway: type `nat_gateway`, requester-managed, `in-use` and without an attachment. It goes with the gateway. Earlier releases did not know it. A NAT gateway reaches `deleted` in about 640 ms.
- VPC endpoint states come back lower case (`available`), although the SDK enum is capitalised; the internet gateway attachment state `available` is missing from the SDK's `AttachmentStatus` type.
- ReplaceRouteTableAssociation onto the main table creates an explicit association with it (`Main` false), so Playground uses DisassociateRouteTable to move a subnet back to the main table.
- A route to an instance reads back with `InstanceId` only, without the interface ID. `::/0` to a network interface is accepted in a VPC without IPv6.

### CIDR blocks and IPv6 (1.0.1341)

- **VPC blocks:** AssociateVpcCidrBlock takes a /16 to /28 from the same private range as the primary block, from 100.64.0.0/10 or from a public range (another private range answers `InvalidVpc.Range`), and normalises an unaligned one. A block that overlaps the VPC answers `InvalidParameterValue`. Removing the primary block answers `OperationNotPermitted`, removing one that a subnet uses `InvalidCidrBlock.InUse`. Removed blocks stay in DescribeVpcs as `disassociated`; Playground hides them.
- **An existing route table, the main one included, gets no local route for a block added later.** A table created afterwards has it.
- An Amazon-provided block added later has a network border group only when the request names one, so Playground sends the Region.
- **Subnet blocks:** one IPv6 /64 per subnet (a second answers `CidrLimitExceeded`); outside the VPC's block `InvalidSubnet.Range`, one that is taken `InvalidSubnet.Conflict`. The block can be removed while auto-assign IPv6 is on, and the setting stays on.
- **CIDR reservations:** IPv4 and IPv6, both types. One outside the subnet or over another reservation is refused. The available IPv4 address count does not change with a reservation.
- An IPAM-allocated block for an existing VPC and IPv6-only subnets answer 501.

### Flow logs (1.0.1341)

- A flow log to CloudWatch Logs needs a role ARN, but the emulator does not check it: with a role that does not exist or does not trust `vpc-flow-logs.amazonaws.com` the flow log is ACTIVE and its delivery status SUCCESS. Playground looks the role up first and answers `InvalidRole` when it is missing.
- The log group is created when it does not exist. Records arrive a few seconds after the interval's traffic, and an interface without traffic gets NODATA records.
- An S3 destination gets gzip objects, and the emulator writes the bucket policy. A bucket that does not exist comes back in `Unsuccessful` of a 200 response, which Playground turns into an error.
- A Firehose destination is accepted and shown as active, but no record arrives. An S3 destination with the Parquet file format gets `.log.parquet` files since release 1.0.1407, and got none before.
- Since release 1.0.1407 a flow log of a VPC, subnet or network interface needs a traffic type, and an S3 folder named `AWSLogs` is refused.
- The aggregation interval is 60 or 600 seconds. An unknown field in the format is `InvalidParameter`.
- The same resource, filter and destination again is `FlowLogAlreadyExists`.
- A deleted network interface leaves its flow logs in place, active and found by its ID.
