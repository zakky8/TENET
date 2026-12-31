# TENET

**One AI agent that answers only with proof.**

[![An answer hangs on its source. The number 3 is changed to 5, and it falls down. The word not is added, and it hangs by a single thread.](docs/tenet.webp)](https://zakky8.github.io/TENET/)

Every statement of an answer needs a quote from your own files. A script compares both, letter for letter. What has no proof is not sent: it goes back to the agent, and when that does not help, the case waits for a person.

[Try to trick it on the website](https://zakky8.github.io/TENET/). It runs the same code as this project.

## Try it

You need Node 22.18 or newer. There is nothing to install.

```
git clone https://github.com/zakky8/TENET
cd TENET
node tenet ask "How long can I send a lamp back?"
```

```
  ok    01_question
  ok    02_evidence
  ok    03_draft
  ok    04_proof
  ok    05_reply

Returns > Sending something back

You can send an item back within 30 days of delivery. The item must be unused and in its original box. [1]
Sale items cannot be sent back. This does not apply to items that arrive broken. [2]

Sources:
[1] Returns, line 9
[2] Returns, line 11
```

The sources of this example are four short texts of an invented lamp shop, in `workspaces/answer/knowledge`. Replace them with your own. Ask something they do not know, such as the capital of France, and you get no answer instead of a guess.

Without a model, TENET answers with whole passages of your files. That works best with sentences and lists. Tables, code and pictures wait for a person. To let a model write the draft, copy `.env.example` to `.env`, name the model and add its key. It can be `claude`, `openai:<model>`, `ollama:<model>` on your own computer (without a key), or `other:<model>` for any other service with the same chat API. The proof stays the same script.

## How it works

There is one agent, and it walks through numbered folders. The `CONTEXT.md` in each folder is the contract of a step: what it reads, what it does, and how it is checked. It is the prompt, the settings and the documentation at once, so you change how TENET works by editing plain text.

| Step | What happens | Who does it |
|---|---|---|
| `01_question` | the question is cleaned | script |
| `02_evidence` | the passages about it are found | script |
| `03_draft` | the answer is written, each statement with its quote | model |
| `04_proof` | every statement is compared with its source | script, then a judge |
| `05_reply` | the reply is made from the proven statements | script |

Each case is a folder of files. You can open every one of them, correct it, and go on from there. The files are the only memory, so a case can wait for days and end on another computer.

The script knows three answers:

- **proven**: the statement is a whole passage of the source, letter for letter. The reply then shows the passage itself and not the draft, always under the headings it has in the source. It also names a short line right behind the passage, such as "Women on Tuesdays", because that could be a heading or a remark.
- **wrong**: a mark or a quote is missing, or a number, a date, a link or an address is not in the quoted sentence.
- **ask**: everything else. It is told in other words, it is only a part of a passage, or something around it may limit it, such as a footnote, an old heading or a short "Only for members." below it. Tables, code, quotes and pictures belong here too, with the text right next to them. Then a judge decides. The judge is a person, or a second, separate question to the model.

## Does it hold?

`node tenet measure` counts it, and [the result](measure/RESULTS.md) is part of this project:

| | All | Proven by the script | For the judge | Refused at once |
|---|---:|---:|---:|---:|
| True statements | 77 | 24 | 53 | 0 |
| Tricked statements | 128 | 0 | 76 | 52 |

I wrote these statements by hand, and I kept adding every trick that got through until the script alone signed none of them. So it is a small set, and it shows what the script was built against. It is not an independent benchmark.

The judge can be wrong. In [one trial](measure/JUDGE.md), Claude Sonnet 5.6 decided 125 of the 129 open statements correctly and let 3 tricks through. `node tenet measure --judge` counts it for your own model.

## It can also act

```
node tenet do "Move order 1042 to 8 January 2027"
```

The model never holds a tool. It writes a plan into a file. Every line of the plan is compared with the table in [`_shared/tools.md`](_shared/tools.md), where each tool is allowed, needs a yes, or is never used. A yes counts for exactly this plan: when anything in it changes, the yes is worth nothing. Then a script does what was agreed and says what really happened. In this example it changes `workspaces/act/files/orders.json`.

This needs a model, or a coding agent that writes the plan. Without a model, it tells you which files to read and which file to write.

## Make your next project from it

```
node tenet new ../my-agent --with answer,act
```

This makes a new folder with its own copy of the engine, its rules and an empty folder for your sources. It depends on nothing, not even on TENET. Then give it more work:

```
cd ../my-agent
node tenet add support --like answer
```

This copies the steps with their proof. Its folder `knowledge` is empty, so put your text files there first, and then ask:

```
node tenet ask --in support "How do I reset my password?"
```

`node tenet add newsletter topic draft edit` makes plain steps. Fill in what stands in brackets before you run `node tenet check`. These steps prove nothing by themselves.

`node tenet check` says whether all folders, links and rules fit together.

## With a coding agent

Open the folder with Claude Code, Codex, Gemini CLI or another coding agent. They read [`AGENTS.md`](AGENTS.md), which shows them the way. `node tenet start` begins a case, and `node tenet next` says after each step which files to read and which file to write. The workspace `build` is there for changing the project itself: plan, change, test, review.

## Reports and other doors

- `node tenet research "question" first.md second.md` writes one report from several files of yours, with the same proof. It needs a model or a coding agent.
- `node tenet web` opens a small page on your computer.
- `node tenet telegram` starts a Telegram bot. It needs the token of your bot in `TELEGRAM_BOT_TOKEN`. Everybody can ask. Only you can let it act, with a button under each plan, and that needs a model and your number in `TELEGRAM_OWNER`.
- [`doors/CONTEXT.md`](doors/CONTEXT.md) shows how to add another door.

## What it cannot do

- It proves that a statement is in your sources. It cannot know if your sources are right.
- The script looks at a passage, its headings and its neighbours. It does not notice when a sentence further away or another file says the opposite. So a reply says when a passage is "part of a longer section".
- It knows words such as "however" and "except" only in English. What it sees in every language are short neighbours, headings, footnotes, lists and tables.
- What the script signs is in your sources, letter for letter. Everything else is decided by a judge, and a judge can be wrong.
- The search compares words and not their meaning. "How do I install it?" finds "Installation", but "Can I bring my pet?" does not find "dogs".
- It is not made for a live chat with thousands of people at once.
- A coding agent has the rights of your account. For it, the folders are rules and not a wall. When the engine calls the model itself, the model only gives back text. [`SECURITY.md`](SECURITY.md) says more.
- The connections to Anthropic and OpenAI are tested against recorded examples of their answers, not with a paid account.

## The earlier version

Until the end of 2026, TENET was a framework of 63 packages. It is complete under the tag [`v0`](https://github.com/zakky8/TENET/tree/v0) and gets no more updates.

## Thanks and licence

The folder structure follows the [Interpretable Context Methodology](https://arxiv.org/abs/2603.16021) by Jake Van Clief and David McDermott.

Made by [ZAKKY](https://teamzakky.com). Free under the [Apache licence 2.0](LICENSE). The two fonts of the website have their own licences in `docs/fonts`.
