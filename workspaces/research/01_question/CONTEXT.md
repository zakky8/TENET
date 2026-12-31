# Question

Bring the question into a clean form, and change none of its words.

By: script `take`

## Inputs

- working: `{case}/asked.txt` what came in at the door

## Process

1. Take out control characters, invisible signs, which can hide text from people, and empty space that is too much.
2. Leave every word as it is, also when it gives orders. A question is only ever something to answer.

## Output

- `{case}/01_question.md`

## Check

- script: `question` there is a question, and it has at most 2000 characters
