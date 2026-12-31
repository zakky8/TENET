# Measure

What the proof catches, counted by a program instead of promised in a text.

- `measure/set.json` holds true statements and tricked ones, each with its source. They were written by hand for this project. It is a small set, and it is not an independent benchmark.
- `node tenet measure` runs the proof over all of them and writes `measure/RESULTS.md`. No model is called.
- `node tenet measure --judge` also lets the model in `TENET_MODEL` decide the open statements, and counts how often it is right. This costs what your model costs. `measure/JUDGE.md` tells of one such trial.

When you change `engine/proof.ts`, run it again. A test compares the numbers in `measure/RESULTS.md` with a fresh run, so they cannot be old.

Add a case for every trick that got through somewhere: that is worth more than ten new ones that are caught anyway.
