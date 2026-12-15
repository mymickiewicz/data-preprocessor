import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { greenBright, yellow, bold } from 'colorette';
import { paths, preprocessConfig as config } from './config';

type Work = { name: string; text: string };

/** Remove the wolnelektury header (author, title, ISBN) and footer (licence, credits). */
const stripWolnelekturyMeta = (text: string): string =>
	text
		.replace(/^.*?\n{3,}/s, '') // header ends at the first run of 2+ blank lines
		.replace(/\n*-----\n.*$/s, ''); // footer starts with a `-----` line

/** Remove wolnelektury markup, keeping the text it wraps. */
const stripMarkup = (text: string): string =>
	text
		.replace(/\*/g, '') // *emphasis*
		.replace(/[[\]]/g, ''); // [editorial insertions], e.g. `wiar[ą]`

/** Replace rare characters (see `config.charReplacements`). */
const normalizeChars = (text: string): string =>
	config.charReplacements.reduce(
		(acc, [pattern, replacement]) =>
			typeof pattern === 'string'
				? acc.replaceAll(pattern, replacement)
				: acc.replace(pattern, replacement),
		text
	);

/** Normalize whitespace while keeping verse lines and stanza breaks intact. */
const normalizeWhitespace = (text: string): string => {
	let lines = text.split('\n').map((line) => line.trimEnd());

	if (!config.keepIndentation) lines = lines.map((line) => line.trimStart());

	return lines
		.map((line) => line.replace(/(\S) {2,}/g, '$1 ')) // irregular word spacing
		.join('\n')
		.replace(/\n{3,}/g, '\n\n') // at most one blank line between stanzas / paragraphs
		.trim();
};

const processText = (raw: string): string =>
	normalizeWhitespace(
		normalizeChars(stripMarkup(stripWolnelekturyMeta(raw.replace(/\r\n/g, '\n'))))
	);

const writeTxt = (filePath: string, works: Work[]) =>
	fs.writeFileSync(filePath, works.map((w) => w.text).join(config.workSeparator) + '\n');

const main = () => {
	const startTime = performance.now();

	if (!fs.existsSync(paths.raw)) {
		throw new Error(`No raw texts found in '${paths.raw}', run \`npm run download\` first.`);
	}

	// Clean up after last run:
	fs.rmSync(paths.processed, { recursive: true, force: true });
	fs.mkdirSync(paths.processed, { recursive: true });

	console.log(bold(greenBright('@ Processing texts')));

	// Read and process all works (sorted, so outputs are deterministic):
	const fileNames = fs
		.readdirSync(paths.raw)
		.filter((fileName) => fileName.endsWith('.txt'))
		.sort();

	const seenHashes = new Map<string, string>();
	const works: Work[] = [];

	for (const fileName of fileNames) {
		const name = path.basename(fileName, '.txt');
		if (config.excludeWorks.includes(name)) continue;

		const text = processText(fs.readFileSync(path.join(paths.raw, fileName), 'utf8'));

		// wolnelektury has listed some works twice under different slugs; keep only the first copy:
		const hash = crypto.createHash('sha1').update(text).digest('hex');
		const duplicateOf = seenHashes.get(hash);
		if (duplicateOf) {
			console.log(yellow(`  Skipping '${name}' (duplicate of '${duplicateOf}')`));
			continue;
		}
		seenHashes.set(hash, name);

		works.push({ name, text });
	}

	// Write processed works:
	for (const work of works) {
		fs.writeFileSync(path.join(paths.processed, `${work.name}.txt`), work.text + '\n');
	}

	writeTxt(path.join(paths.output, 'mymickiewicz.txt'), works);

	// Report characters the replacements didn't cover:
	const unexpectedChars = new Map<string, string[]>();
	for (const work of works) {
		for (const char of new Set(work.text)) {
			if (config.allowedChars.test(char)) continue;
			unexpectedChars.set(char, [...(unexpectedChars.get(char) ?? []), work.name]);
		}
	}
	for (const [char, workNames] of unexpectedChars) {
		console.log(yellow(`  Unexpected char '${char}' in: ${workNames.join(', ')}`));
	}

	const chars = works.reduce((sum, w) => sum + [...w.text].length, 0);
	const charset = new Set(works.flatMap((w) => [...w.text]));
	console.log(`  Works: ${bold(String(works.length))}, chars: ${bold(String(chars))}`);
	console.log(`  Unique chars: ${bold(String(charset.size))}`);
	console.log(yellow(`\n@ Done in: ${bold((performance.now() - startTime).toFixed(2))} ms!`));
};

main();
