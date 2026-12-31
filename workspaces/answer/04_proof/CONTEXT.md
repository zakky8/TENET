# Proof

Compare every statement with its source, before anybody else reads it.

By: script `prove`

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/02_evidence.md` what else was found
- working: `{case}/03_draft.md` the statements and their quotes
- reference: `workspaces/answer/knowledge/` the sources themselves, not the copy in the evidence
- reference: `_shared/judge.md` how the judge decides

## Process

1. Find each quote in its file, and read the whole passage around it.
2. `proven`: the statement is a whole passage of the source, letter for letter, and nothing next to the passage takes back what it says without being told.
3. `wrong`: the mark or the quote is missing, or a number, a date, a link or an address is not in the quoted sentence.
4. `ask`: everything else. A judge decides, who has not written the draft.
5. `left out`: a limit or an exception that belongs to the question and that the draft does not tell. The judge decides if the reader needs it.
6. `open point`: something the draft calls open, although a source seems to answer it. The judge decides here too.
7. `heading`: a heading that no source has. The judge decides if it only names the subject.

## Output

- `{case}/04_proof.md`

## Check

- script: `untouched` the file is what the script wrote
- script: `proven` no statement is wrong
- judge: every statement that is no whole passage, everything that was left out, every doubtful open point and every new heading
- on fail: `03_draft`, 2 times
