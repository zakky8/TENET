# Act

Somebody wants something done. The agent plans it, a person says yes to exactly this plan, and a script does it.

| Step | What happens | Who does it |
|---|---|---|
| `01_request` | the request is cleaned | script |
| `02_look` | what has to be looked up first | model |
| `03_facts` | it is looked up | script |
| `04_plan` | the calls that would do the request | model |
| `05_decision` | every call is compared with `_shared/tools.md` | script, then a person |
| `06_done` | exactly the decided calls run | script |
| `07_reply` | what happened, in the words of the tools | script |

- Start: `node tenet do "Move order 1042 to 8 January 2027"`
- The model never holds a tool. It writes a plan, and a plan is only a file.
- The orders in `files/` belong to an invented lamp shop. Your own tools go into `tools/`.
