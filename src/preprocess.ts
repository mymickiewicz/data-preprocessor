import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { greenBright, yellow, bold } from 'colorette';
import { paths, preprocessConfig as config } from './config';
import { readSource, writeAttribution, Source } from './attribution';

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

/** Split a work into parts if it has a splitter configured. */
const splitWork = (work: Work): Work[] => {
	const splitter = config.workSplitters[work.name];
	if (!splitter) return [work];

	return work.text
		.split(splitter)
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
		.map((text, i) => ({ name: `${work.name}-${String(i + 1).padStart(2, '0')}`, text }));
};

const writeTxt = (filePath: string, works: Work[]) =>
	fs.writeFileSync(filePath, works.map((w) => w.text).join(config.workSeparator) + '\n');

const writeJsonl = (filePath: string, works: Work[]) =>
	fs.writeFileSync(
		filePath,
		works.map((w) => JSON.stringify({ work: w.name, text: w.text })).join('\n') + '\n'
	);

const countChars = (works: Work[]) => works.reduce((sum, w) => sum + [...w.text].length, 0);

const main = () => {
	const startTime = performance.now();

	if (!fs.existsSync(paths.raw)) {
		throw new Error(`No raw texts found in '${paths.raw}', run \`npm run download\` first.`);
	}

	// Clean up after last run:
	for (const dir of [paths.processed, paths.dataset]) {
		fs.rmSync(dir, { recursive: true, force: true });
		fs.mkdirSync(dir, { recursive: true });
	}

	console.log(bold(greenBright('@ Processing texts')));

	// Read and process all works (sorted, so outputs are deterministic):
	const fileNames = fs
		.readdirSync(paths.raw)
		.filter((fileName) => fileName.endsWith('.txt'))
		.sort();

	const seenHashes = new Map<string, string>();
	const works: Work[] = [];
	const sources: Source[] = [];

	for (const fileName of fileNames) {
		const name = path.basename(fileName, '.txt');
		if (config.excludeWorks.includes(name)) continue;

		const raw = fs.readFileSync(path.join(paths.raw, fileName), 'utf8');
		const text = processText(raw);

		// wolnelektury has listed some works twice under different slugs; keep only the first copy:
		const hash = crypto.createHash('sha1').update(text).digest('hex');
		const duplicateOf = seenHashes.get(hash);
		if (duplicateOf) {
			console.log(yellow(`  Skipping '${name}' (duplicate of '${duplicateOf}')`));
			continue;
		}
		seenHashes.set(hash, name);

		works.push(...splitWork({ name, text }));
		sources.push(readSource(name, raw));
	}

	// Write processed works:
	for (const work of works) {
		fs.writeFileSync(path.join(paths.processed, `${work.name}.txt`), work.text + '\n');
	}

	// Train / validation split:
	const missing = config.validationWorks.filter((name) => !works.some((w) => w.name === name));
	if (missing.length > 0) {
		throw new Error(`Validation works not found: ${missing.join(', ')}`);
	}

	const isValidation = (w: Work) => config.validationWorks.includes(w.name);
	const train = works.filter((w) => !isValidation(w));
	const val = works.filter(isValidation);

	writeTxt(path.join(paths.output, 'mymickiewicz.txt'), works);
	writeTxt(path.join(paths.dataset, 'train.txt'), train);
	writeTxt(path.join(paths.dataset, 'val.txt'), val);
	writeJsonl(path.join(paths.dataset, 'train.jsonl'), train);
	writeJsonl(path.join(paths.dataset, 'val.jsonl'), val);
	writeAttribution(path.join(paths.output, 'ATTRIBUTION.md'), config.authorName, sources);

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

	const trainChars = countChars(train);
	const valChars = countChars(val);
	const valPercent = ((valChars / (trainChars + valChars)) * 100).toFixed(1);
	const charset = new Set(works.flatMap((w) => [...w.text]));

	console.log(
		`  Works: ${bold(String(works.length))} (train: ${train.length}, val: ${val.length})`
	);
	console.log(`  Chars: ${bold(String(trainChars + valChars))} (val: ${valPercent}%)`);
	console.log(`  Unique chars: ${bold(String(charset.size))}`);
	console.log(yellow(`\n@ Done in: ${bold((performance.now() - startTime).toFixed(2))} ms!`));
};

main();
