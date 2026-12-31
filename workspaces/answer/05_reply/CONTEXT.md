# Reply

Make the reply from the proven statements. This is the only file that leaves the house.

By: script `reply`

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/03_draft.md` the statements, word for word
- working: `{case}/04_proof.md` the proof they passed
- reference: `workspaces/answer/knowledge/` titles and links of the sources

## Process

1. Take every proven passage from the source itself, and every other statement as it is. Add nothing.
2. Put the headings of the source above every passage, and say when its section is longer than what is told.
3. Name what the sources do not answer.
4. List the sources with their line, or with their link when the file has one. Add the addresses behind the links of a passage, and a short line right behind it that could be a remark.

## Output

- `{case}/05_reply.md`

## Check

- script: `same` the reply has the proven statements, the open points and the sources, and nothing else
