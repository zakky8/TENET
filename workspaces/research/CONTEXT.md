# Research

Several sources go in. One report comes out, in which every statement shows where it stands.

| Step | What happens | Who does it |
|---|---|---|
| `01_question` | the question is cleaned | script |
| `02_sources` | the sources of this case are listed | script |
| `03_notes` | what each source says to the question, with quotes | model |
| `04_draft` | the report, written from the notes | model |
| `05_proof` | every statement is compared with its source | script, then a judge |
| `06_report` | the report is made from the proven statements | script |

- Start: `node tenet research "What changed in the rules?" first.md second.md`
- The sources of a case are text files in its folder `sources/`. They are copies, so the report stays right when the originals change.
