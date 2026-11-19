# Shared API Contract

**CMPE 331 / Healthora · Task 00**

These conventions apply to the Express API. H1 schema work and U1 migration runner work can proceed using the shared conventions. Module owners define endpoint-level contracts immediately before implementing their modules.

## Request and response conventions

- Mount application endpoints under `/api/v1`.
- Protected requests use `Authorization: Bearer <FIREBASE_ID_TOKEN>`. Verify the Firebase ID token on the server and resolve the verified UID through `app_users.firebase_uid`. Derive the caller's identity solely from the verified token. Never use a body or query `userId` to establish identity or ownership.
- Use snake_case in PostgreSQL and camelCase in API JSON. For example, `plan_id` maps to `planId`. Serialize every `BIGINT` identifier and identifier reference as a JSON string to preserve precision.
- Serialize calendar dates as `YYYY-MM-DD`. Day-based behavior uses `Europe/Istanbul`. Serialize PostgreSQL `TIMESTAMPTZ` values as ISO-8601 timestamps with an explicit UTC offset or `Z`.

## Errors

Return failures as JSON using this envelope. `code` is a stable machine-readable identifier, `message` is safe for clients to display, and `details` contains safe structured information or `null`.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains an invalid value.",
    "details": null
  }
}
```

| HTTP status | Shared meaning |
| --- | --- |
| `401 Unauthorized` | The Firebase ID token is missing, invalid, or expired. |
| `404 Not Found` | The resource is absent or outside the caller's ownership. Use the same response for both cases. |
| `409 Conflict` | The request conflicts with current state, such as switching plans after today's check-in. |
| `413 Content Too Large` | The request or upload exceeds the configured size limit. |
| `415 Unsupported Media Type` | The request or upload has an unsupported media type. |
| `422 Unprocessable Content` | The request is readable but fails field or domain validation. |
| `502 Bad Gateway` | The upstream AI service failed or returned an unusable response. |
| `504 Gateway Timeout` | The upstream AI service did not respond within the configured deadline. |

## Module ownership

| Owner | Modules |
| --- | --- |
| Hasan | H1–H6 |
| Ufkun | U1–U7 |

Each placeholder is completed just before implementation with the applicable method, path, authentication and ownership checks, request and response fields, and errors. Infrastructure modules with no HTTP surface record that fact in their section.

### H1 — Data model

Schema contract established by the completed H1 deliverable. Record an HTTP surface here only if one is required. [Data model](DATA_MODEL.md)

### H2

Endpoint contract pending module implementation.

### H3

Endpoint contract pending module implementation.

### H4

Endpoint contract pending module implementation. Resolve the BMR and activity multiplier policy before finalizing calculation fields. [Decisions](DECISIONS.md)

### H5

Endpoint contract pending module implementation.

### H6

Endpoint contract pending module implementation.

### U1 — Migration runner

Runner input and directory boundaries are defined in the data model. Record an HTTP surface here only if one is required. [U1 migration](DATA_MODEL.md#u1-migration)

### U2

Endpoint contract pending module implementation.

### U3

Endpoint contract pending module implementation.

### U4

Endpoint contract pending module implementation.

### U5 — AI integration

Public endpoint contract pending module implementation. Coordinate upstream request and response details with the AI team. [AI contract](AI_CONTRACT.md)

### U6

Endpoint contract pending module implementation.

### U7 — Express hosting

Deployment and any applicable operational endpoint contracts are pending the hosting decision. [Decisions](DECISIONS.md)
