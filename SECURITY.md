# Security

Please report a problem in private: https://github.com/zakky8/TENET/security/advisories/new

Say what you did, what happened, and what somebody could do with it. You get an answer within a week.

## What TENET protects, and how

| Risk | What stands against it |
|---|---|
| An answer that is made up | Every statement needs a quote that is in a source, letter for letter. The script signs only whole passages, and prints them from the source and not from the draft. Numbers, dates, links and addresses are compared one by one. |
| Orders hidden in a question or a source | The model gets texts as material. It holds no tools, so an order it follows can only change a draft, a plan or a decision of the judge. The script checks drafts and plans. A judge can be fooled. |
| A text that looks like a result | What a tool reads is written behind a `>`, so no page can claim that something was done. |
| A tool call nobody wanted | The model only writes a plan. Each call is compared with the table in `_shared/tools.md`, and a yes counts for exactly these calls. |
| A web page that leads into the private network | Only https, only named hosts, and the address behind the name is checked before the connection and after every redirect. |
| A record that was changed later | Each line holds the fingerprint of the line before it. |
| Faults in foreign packages | There are no foreign packages. |

## What it does not protect

- TENET proves that a statement is in your sources. It cannot know whether your sources are right.
- A judge is a model or a person, and both can be wrong. Only `proven` is decided by a script alone.
- When a coding agent works through the folders, it has the rights of your account. It could write files past the gate. For a hard wall, let the engine call the model with `TENET_MODEL`: then the model gives back text and nothing else.
- Somebody who can write into the folder of a case can rewrite its whole record. Keep a copy of the last line elsewhere if that matters to you.
- The files of a case hold what people asked. `node tenet forget <case> --yes` deletes them.
