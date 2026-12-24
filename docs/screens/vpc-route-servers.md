# Amazon VPC Route Server

Route servers learn routes from network appliances over BGP and put them into route tables. The side nav item is "Route servers", the last one of "Virtual private cloud". It is built without a capture, from console conventions and the VPC user guide, which names the tabs, fields and actions. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

Left out: "Enable SNS notifications" (the emulator stores the setting but creates no topic) and the routing database (no BGP session comes up, so it is always empty).

## Route servers

- **List:** H1 "Route servers", columns Name, Route server ID, State, Amazon side ASN, VPC ID, Persist routes, Persist duration. "Filter by VPC" applies to the associated VPC. A deleted route server stays listed until the emulator restarts.
- **Actions:** "Modify route server", "Manage tags", "Delete route server". All are disabled for a deleted route server. Delete is also disabled while a VPC is associated: "Disassociate it from `<vpc id>` first."
- **Create route server:**
  - "Route server settings": "Name - optional", "Amazon side ASN", "Persist routes" with "Enable" and "Disable" (default), and with Enable "Persist duration" from "1 minute" (default) to "5 minutes".
  - Message: "Enter a whole number from 1 to 4294967295."
- **Modify route server** is a dialog with "Persist routes" and "Persist duration".
- **Details:** Route server ID, State, Amazon side ASN, VPC ID, Association state, Persist routes, Persist duration. Tabs:
  - "Association": VPC ID and State, with "Disassociate route server". Without a VPC it says "No association" and has "Associate route server". That dialog shows the route server ID and has the field "VPC ID" ("Select a VPC.").
  - "Route server endpoints": Name, Route server endpoint ID, State, Subnet ID, ENI ID, ENI address. Actions "Manage tags" and "Delete route server endpoint"; button "Create route server endpoint", disabled without a VPC: "Associate the route server with a VPC first."
  - "Route server peers": Name, Route server peer ID, State, Route server endpoint ID, Peer address, Peer ASN, Peer liveness detection, BGP status, BFD status. Actions "Manage tags" and "Delete route server peer"; button "Create route server peer", disabled without an endpoint: "Create a route server endpoint first."
  - "Propagations": Route table ID, State. Action "Disable propagation"; button "Enable propagation", disabled without a VPC. Its dialog shows the route server ID and has the field "Route table" ("Select a route table."), which lists the route tables of the VPC that the route server does not propagate to yet.
  - "Tags".
- **Create route server endpoint** (`/create-endpoint`): "Name - optional", "Route server" (text), "Subnet" with the subnets of the VPC ("Select a subnet."), tags.
- **Create route server peer** (`/create-peer`): "Name - optional", "Route server endpoint ID" ("Select a route server endpoint."), "Peer address" ("Enter an IPv4 address."), "Peer ASN", "Peer liveness detection" with "BGP keepalive" (default) and "BFD", tags.
- Both forms return to their tab.

## Rules Playground adds

- A route server with endpoints cannot be disassociated: "Delete the route server endpoints of `<id>` first."
- An endpoint needs a route server with a VPC.
- Delete subnet and Delete VPC are refused while they hold a route server endpoint: "Delete the route server endpoints in this subnet first: `<endpoint id>` (`<name>`).", the same with "in this VPC". The Delete VPC dialog shows the reason before the delete too.

## Emulator behaviour

- States change after about a second: a route server goes from `pending` or `modifying` to `available`, an association from `associating` to `associated`. Endpoints, peers and propagations start as `pending`.
- Nothing speaks BGP. Every peer reports the BGP status `down` (and the BFD status `down` with BFD), and no route table gets a route.
- With SNS notifications on, a route server reports the ARN of a topic that does not exist.
- A route server without a VPC takes endpoints in any subnet, and the network interface of an endpoint is not in the list of network interfaces.
- A subnet or a VPC can be deleted while it holds a route server endpoint. The endpoint then stays `available`.
- Disassociating keeps the endpoints and ends the propagations. Deleting the VPC ends the association. Deleting a route table ends its propagation.
- A peer takes any IPv4 address, also one outside the VPC.
- An endpoint with peers and a route server with an association cannot be deleted (`IncorrectState`). Deleting a route server deletes the endpoints and peers it still has.
- Deleted route servers, endpoints and peers stay listed with the state `deleted` until the emulator restarts.
