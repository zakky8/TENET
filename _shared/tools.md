# What the agent may do

A tool that is not in this table does not exist for the agent. `allow` runs at once. `ask` waits until a person has said yes to exactly this call. `never` is never done, whoever asks.

| Tool | What it does | Rule | Limits |
|---|---|---|---|
| `orders.read` | shows one order | allow | |
| `orders.move` | changes the day an order arrives | ask | |
| `orders.refund` | pays money back for an order | ask | `amount` at most 50 |
| `orders.delete` | deletes an order | never | |
| `page.read` | reads one public web page | allow | `host` one of teamzakky.com |

A limit is one of these three, and several are separated by a semicolon: `` `amount` at most 50 ``, `` `amount` at least 5 ``, `` `host` one of example.com, example.org ``.

`tools/CONTEXT.md` describes how to add a tool.
