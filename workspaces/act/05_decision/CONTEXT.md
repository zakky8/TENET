# Decision

Put every planned call next to its rule, and let a person decide where the rule says so.

By: script `gate`

## Inputs

- working: `{case}/01_request.md` what the person wants
- working: `{case}/03_facts.md` what was looked up
- working: `{case}/04_plan.md` the plan
- reference: `_shared/tools.md` the tools and their rules

## Process

1. Compare each call with the table: the tool, its values and its limits.
2. Give each call a fingerprint. The yes of a person counts for these fingerprints and for nothing else.
3. Put the request, the reason and the facts below, so that the person sees what the yes is about.

## Output

- `{case}/05_decision.md`

## Check

- script: `untouched` the file is what the script wrote
- script: `rules` no call is forbidden
- person if open: every call that needs a yes
- on fail: `04_plan`, 1 time
