import path from 'path';

const outputPath = path.join(__dirname, '..', 'output');

export const paths = {
	output: outputPath,
	raw: path.join(outputPath, 'raw'),
	processed: path.join(outputPath, 'processed'),
};

export const downloadConfig = {
	textsLang: 'pol',
	textsAuthor: 'adam-mickiewicz',
	reqConcurrency: 10,
	apiBaseUrl: 'https://wolnelektury.pl/api',
};

export const preprocessConfig = {
	// Keep the leading spaces wolnelektury uses to mark stanza / paragraph starts:
	keepIndentation: false,
	// Put between works in the concatenated `.txt` outputs, so a model can learn where a work ends:
	workSeparator: '\n\n<|endoftext|>\n\n',
	// Rare characters replaced with Polish / Latin ones (in order), keeping the vocabulary small and the
	// spelling consistent across editions. Characters outside `allowedChars` left after this are reported:
	charReplacements: [
		// Archaic Polish `é` (`potém`, `drugiéj`) → modern spelling, which most editions already use:
		['é', 'e'],
		// French / German phrases (mostly in Dziady):
		['à', 'a'],
		['â', 'a'],
		['ä', 'a'],
		['æ', 'ae'],
		['ç', 'c'],
		['è', 'e'],
		['ê', 'e'],
		['ô', 'o'],
		['ü', 'u'],
		// One quote style (`«»`) instead of two (`«»` and `„”`):
		['„', '«'],
		['”', '»'],
		['’', "'"],
		// En dash: between words → em dash (like the rest of the corpus), inside a compound → hyphen:
		[/ – /g, ' — '],
		['–', '-'],
	] as [string | RegExp, string][],
	allowedChars: /[a-ząćęłńóśźż0-9\s.,;:!?…—\-'«»()/]/i,
	// Works left out of the dataset:
	excludeWorks: [
		// Different edition of the same poem as `mickiewicz-kochanek-duchow`:
		'liryki-lozanskie-zal-rozrzutnika',
	],
};
