# Done

Do exactly what was decided.

By: script `do`

## Inputs

- working: `{case}/04_plan.md` the plan
- working: `{case}/05_decision.md` the decision, with the fingerprints
- reference: `_shared/tools.md` the tools and their rules

## Process

1. Stop when a fingerprint does not fit to its call.
2. Run the calls one after the other. After the first one that does not work, start no other.
3. Write a line into the record before and after each call. A call that began and did not end is never repeated by itself.

## Output

- `{case}/06_done.md`

## Check

- script: `untouched` the file is what the script wrote
- script: `written` every call has its result
