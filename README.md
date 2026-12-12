# Campus Device Catalogue Service

Task 2A.2 (issue #5) provides GET /api/devices on port 7071. Use Node 22. Run
`npm ci` and `npm run verify` for offline checks after installation. The tests
use an in-memory repository and locally signed test tokens.

For a live local run, configure local.settings.json from the example with the
Test Cosmos account, Auth0 tenant hostname (without scheme) and API audience.
Use the Functions runtime and a local storage emulator. Run `npm start`.

## Response contract

`curl 'http://localhost:7071/api/devices?category=laptop&modelId=mbp-14'`

Successful responses are arrays of active models. A public example:

```json
[{"id":"1","modelId":"mbp-14","brand":"Apple","model":"MacBook Pro 14","category":"laptop"}]
```

With a verified Auth0 RS256 bearer access token, each item also contains
`totalUnits` (all physical units) and `availableUnits` (only status available).
Visitors receive neither field. A zero is a known count. These names follow
the revised web contract in place of the earlier Count names in issue #5.

Optional filters combine with AND. Category is case-insensitive (laptop,
tablet, camera, audio, accessory). Model IDs are exact after trimming.
An empty list is 200. A specific modelId without a matching active model
returns 404. Empty, repeated or unsupported filter values return 400.
Invalid credentials return 401. Authentication service failures return 503.
Responses include x-correlation-id.
