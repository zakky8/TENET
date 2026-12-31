# Draft

Write the report from the notes. Nothing new comes in here.

By: model

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/03_notes.md` the statements and their quotes
- reference: `_shared/proof.md` how a statement is proven
- reference: `_shared/voice.md` how we sound

## Process

1. Begin with the statements that answer the question.
2. Order the rest under two to five headings, such as `## Costs`. A heading names a subject in at most four words and claims nothing.
3. Say it openly when the sources disagree, with one statement for each side.
4. Copy the quotes you use under `## Quotes`, and the open parts under `## Not covered`.
5. If there is a file `last-try.md`, it says why the last draft came back. Mend exactly that.

## Output

- `{case}/04_draft.md`

## Check

- script: `form` every statement has a mark, and every mark has a quote
- on fail: `04_draft`, 2 times
