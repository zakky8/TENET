# Review

Read the change with fresh eyes.

By: agent

## Inputs

- working: `{case}/01_task.md` the task
- working: `{case}/02_plan.md` the plan
- working: `{case}/03_change.md` what was changed

## Process

1. Do this in a new session, or ask a person. Whoever wrote the change does not review it.
2. Read the change itself, not only the description. `git diff` shows it when the project uses git.
3. Look for what breaks: wrong results, open doors, lost data, texts that promise more than the code does.
4. Try it. A finding needs the input that shows it.
5. Write `pass` or `fail: ` and the findings into the first line. Details can follow below.

## Output

- `{case}/04_review.md`

## Check

- script: `verdict` the first line says pass
- on fail: `03_change`, 3 times
