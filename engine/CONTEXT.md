# Engine

The small program that walks through the folders. It has no foreign package, and Node runs it as it is: there is nothing to build.

| File | What it does |
|---|---|
| `engine/text.ts` | reads a page: headings, passages, sentences, numbers, dates and links |
| `engine/proof.ts` | says for every statement: proven, ask, or wrong |
| `engine/search.ts` | finds the passages for a question, and answers with whole passages when there is no model |
| `engine/workspace.ts` | reads the workspaces and the contracts of their steps |
| `engine/run.ts` | walks a case from step to step, and lets a reply out at one single place |
| `engine/steps.ts` | the scripts and checks that the contracts name |
| `engine/gate.ts` | compares every planned tool call with the table of rules |
| `engine/record.ts` | writes down what happened, line by line |
| `engine/models.ts` | asks a model one question |
| `engine/net.ts` | reads a public web page, and nothing inside a private network |
| `engine/lint.ts` | checks the folders, contracts, links and rules |
| `engine/new.ts` | makes a new project or a new workspace |
| `engine/cli.ts` | the command line |

How it fits together:

- The contract of a step is its prompt, its settings and its documentation. The engine adds only the files that the contract names.
- `engine/run.ts` keeps nothing in memory. A step is done when the record holds the fingerprints of its input and its output, and both still fit. When somebody changes an earlier file, the steps behind it are done again.
- `deliver` in `engine/run.ts` is the only way out. Every door calls it.
- Only letters decide what is proven. The word lists in `engine/proof.ts` can turn "proven" into "ask", and never the other way. Keep it like that.
- `engine/text.ts` and `engine/proof.ts` touch no file. The website runs the same two files in the browser.
- The command line ends with 0 when all is well, also when it is your turn or a person has to decide. It ends with 1 after an error and with 2 when there is no answer.
- A new script or check is one entry in `engine/steps.ts`. After that, a contract can name it.
