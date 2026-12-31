# Sources

List the sources of this case. A report from one source is only a copy.

By: script `gather`

## Inputs

- working: `{case}/sources/` the sources

## Process

1. List every text file with its length.
2. Stop when there are fewer than two.

## Output

- `{case}/02_sources.md`

## Check

- script: `sources` no source is empty
