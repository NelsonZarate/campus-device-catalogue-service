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

## Catalogue seed (Tasks 6.1, 6.5.1 and 6.5.3)

Use Node 22 and run `npm ci` after cloning. Choose a target explicitly.
Both DeviceModels and PhysicalDevices must already exist in DeviceInventoryDB
with partition key `/modelId`. Add `--check` to count expected IDs by point
read without writing. Omit it to create missing documents.

### Local emulator

Set `COSMOS_ENDPOINT=https://localhost:8081/`, `COSMOS_DATABASE_NAME=DeviceInventoryDB`
and the emulator's `COSMOS_KEY` in the ignored local.settings.json Values
object or environment. Environment values take precedence. Trust the emulator
certificate (for example via NODE_EXTRA_CA_CERTS) before connecting.

```sh
npm run seed -- local --check
npm run seed -- local
```

### Azure Test

Use an Azure CLI session with access to the Test Function App settings.
Select the Test subscription before running these commands.

```sh
az login
export AZURE_FUNCTIONAPP_NAME=func-cat-test-g6561495
npm run seed -- test --check
# Only when intending to add missing records
npm run seed -- test
```

Azure targets read the endpoint, key and database from the selected Function
App in memory. Keep credentials out of Git and logs. The script checks
`func-cat-<stage>-<student ID>` against the requested stage and requires
the matching HTTPS account `cosmos-campus-loan-<stage>-<student ID>.documents.azure.com`.
Production uses the Terraform suffix `prod`. The Azure Test read-only check
found all five expected models and nine units. It does not count unrelated records.

| Model ID | Brand and model | Total | Initially available |
| --- | --- | ---: | ---: |
| mbp-14 | Apple MacBook Pro 14 | 3 | 2 |
| ipad-air | Apple iPad Air | 2 | 2 |
| eos-r6 | Canon EOS R6 | 1 | 1 |
| h4n-pro | Zoom H4n Pro | 1 | 0 |
| usb-c-hub | Anker USB-C Hub | 2 | 2 |

Use eos-r6 for the last-unit reservation test and h4n-pro for the waitlist.
Two devices start in maintenance. No loan or user records are created.

The script uses stable IDs and create-only writes. An unconditional upsert
could reset a live reservation. After a conflict the script checks that the
same item exists in the same partition before counting it as preserved.
It leaves existing documents unchanged, including their timestamps, status
and currentLoanId. Re-run after an interruption to create only missing items.
The seed does not reset stock or update existing model details.

### Test verification on 12 December 2026

DeviceModels and PhysicalDevices started empty. After each run, the catalogue
repository read back the documents from Cosmos DB. All 14 IDs and ETags
matched between runs. No duplicates were found.

| Run | Models created | Models preserved | Units created | Units preserved |
| --- | ---: | ---: | ---: | ---: |
| First | 5 | 0 | 9 | 0 |
| Second | 0 | 5 | 0 | 9 |

The public catalogue returned five active models without stock fields.
The authenticated use case returned the counts above. Automated tests
also cover reserved and loaned units using in-memory data.

## Continuous integration (Task 6.2)

Catalogue CI runs on pushes, pull requests to main and manual runs in GitHub
Actions. It uses Node 22 and the committed lockfile. CI skips install scripts
because the offline tests and build do not need the Azure Functions host.
Use normal `npm ci` locally if you also want to start the host.

Run `npm run verify` for the same checks locally. This runs TypeScript,
ESLint, Prettier, Vitest with V8 coverage and the build. Use `npm run format`
to fix formatting before committing. For a quick test run, use `npm test`.

Open `coverage/index.html` locally or download the `catalogue-coverage`
artifact from a successful run within 14 days. The report includes untested
source files and the seed script. Coverage is reported without a minimum
threshold.

### Deployment and repeatability

Pushes to main publish the verified ZIP to Test, seed missing records and
check health, database connectivity and a non-empty public catalogue without
stock counts. Pull requests and other branches run checks only.

In Actions → Catalogue CI/CD → Run workflow, choose main and a target.
The default `checks` skips deployment. Select `test` to repeat the deployment
and seed. With the full inventory present, expect zero created, five models
preserved and nine units preserved. The offline tests reproduce this second
run and verify that reserved and loaned units retain their status and
`currentLoanId` even after an interrupted seed.

Selecting `staging` or `production` promotes the same ZIP in order through
Test, Staging and, if requested, Production. Each deployment runs the same
seed with its job name as the target, including the demo inventory above.
Only enable promotion where these records are intended. Both higher stages
require preconfigured GitHub environments with required reviewers for each
requested stage. The workflow stops if it cannot verify those rules.
Each environment needs a main-only branch rule, AZURE_FUNCTIONAPP_NAME and
OIDC secrets AZURE_CLIENT_ID, AZURE_TENANT_ID and AZURE_SUBSCRIPTION_ID.
The identity must be able to publish and read its Function App settings.
No separate Cosmos key is stored in GitHub.

## Internal calls (Task 3.3.2)

Wrap each internal handler at registration with `handler: requireServiceKey(handler)`.
This helper does not register a route. Both inventory routes use this wrapper.
Public browsing and Auth0 access tokens remain separate.

Set the same private, environment-specific `INTERNAL_SERVICE_KEY` in Catalogue
and Loan. Keep it out of Git, the React client and logs. Loan sends it as
`x-service-key` over HTTPS. Missing or incorrect credentials return 401.
Missing configuration or the Terraform placeholder returns 503.
The shared key proves possession, not the identity of a particular service.

## Internal inventory (Task 2A.3)

Both routes require the service key described above. Loan creates the loan ID
before calling Catalogue. The React app must never call these routes directly.

| Method and path | Example JSON body | Purpose |
| --- | --- | --- |
| POST /api/internal/models/eos-r6/allocate | `{"loanId":"loan-a"}` | Choose an available unit for a model |
| PATCH /api/internal/units/eos-r6-01 | `{"action":"allocate","modelId":"eos-r6","loanId":"loan-a"}` | Reserve a known unit |
| PATCH /api/internal/units/eos-r6-01 | `{"action":"release","modelId":"eos-r6","loanId":"loan-a"}` | Release after a failed loan write or a return |

Success returns 200 with deviceId, modelId, assetTag, status, currentLoanId
and etag. Catalogue reads the ETag and uses IfMatch to change the unit.
A stale write cannot overwrite a newer booking. Model allocation can try
another free unit. A repeat model request can reuse a matching active
reservation. Loan must still handle request idempotency across services.

Malformed input returns 400. Missing units and inactive models for allocation
return 404. No available stock, a conflicting update or a release for the
wrong loan returns 409. A successful release clears currentLoanId. A repeat
release returns 409 and cannot release a later booking.

Run `npm run verify` for offline tests. The last-camera test uses the demo
inventory in memory. A separate SDK mock checks IfMatch and the Cosmos
412 conflict mapping. Neither test writes to Azure.
