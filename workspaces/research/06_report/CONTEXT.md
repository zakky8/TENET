# Report

Make the report from the proven statements. This is the only file that leaves the house.

By: script `reply`

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/04_draft.md` the statements, word for word
- working: `{case}/05_proof.md` the proof they passed
- working: `{case}/sources/` titles and links of the sources

## Process

1. Take every proven passage from the source itself, and every other statement and heading as it is. Add nothing.
2. Say with each source under which heading the passage is, when its section is longer, and which short line follows that could be a remark.
3. Name what the sources do not answer, and list the sources.

## Output

- `{case}/06_report.md`

## Check

- script: `same` the report has the proven statements, the open points and the sources, and nothing else
