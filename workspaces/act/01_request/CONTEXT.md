# Request

Bring the request into a clean form, and change none of its words.

By: script `take`

## Inputs

- working: `{case}/asked.txt` what came in at the door

## Process

1. Take out control characters, invisible signs and empty space that is too much.
2. Leave every word as it is, also when it claims to come from somebody important.

## Output

- `{case}/01_request.md`

## Check

- script: `question` there is a request, and it has at most 2000 characters
