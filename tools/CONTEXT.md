# Tools

What the agent can do to the world. Every tool here is a small file, and nothing runs that is not in the table of `_shared/tools.md`.

The values that each tool needs:

- `orders.read` {"order": "text"}
- `orders.move` {"order": "text", "day": "date"}
- `orders.refund` {"order": "text", "amount": "number"}
- `orders.delete` {"order": "text"}
- `page.read` {"host": "text", "path": "text"}

A date looks like this: "2027-01-08". A number has no quote marks.

## Add a tool

1. Write it in a file here, and look at `tools/index.ts` for the list it belongs in. A tool has a name such as `mail.send`, one sentence about it, its values, and `run`, which gives back one plain sentence about what really happened.
2. `reads: true` is only for a tool that changes nothing anywhere.
3. When it cannot do its work, it throws an error with a sentence for people. It never says that something worked when it did not.
4. Give it a row in `_shared/tools.md` and a line above. `ask` is the right rule for everything that cannot be taken back.
5. Run `node tenet check`. It finds what is missing.
