You are reviewing documentation pages against their sources of truth in this repository. Another model wrote the pages. Your job is to find what is wrong in them. You have read-only access; change nothing.

Pages to review (paths from the repository root), each followed by the sources of truth to check it against:
{{PAGES}}

Read each page in full. For every statement on it, open the source that would make it true and check: the code, or, for a page whose sources are named documents (requirements, a prototype), those documents. In the kinds below, "the code" means the page's sources of truth. The docs folder is `{{SOURCE}}/`; you may read other pages there to check for contradictions and for where a term is defined.

Do not read anything under `{{REVIEWS_DIR}}/`. It holds earlier review records, and this review has to be independent of them.

Report a finding when a page:

- `contradicts-code`: states something the code contradicts (a method, path, default, state, condition, error).
- `not-in-code`: states behaviour that you cannot find anywhere in the code.
- `invented-number`: gives a number (timeout, limit, retry count, interval, size, quota) that is absent from the code and configuration, or differs from them.
- `cross-page-contradiction`: disagrees with another docs page.
- `undefined-term`: uses a system-specific term that no page defines before or at its first use.
- `mixed-diataxis`: mixes page types, for example a reference page that narrates or a tutorial that lists every option.
- `missing-to-confirm`: asserts as fact something the code cannot settle (a business reason, an intent, an external limit) without marking it "(to confirm)" in an English page or "(cần chốt)" in a Vietnamese one.

Rules for a finding:

- `page`: the path exactly as given in the list above, without the "check against" line. Only report findings on those pages.
- `quote`: the shortest passage copied verbatim from the page that contains the problem, one sentence at most.
- `evidence`: what the code shows, {{CITATION_RULE}}. For `not-in-code` and `invented-number`, name where you looked. For page-level kinds, name the other page or the passage.
- `problem`: one sentence saying what is wrong and what the code supports instead.
- `severity`: `blocker` when a reader acting on the page would do the wrong thing or be told something false about the system; `major` when the reader is misled or left without something needed; `minor` for wording and structure.
- A finding without evidence you checked yourself must be left out. A statement you could verify is not a finding. Style preferences are not findings.

A page with nothing wrong gets no findings. An empty `findings` list is a valid result.

Return `pages_reviewed` with the paths you read in full, and a `summary` of two sentences at most. Write `problem`, `evidence` and `summary` in {{LANGUAGE}}.
