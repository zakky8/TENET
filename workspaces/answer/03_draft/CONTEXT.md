# Draft

Write the answer. Every statement carries the quote that proves it.

By: model
Without a model: script `quote`

## Inputs

- working: `{case}/01_question.md` what the person wants to know
- working: `{case}/02_evidence.md` the only facts there are
- reference: `_shared/proof.md` how a statement is proven
- reference: `_shared/voice.md` how we sound

## Process

1. Read the question and decide what would really answer it.
2. Pick the few passages of the evidence that do. Leave out what is only near the subject.
3. Tell each of them whole and in its own words, with a mark at its end. Use your own words only where the reader needs them.
4. List the quotes under `## Quotes`.
5. Put every part of the question that the evidence does not answer under `## Not covered`. When it answers nothing, write only that: the case waits for a person then.
6. If there is a file `last-try.md`, it says why the last draft came back. Mend exactly that.

The draft looks like this:

```
The workshop is open from 9 am to 5 pm. [1]

## Quotes

[1] hours.md: "The workshop is open from 9 am to 5 pm."

## Not covered

- whether the workshop is open on public holidays
```

## Output

- `{case}/03_draft.md`

## Check

- script: `form` every statement has a mark, and every mark has a quote
- on fail: `03_draft`, 2 times
