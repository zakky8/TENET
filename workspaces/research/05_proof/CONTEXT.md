# Proof

Compare every statement of the report with its source.

By: script `prove`

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/04_draft.md` the statements and their quotes
- working: `{case}/sources/` the sources themselves
- reference: `_shared/judge.md` how the judge decides

## Process

1. Find each quote in its file, and read the whole passage around it.
2. `proven`: the statement is a whole passage of the source, letter for letter, and nothing next to the passage takes back what it says without being told.
3. `wrong`: the mark or the quote is missing, or a number, a date, a link or an address is not in the quoted sentence.
4. `ask`: everything else. A judge decides, who has not written the draft.
5. `heading`: a heading that no source has. The judge decides if it only names the subject.

## Output

- `{case}/05_proof.md`

## Check

- script: `untouched` the file is what the script wrote
- script: `proven` no statement is wrong
- judge: every statement that is no whole passage, and every new heading
- on fail: `04_draft`, 2 times
