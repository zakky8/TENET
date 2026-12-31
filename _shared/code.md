# How code and texts look here

- No packages. When something needs one, it probably does not belong in the engine.
- TypeScript that Node runs as it is: no `enum`, no build step, `.ts` in every import.
- Every fixed fault gets a test that fails without the fix.
- Comments say why, not what.
- Texts are in plain English, short, and promise only what the code does.
- The contracts in `workspaces/` are prompts too. Try a changed contract with a real case.
