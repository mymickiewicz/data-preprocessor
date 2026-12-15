# MyMickiewicz data preprocessor

A data preprocessing tool for `MyMickiewicz`: downloads the works of Adam Mickiewicz and turns them into a dataset for training language models.

> **Just want the data?** Ready-made files are attached to the [latest release](https://github.com/mymickiewicz/data-preprocessor/releases/latest).

## Data source

[![Wolne Lektury](https://wolnelektury.pl/static/2022/images/logo.svg)](https://wolnelektury.pl)

**Książka pochodzi z serwisu [Wolne Lektury](https://wolnelektury.pl).** (The books come from the Wolne Lektury service.)

- Author: Adam Mickiewicz (<https://wolnelektury.pl/katalog/autor/adam-mickiewicz/>)
- License: the texts are in the **public domain**; Wolne Lektury's additional materials (footnotes, literary motifs) are not used
- Titles and links to every work's page: `ATTRIBUTION.md`, generated with the data and attached to every release

When you share the data, keep `ATTRIBUTION.md` with it, as Wolne Lektury's [terms of use](https://wolnelektury.pl/info/zasady-wykorzystania/) ask.

The code is licensed under [GPL-3.0](LICENSE).

## Usage

Requires [Node.js](https://nodejs.org/) (tested with 24).

```sh
npm i
npm start            # download + preprocess
npm run download     # only download
npm run preprocess   # only preprocess
```

All settings live in [`src/config.ts`](src/config.ts).

## How it works

1. **Download** (`src/download.ts`): gets the list of the author's works from the wolnelektury API, filters out collections and non-Polish texts, and downloads the plain-text version of each work to `output/raw/`.
2. **Preprocess** (`src/preprocess.ts`), for each work in `output/raw/`:
   - strips the wolnelektury header (title, ISBN) and footer (licence, credits)
   - strips markup (`*emphasis*`, `[editorial insertions]`), keeps `/ stage directions /`
   - replaces rare characters with Polish / Latin ones (`charReplacements`), reports any left outside `allowedChars`
   - **keeps the original verse lines** (line breaks carry meter and rhyme), normalizes line endings, indentation, spacing and blank lines
   - skips duplicate works and excluded ones (`excludeWorks`)
   - splits long works into parts (`workSplitters`, e.g. Pan Tadeusz into its books)
   - holds out whole works for validation (`validationWorks`, ~10% of the corpus): whole works rather than random chunks, so the model can't score well by memorizing neighbouring lines
   - writes `ATTRIBUTION.md` with the credits Wolne Lektury's terms of use require

## Outputs

| Path                               | Contents                                                           |
| ---------------------------------- | ------------------------------------------------------------------ |
| `output/raw/<work>.txt`            | Texts as downloaded from wolnelektury                              |
| `output/processed/<work>.txt`      | One cleaned work per file (Pan Tadeusz split into books)           |
| `output/mymickiewicz.txt`          | All works, separated by `<\|endoftext\|>`                          |
| `output/dataset/{train,val}.txt`   | Train / validation split (whole works held out), for nanoGPT & co. |
| `output/dataset/{train,val}.jsonl` | Same split as `{"work", "text"}` lines, for Hugging Face           |
| `output/ATTRIBUTION.md`            | Credits: title, Wolne Lektury page and license of every work, list of modifications |

### Caching and editing

- `output/raw/` is a **cache**: the download is skipped when it exists. Delete it to download again.
- The cached files aren't checked or changed by the download step, so you can **edit them or add your own `.txt` files** there; the next `npm run preprocess` picks them up.
- `output/processed/`, `output/dataset/` and `output/mymickiewicz.txt` are **recreated on every preprocessing run**. Check `output/processed/` to see what each step did, but don't edit it: change `output/raw/` or `src/config.ts` instead.

## Errors

- Requests that time out or fail on the server side (5xx, 429) are **retried** after 1, 2 and 4 seconds (`reqRetries`, `reqRetryDelayMs`). Other errors (e.g. 404) fail at once.
- If it still fails, the site is probably down (it happens) or your connection is too slow or off: wait and run `npm run download` again. An interrupted download is never mistaken for a complete one, as texts are downloaded to `output/raw.tmp/` first.
- On a very slow connection (around 1 MB/s or less), requests can hit the timeouts (5 s for the list of works, 10 s per text): try again, or raise them in `src/download.ts` and `src/utils/makeConcurrentHttpsReqs.ts`.

## Notes

- This is **not a general-purpose tool**: it's made for the MyMickiewicz project, so there's no support for other uses.
- It _can_ download another author's works (change `textsAuthor` in `src/config.ts`), but the cleanup is tuned to Mickiewicz's texts: expect to adjust `charReplacements`, `workSplitters`, `validationWorks`, etc., and to check the results in `output/processed/`.
