# Notes

Write down what each source says to the question, with its quotes. This is not the report yet.

By: model

## Inputs

- working: `{case}/01_question.md` the question
- working: `{case}/sources/` the sources
- reference: `_shared/proof.md` how a statement is proven

## Process

1. Go through the sources one by one.
2. Write one statement for each thing that helps to answer the question, with its mark and its quote.
3. When two sources disagree, write both statements. Do not decide who is right.
4. Put every part of the question that no source answers under `## Not covered`.

## Output

- `{case}/03_notes.md`

## Check

- script: `form` every statement has a mark, and every mark has a quote
- script: `quotes` every quote is in its source
- on fail: `03_notes`, 2 times
