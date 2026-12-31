# Build

How this project itself is changed: by one worker, one task at a time, with a check behind every step.

| Step | What happens | Who does it |
|---|---|---|
| `01_task` | the task in the words of the person | script |
| `02_plan` | what will change, and how we will see that it works | coding agent |
| `03_change` | the change and its tests | coding agent |
| `04_review` | somebody reads it who did not write it | fresh session or a person |
| `05_summary` | what changed, for the last look | script, then a person |

- Start: `node tenet start build "Let the web door answer in the language of the reader"`
- Then `node tenet next <case>` after every step. It says which files to read and which file to write.
- One worker does the whole task, except for the review. Do not split it between several agents: the next step needs what the last one learned, and the files carry it.
