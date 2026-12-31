# Look

List what has to be looked up before anybody can plan. Change nothing.

By: model

## Inputs

- working: `{case}/01_request.md` what the person wants
- reference: `_shared/tools.md` the tools and their rules
- reference: `tools/CONTEXT.md` the values that each tool needs

## Process

1. Use only tools that read and that the table allows.
2. Write one numbered line for each call, with its values as JSON. Look up only what the request needs.
3. When nothing has to be looked up, write: Nothing to look up.

The list looks like this. The tool is only an example, yours are in the table:

```
1. `calendar.read` {"day": "2027-01-08"}
```

## Output

- `{case}/02_look.md`

## Check

- script: `reads` every call only reads, and the table allows it
- on fail: `02_look`, 1 time
