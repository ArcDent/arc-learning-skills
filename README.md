<h1 align="center">arc-learning-skills</h1>

<p align="center">Eight agent skills that take students from lecture handouts to solving problems on their own.</p>
<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center"><img src="docs/images/flow-en.svg" alt="Flowchart. arc-materials turns course files into markdown and arc-distill builds a concept list. In the arc-dashboard workbench, arc-concept-quiz checks each concept, and a right answer on a later day marks it mastered. Misses go to arc-gaps, arc-examiner writes practice problems for a gap, arc-socratic-drill guides you through them in chat, and new gaps go back to arc-gaps." width="100%"></p>

Works with Claude Code, Codex, and Antigravity (AGY). Give these skills your handouts and slides, check what you understand, and practice what you don't. You start each skill by name, and they never call each other.

The skills talk to you in Chinese, and the workbench UI is in Chinese too.

## How it works

1. Turn your course files into markdown with `arc-materials`.
2. Build a concept list with `arc-distill`. Every concept comes with a quote and its source, so you can always go back to the original text.
3. Take a concept quiz in the workbench with `arc-concept-quiz`. A right answer marks the concept for recheck. Get it right again on a later day and it counts as mastered.
4. Work on what you missed. Gaps from quizzes go to `arc-gaps`, and `arc-examiner` writes practice problems for the gap you pick. When you get stuck, start a drill with `arc-socratic-drill` to work through the problem step by step in chat. New gaps from the drill go back to `arc-gaps` for the next round.

## Skills

| Skill | What it does | Use it when |
|---|---|---|
| [`arc-materials`](arc-materials/SKILL.md) | Converts PDFs, Office files, EPUBs, images, and web pages to markdown. | You have new course files to add. |
| [`arc-distill`](arc-distill/SKILL.md) | Extracts definitions, formulas, and other concepts, and marks the key ones from past exams and assignments. | Your files are converted and you want a concept list. |
| [`arc-concept-quiz`](arc-concept-quiz/SKILL.md) | Quizzes you with multiple choice, fill-in-the-blank, and short answers, then updates each concept's status. | You want to know whether you really understand a concept. |
| [`arc-examiner`](arc-examiner/SKILL.md) | Writes 1 to 5 practice problems and keeps the answers hidden. | You want problems by topic, difficulty, or gap. |
| [`arc-socratic-drill`](arc-socratic-drill/SKILL.md) | Asks you for each step in chat and gives at most two hints before explaining it. Typed answers and photos of handwriting both work. | You are stuck on a problem and want to solve it yourself. |
| [`arc-gaps`](arc-gaps/SKILL.md) | Keeps one gap list per course. You can add, edit, and delete entries. | You want to record a gap or practice one. |
| [`arc-dashboard`](arc-dashboard/SKILL.md) | Opens the workbench, or exports a read-only `dashboard.html`. | You want to see what to do today and how far you've come. |
| [`arc-learning-map`](arc-learning-map/SKILL.md) | Lists every skill and how to call it. | You forgot which skill to use. |

## The workbench

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/workbench-dark.png">
    <img src="docs/images/workbench-light.png" alt="The workbench home page for a sample quantum mechanics course: a button to start today's concept quiz, counts of mastered, recheck, misunderstood, and untested concepts, and a list of open gaps" width="100%">
  </picture>
</p>

- Quizzes, practice problems, gaps, and progress share one page. Drills happen in chat, and the page mirrors them live.
- Answers to a practice problem unlock after you finish its drill or give up on it.
- The tool that opens the workbench writes the questions and grades them. Claude Code and AGY pick up what you submit automatically. With Codex, go back to the chat and say `继续` ("continue").
- You can export a read-only `dashboard.html` to view offline.

## Quick start

Install all 8 skills for your client:

<details open><summary>Claude Code</summary>

```sh
# Pick one: global in ~/.claude/skills/ or project in .claude/skills/
npx skills add ArcDent/arc-learning-skills -g -a claude-code -y
npx skills add ArcDent/arc-learning-skills -a claude-code -y
```
</details>

<details><summary>Codex</summary>

```sh
# Pick one: global in ~/.agents/skills/ or project in .agents/skills/
npx skills add ArcDent/arc-learning-skills -g -a codex -y
npx skills add ArcDent/arc-learning-skills -a codex -y
```
</details>

<details><summary>Antigravity (AGY)</summary>

```sh
# Pick one: global in ~/.gemini/config/skills/ or project in .agents/skills/
npx skills add ArcDent/arc-learning-skills -g -a antigravity -y
npx skills add ArcDent/arc-learning-skills -a antigravity -y
```
</details>

`-a` picks the client, and `-y` installs all 8 skills without prompts. Drop `-a ...` for other clients like Cursor. Codex and AGY share `.agents/skills/` for project installs, so one install covers both.

Add `.local/` to `.gitignore` in your study repo so reference answers, tokens, and indexes stay out of git:

```sh
echo "/.local/" >> .gitignore
```

Start skills with your client's prefix in this order:

| Client | Prefix | First run |
|---|---|---|
| Claude Code / AGY | `/arc-...` | `/arc-materials` to import notes, then `/arc-distill`, then `/arc-dashboard` |
| Codex | `$arc-...` | `$arc-materials` to import notes, then `$arc-distill`, then `$arc-dashboard` |

In Codex, the sandbox may block the local server the first time you open the workbench. Allow it once when prompted. If the commands don't appear after installation, restart your client session.

## Requirements

| Tool | When you need it |
|---|---|
| [Node.js](https://nodejs.org) 22.20+ | Installing with `npx skills` |
| Python 3.9+ | Running the workbench. The one that ships with your system is fine |
| [uv](https://docs.astral.sh/uv/) | Converting course files. Dependencies install on the first run |
| [MinerU](https://mineru.net) API token | Parsing PDF and Office files in the cloud by default. Optional |
| `officecli` | Converting Excel files, or Office files without MinerU |

## Privacy

Your study records are saved as files on your own computer, and the workbench only listens on localhost.

File conversion is the exception. By default, `arc-materials` uploads PDF, Word, PowerPoint, and HTML files to the MinerU cloud. It lists the files and asks you first. If you say no, it converts them locally or has the model read the pages instead.

## Update and uninstall

```sh
npx skills update        # Update project install
npx skills update -g     # Update global install
npx skills remove ArcDent/arc-learning-skills       # Uninstall project install
npx skills remove ArcDent/arc-learning-skills -g    # Uninstall global install
```

A project install creates `skills-lock.json` at the repo root to track installed skills. Keep it so updates work.

<details><summary>Install without Node</summary>

On macOS and Linux, clone this repository and symlink the skills:

```sh
git clone https://github.com/ArcDent/arc-learning-skills.git ~/arc-learning-skills

# Claude Code (use .claude/skills for project install)
mkdir -p ~/.claude/skills
ln -s ~/arc-learning-skills/arc-* ~/.claude/skills/

# Codex (use .agents/skills or .codex/skills for project install)
mkdir -p ~/.codex/skills
ln -s ~/arc-learning-skills/arc-* ~/.codex/skills/

# Antigravity / AGY (use .agents/skills for project install)
mkdir -p ~/.gemini/config/skills
ln -s ~/arc-learning-skills/arc-* ~/.gemini/config/skills/
```

To update later, run `git -C ~/arc-learning-skills pull`.

</details>

## License

Licensed under the [MIT License](LICENSE).
