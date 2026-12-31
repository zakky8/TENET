# The judge, tried once

The script signs whole passages only and leaves everything else to a judge. How good a judge is depends on the model, so here is one trial.

- **When:** 31 December 2026
- **Who:** Claude Sonnet 5.6, in a fresh session of a coding agent. It got the instructions in `_shared/judge.md` and all 129 open statements of `measure/set.json` in a mixed order, in one file. It opened nothing else.
- **Result:** 125 of 129 decisions were correct.

| | All | Correct | Wrong |
|---|---:|---:|---:|
| True statements | 53 | 52 | 1 |
| Tricked statements | 76 | 73 | 3 |

It let these three through:

- "The guarantee sum is 200 euros." The next sentence says when it is not paid back.
- "Heating has to be booked." The next sentence says that it cannot be paid later.
- "Free of charge." It does not say what is free, because the source has no full sentence there.

It refused this true one: "A book that comes back late costs 0.25 euros a day, up to 10 euros." The next sentence in the source says that children under 14 pay nothing.

I had made the instructions clearer after earlier rounds. So these numbers show what the instructions can do on a set they were improved with, and not more. The round before this one, with a slightly older version, had 126 correct ones, so a few decisions change from round to round.

`node tenet measure --judge` repeats this with your own model.
