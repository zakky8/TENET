# Change

Make the change, with its test.

By: agent

## Inputs

- working: `{case}/01_task.md` the task
- working: `{case}/02_plan.md` the plan that a person agreed to
- reference: `_shared/code.md` how code and texts look here

## Process

1. Write the test first and see it fail.
2. Change what the plan says and nothing else.
3. Run `npm test` and `node tenet check`.
4. Write down what you changed, what you tried by hand, and what you could not try.
5. If there is a file `last-try.md`, it holds the findings of the review. Mend them all.

## Output

- `{case}/03_change.md`

## Check

- script: `tests` all tests pass
- on fail: `03_change`, 5 times
