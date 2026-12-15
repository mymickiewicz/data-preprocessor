# MyMickiewicz data preprocessor

A data preprocessing tool for `MyMickiewicz`: downloads the works of Adam Mickiewicz and turns them into a dataset for training language models.

## Data source

- <https://wolnelektury.pl/katalog/autor/adam-mickiewicz/>

## Usage

```sh
npm i
npm start            # download + preprocess
npm run download     # only download (skipped if `output/raw/` exists, delete it to re-download)
npm run preprocess   # only preprocess
```

Settings live in [`src/config.ts`](src/config.ts).

## Outputs

| Path                               | Contents                                                           |
| ---------------------------------- | ------------------------------------------------------------------ |
| `output/raw/<work>.txt`            | Texts as downloaded from wolnelektury                              |
| `output/processed/<work>.txt`      | One cleaned work per file (Pan Tadeusz split into books)           |
| `output/mymickiewicz.txt`          | All works, separated by `<\|endoftext\|>`                          |
| `output/dataset/{train,val}.txt`   | Train / validation split (whole works held out), for nanoGPT & co. |
| `output/dataset/{train,val}.jsonl` | Same split as `{"work", "text"}` lines, for Hugging Face           |

## Preprocessing

- strips the wolnelektury header (title, ISBN) and footer (licence, credits)
- strips markup (`*emphasis*`, `[editorial insertions]`), keeps `/ stage directions /`
- **keeps the original verse lines** (line breaks carry meter and rhyme), normalizes line endings, indentation, spacing and blank lines
- replaces rare characters with Polish / Latin ones (`charReplacements`), reports any left outside `allowedChars`
- skips duplicate works and excluded ones (`excludeWorks`)
- holds out whole works for validation (`validationWorks`, ~10% of the corpus)
