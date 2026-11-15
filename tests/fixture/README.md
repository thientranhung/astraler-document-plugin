# Orders (test fixture)

A small Go service with a docs folder full of deliberate mistakes. `tests/run.sh` copies it to a
temp directory, runs doc-init, doc-check and doc-drift, and asserts which errors are reported.
`tests/fixture-fixed/` holds the corrected pages.
