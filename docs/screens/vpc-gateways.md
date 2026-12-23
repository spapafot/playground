# Amazon VPC gateways and shared network resources

The pages next to the ones in `vpc.md`: NAT gateways first, then the other gateways and shared resources as they are added. All of them are built without a capture, from console conventions and the AWS documentation. The shared chrome, the resource IDs as links and "Manage tags" are described in `vpc.md`.

## What the pages share

- **List:** a `ResourceTable` with single selection, "Find `<resources>`" search over the IDs, names, states and tags, an "Actions" menu and the primary button "Create `<resource>`". Actions that a resource cannot take stay in the menu, disabled with the reason.
- **Create page:** the container "`<Resource>` settings", the container "Tags", "Cancel" and "Create `<resource>`". Fields are checked on submit and show their message under the field. A name goes into the `Name` tag. After a success the page opens the new resource.
- **Details page:** H1 is the ID, "Actions" on the right, the container "Details", then tabs. An unknown ID shows "`<Resource>` not found" with "Back to `<list>`".
- **Delete:** typed confirmation, "delete".

## NAT gateways

### List

- H1 "NAT gateways", columns: Name, NAT gateway ID, Connectivity type, State, State message, Primary public IPv4 address, Primary private IPv4 address, Primary network interface ID, VPC, Subnet, Created, Deleted.
- Actions: "Edit secondary IP address associations", "Manage tags", "Delete NAT gateway". Editing needs the state Available; a deleting, deleted or failed gateway cannot be deleted.
- The delete dialog says that routes to the gateway stop working and, for a public gateway, that its Elastic IP addresses stay allocated.
- A deleted gateway stays in the list with the state "Deleted".

### Create NAT gateway

- "Name - optional", "Subnet", "Connectivity type" ("Public", "Private").
- Public: "Elastic IP allocation ID" lists the addresses nothing uses, with the button "Allocate Elastic IP", which allocates one and selects it. "Additional settings" holds "Secondary Elastic IP allocation ID - optional".
- Private: "Primary private IPv4 address - optional". The address must be in the subnet's range, outside the first four addresses and the last one, which AWS keeps.
- Messages: "Select a subnet.", "Select an Elastic IP or allocate one.", "Enter an IPv4 address such as 10.0.0.10."
- Left out: the availability mode "Regional", and secondary private addresses at creation (the edit page adds them afterwards).

### Details

- Details: NAT gateway ID, Connectivity type, State, State message, VPC, Subnet, Primary public IPv4 address (opens the Elastic IP), Primary private IPv4 address, Primary network interface ID, Created, Deleted.
- Tab "Secondary IPv4 addresses": Private IPv4 address, Public IPv4 address, Allocation ID, Association ID, Network interface ID, Status, Failure message, with the button "Edit secondary IP address associations".
- Tab "Monitoring": a graph for each `AWS/NATGateway` metric, with the time range and refresh controls of the other Monitoring tabs.
- Tab "Tags".

### Edit secondary IP address associations

- The current secondary addresses with "Remove". After a removal, "Maximum drain duration - optional" takes 1 to 4000 seconds (default 350).
- "Add a secondary address": an Elastic IP for a public gateway; for a private one "Do not add an address", "Auto-assign an address of the subnet" or "Enter an address".
- One save either removes or adds, because a gateway takes no new address while one drains. The add section says why it is closed: a removal waits to be saved, an address is changing, or the gateway has its maximum (2 addresses for a public gateway, 8 for a private one, the primary included).

### Emulator behaviour

- `AvailabilityMode=regional` and secondary private addresses at creation answer 501.
- The primary address cannot be disassociated.
- The gateway's network interface is not listed and cannot be described, so Playground shows its ID as text.
- An available gateway publishes its metrics every minute, and every value is 0: nothing in the emulator sends traffic through a gateway.

## Egress-only internet gateways

- **List:** H1 "Egress-only internet gateways", columns Name, Egress-only internet gateway ID, State, VPC ID. Actions: "Manage tags", "Delete egress-only internet gateway".
- **Create:** "Name - optional", "VPC". Message: "Select a VPC."
- **Details:** Egress-only internet gateway ID, State, VPC ID. Tab "Tags".
- The delete dialog says that routes to the gateway stop working.

### Emulator behaviour

- A VPC takes several gateways, also without an IPv6 block, and routes for IPv4 destinations are accepted too.
- A missing ID answers an empty list, which Playground turns into a 404. The describe call has no filter by VPC.

## Peering connections

Both VPCs are in the same account and Region. The console's "Another account" and "Another Region" choices are left out.

### List

- H1 "Peering connections", columns: Name, Peering connection ID, Status, Requester VPC, Accepter VPC, Requester CIDRs, Accepter CIDRs, Requester owner ID, Accepter owner ID, Expiration time.
- Actions: "Accept request" and "Reject request" (only while the status is Pending acceptance), "Edit DNS settings" (only when active), "Manage tags", "Delete peering connection" (only while pending or active).
- "Accept VPC peering connection request" and "Reject VPC peering connection request" show both VPCs before "Accept request" or "Reject request". After an accept the message reminds the user of the routes both VPCs need.
- The delete dialog has the checkbox "Delete related route table entries"; without it the routes stay as blackhole routes.

### Create peering connection

- "Name - optional", "VPC ID (Requester)", "VPC ID (Accepter)".
- Messages: "Select a VPC (Requester).", "Select a VPC (Accepter).", "Choose two different VPCs.", "The CIDR blocks of the VPCs overlap. Choose VPCs without a common address range." The API checks every block of both VPCs before the request, because a failed connection cannot be deleted.

### Details

- Details: Peering connection ID, Status, Status message, Expiration time, then VPC, CIDRs, IPv6 CIDRs and owner ID of the requester and of the accepter. While the request waits, an info box says to accept it first.
- Tab "DNS": "Requester DNS resolution" and "Accepter DNS resolution", with "Edit DNS settings".
- Tab "Route tables": the route tables with a route through the connection, and those destinations.
- Tab "Tags".
- **Edit DNS settings:** one checkbox per side. Both VPCs need DNS hostnames; the page names the ones that have them off.

### Emulator behaviour

- A request passes through Initiating request, then waits for an answer. A VPC peered with itself, or overlapping blocks, ends as Failed.
- The same two VPCs again is `VpcPeeringConnectionAlreadyExists`.
- A rejected, failed or deleted connection stays in the list and cannot be deleted.
- After a delete, the routes through the connection stay with the state Blackhole.
- `DeleteVpc` succeeds while the VPC has a peering connection and leaves it active, so Playground's Delete VPC removes the connection first.
