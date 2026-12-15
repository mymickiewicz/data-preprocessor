import fs from 'fs';

/** What Wolne Lektury's terms of use require to credit for a work (https://wolnelektury.pl/info/zasady-wykorzystania/). */
export type Source = { name: string; title: string; url: string; license: string };

/** Read the title, work page URL and license of a work from its raw wolnelektury file (header and footer). */
export const readSource = (name: string, raw: string): Source => {
	const lines = raw.replace(/\r\n/g, '\n').split('\n');

	// Header: author, blank line, title lines (+ ISBN), blank line:
	const titleLines: string[] = [];
	for (let i = 2; i < lines.length && lines[i]!.trim() !== ''; i++) {
		if (!lines[i]!.startsWith('ISBN'))
			titleLines.push(lines[i]!.replace(/\*/g, '').replace(/ {2,}/g, ' ').trim());
	}

	// Footer: link to the work's page and license:
	const slug = raw.match(/wolnelektury\.pl\/katalog\/lektura\/([^/\s.]+)/)?.[1] ?? name;
	const license = /Ten utwór jest w domenie publicznej/.test(raw)
		? 'public domain (domena publiczna)'
		: 'see the work page';

	return {
		name,
		title: titleLines.join(' / ') || name,
		url: `https://wolnelektury.pl/katalog/lektura/${slug}/`,
		license,
	};
};

/** Write `ATTRIBUTION.md`: the credits Wolne Lektury's terms of use ask for, plus the modifications made. */
export const writeAttribution = (filePath: string, author: string, sources: Source[]) => {
	const rows = sources.map(
		(s) => `| ${s.title.replace(/\|/g, '\\|')} | <${s.url}> | ${s.license} |`
	);

	fs.writeFileSync(
		filePath,
		`# Attribution

All texts: **${author}**.

**Książka pochodzi z serwisu [Wolne Lektury](https://wolnelektury.pl).** (The books come from the Wolne Lektury service.)

[![Wolne Lektury](https://wolnelektury.pl/static/2022/images/logo.svg)](https://wolnelektury.pl)

The texts are in the public domain. Wolne Lektury's additional materials (footnotes, literary motifs) are not included. See Wolne Lektury's [terms of use](https://wolnelektury.pl/info/zasady-wykorzystania/).

## Modifications

The texts were converted from Wolne Lektury's plain-text files by [data-preprocessor](https://github.com/mymickiewicz/data-preprocessor):

- header (title, ISBN) and footer (licence, credits) removed; this file keeps that information
- markup removed (\`*emphasis*\`, \`[editorial insertions]\`)
- rare characters replaced with Polish / Latin ones (e.g. archaic \`é\` → \`e\`, \`„”\` → \`«»\`)
- whitespace normalized (line endings, indentation, spacing, blank lines); verse lines kept
- duplicate works and a second edition of one poem left out; Pan Tadeusz split into its books

## Works (${sources.length})

| Title | Wolne Lektury page | License |
| ----- | ------------------ | ------- |
${rows.join('\n')}
`
	);
};
