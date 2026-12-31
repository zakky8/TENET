# Task

Keep the task in the words of the person who wants it.

By: script `take`

## Inputs

- working: `{case}/asked.txt` the task

## Process

1. Change nothing. A task that is not clear is asked about in the plan, not guessed here.

## Output

- `{case}/01_task.md`

## Check

- script: `question` there is a task, and it has at most 2000 characters
