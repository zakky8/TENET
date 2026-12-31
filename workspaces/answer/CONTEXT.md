# Answer

A question comes in. A reply goes out in which every statement shows its proof. Without a proof, the case waits for a person.

| Step | What happens | Who does it |
|---|---|---|
| `01_question` | the question is cleaned | script |
| `02_evidence` | the passages about it are found in `knowledge/` | script |
| `03_draft` | the answer is written, each statement with its quote | model |
| `04_proof` | every statement is compared with its source | script, then a judge |
| `05_reply` | the reply is made from the proven statements | script |

- Start: `node tenet ask "How long can I send a lamp back?"`
- Each question is one folder in `cases/`. Its files show where it stands.
- The sources are the text files in `knowledge/`. The four files there belong to an invented lamp shop. Replace them with yours.
