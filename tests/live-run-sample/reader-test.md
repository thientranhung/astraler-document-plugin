# Reader test, 2026-11-14

Language: English pages (`docs/`, `internal/**` excluded). One reader.

## Summary

**Shared findings:** none can be shared, because only one reader ran. Every finding below comes from that one reader.

**Page jumps outside the path, per reader:**

| Reader | Pages read | Jumps off the path |
|---|---|---|
| Integrator (states, refund request, refund errors) | 6 | 3 (order-states, http-server, changelog) |

**Findings mapped to the page that has to change:**

| Finding | Page to change |
|---|---|
| order-states is not linked from the index or the API reference | index (Read by role), reference/api |
| Refund row lists only ERR-3 and ERR-4; three refusals have "no error code" with no status or body given | reference/api, reference/order-states |
| Error statuses look wrong (not found is 403, window closed is 404); the 40 codes repeat 10 meanings four times; ERR-3/13/23/33 all mean "Order not found" | reference/errors |
| "Request id" is never defined or located; no retryable vs non-retryable guidance | reference/errors |
| Refund request body, content type, required fields and response fields are missing | reference/api |
| Refund window length and who passes it are unclear | reference/order-states, reference/api |
| Status strings shown to users and how an order becomes `paid` are marked *(to confirm)* | reference/order-states |
| No base URL, authentication, error body shape or order schema | reference/api, reference/http-server |
| ERR-5 meaning differs between errors and order-states | reference/errors, reference/order-states |
| index says "written from the code" while pages are drafts with open gaps | index |

## Report: integrator

## Integrator calling the API: find the order states, the request that moves a paid order to refunded, and the errors it can return

Outcome: partly reached. The states and the refund route are findable, but the error list for refund is incomplete and contradictory, and the request body and error response shape are not documented.

Pages read, in order (6): index.md → reference/api.md → reference/errors.md → reference/order-states.md → reference/http-server.md → reference/changelog.md
Page jumps outside the path: 3.
- order-states.md: the index path (API reference, then Error codes) never links it. I found it by listing the docs directory and choosing it from its title.
- http-server.md: opened from the title to check for base URL, auth and timeouts.
- changelog.md: opened to check for version or behaviour notes.

### Stuck
| Page | Where | What the reader could not do or decide |
|---|---|---|
| api.md | "Orders" table, refund row | The request is `POST /v1/orders/{id}/refund` with `amount_cents`. The page does not say whether the body is JSON, the content type, or the response fields. It does not say whether `amount_cents` is required or what its minimum is. order-states.md says a zero amount is not checked *(to confirm)*. |
| api.md vs order-states.md | refund row vs "Requests that are refused" | api.md lists only ERR-3 and ERR-4 for refund. order-states.md says a refund on a non-paid order and a refund above the total are refused "with no error code". The reader cannot tell what HTTP status or body those return, so cannot write error handling. |
| errors.md | "Codes" table | The HTTP statuses are implausible: "Order not found" is 403 and "Refund window closed" is 404. ERR-1 is "Invalid query" at 401. Statuses run through 400 to 429 in sequence. The reader cannot tell whether to branch on HTTP status or on `code`. |
| errors.md | ERR-3, ERR-13, ERR-23, ERR-33 | Four codes all mean "Order not found". The same duplication applies to every meaning (ERR-4, 14, 24 and 34 are all "Refund window closed"). The reader cannot tell which code the refund route returns. api.md says ERR-3 and ERR-4, and order-states.md says ERR-4. |
| errors.md | "What the caller should do" column | Every row says "Fix the request and retry, or contact the platform team with the request id". The page never says where the request id is found. It gives no guidance on retryable vs non-retryable errors, for example ERR-6 "Payment provider unavailable". |
| order-states.md | "Refund window" paragraph | The window is "a duration that the caller of Refund passes in". The reader does not know whether the HTTP caller passes it (api.md lists only `amount_cents`) or what its value is. The page also says a 72-hour constant is unused. The reader cannot tell the actual window. |
| order-states.md | States table | "Shown to users as" is *(to confirm)* for every state. The reader cannot tell the string values the API returns in the order's status field. The page gives code values only. |
| order-states.md | `pending` → `paid` row | The condition and the trigger are unknown *(to confirm)*. No API route in api.md moves an order to paid. The reader cannot tell how an order becomes paid, so cannot test the refund end to end. |
| (all pages) | n/a | There is no base URL, authentication, error response body shape, or order JSON schema. |

### Terms used before they are defined
| Term | First used on | Defined on (or "nowhere") |
|---|---|---|
| ERR-n codes | api.md, "Orders" table | errors.md, which is a numbered list with no per-route mapping |
| "refund window" | api.md, "Orders" table | order-states.md, "Transitions" (duration unknown) |
| "request id" | errors.md, "What the caller should do" | nowhere |
| "the `orders` package" | order-states.md intro | nowhere (internal code term for an API reader) |
| "Support tool" and "Storefront" (callers) | api.md, "Orders" table | nowhere. It is unclear whether refund is restricted to the support tool. |

### Missing information
| Needed for | What is missing | Where the reader expected it |
|---|---|---|
| Refund call | Request body format and the response ("The refund") fields | api.md |
| Refund call | Authentication, and whether only the support tool may call refund | api.md |
| Error handling | The HTTP status and `code` for the three refusals "with no error code" | errors.md or api.md |
| Error handling | An error response example showing the `code` field and the request id | errors.md |
| Error handling | Whether ERR-3 or its duplicates (13, 23, 33) apply, and what ERR-1 to ERR-40 mean in other routes | errors.md |
| State handling | The status values as they appear in the API, and the order JSON schema | order-states.md or api.md |
| Testing | How an order becomes `paid` | order-states.md, api.md |
| Refund timing | The actual refund window length | order-states.md |
| Navigation | A link to order-states.md from index.md or api.md | index.md, "Read by role" |
| Partial refunds | The page says any accepted amount sets the status to `refunded`. A second refund is refused as not paid. | order-states.md has this, but api.md does not mention it. |

### Repeated or contradictory content
| Pages | What repeats or disagrees |
|---|---|
| api.md vs order-states.md | api.md says refund returns ERR-3 and ERR-4. order-states.md adds three refusals with no code. |
| errors.md | ERR-1 to ERR-40 repeat 10 meanings four times each, with different numbers and statuses and "(case n)" labels. |
| errors.md vs order-states.md | errors.md describes ERR-5 as "Order already cancelled". order-states.md uses ERR-5 only for cancel on a cancelled order, and the other cancel refusals have no code. |
| order-states.md | The States table says `cancelled` is "cancelled before payment". Both tables agree on this, but "Shown to users as" repeats *(to confirm)* four times. |
| api.md vs index.md | index.md says the site is "written from the code", while every page is marked `status: draft` and has *(to confirm)* gaps. |

### Had to leave the docs
| Page | Link or reference that points outside |
|---|---|
| api.md, intro | "Source: the router in `cmd/server`" (code, not opened) |
| http-server.md, intro and "How the service starts" | `cmd/server` and the `server` package (code, not opened) |
| order-states.md, intro | The `orders` package (code, not opened) |

What I can answer from the docs:
- **States:** `pending`, `paid`, `refunded` and `cancelled`. Paid goes to refunded by refund only. `refunded` and `cancelled` are final.
- **Request:** `POST /v1/orders/{id}/refund` with `amount_cents`.
- **Errors listed for it:** ERR-3 and ERR-4 in api.md. The refusals in order-states.md have no code.
