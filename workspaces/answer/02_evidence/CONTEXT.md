# Evidence

Find the passages that speak about the question. The draft may use nothing else.

By: script `search`

## Inputs

- working: `{case}/01_question.md` the question
- reference: `workspaces/answer/knowledge/` all sources

## Process

1. Rank the passages of all sources by the words they share with the question. A related word, such as "installation" for "install", counts a little less.
2. Keep the best six, with file and line.
3. Say what stands around a passage: its headings, if its section is longer, and a short line right behind it that could be a remark.
4. When there is no such passage, stop. The case waits for a person then.

## Output

- `{case}/02_evidence.md`

## Check

- script: `evidence` every passage is in its file, word for word
