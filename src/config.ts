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
	// Works left out of the dataset:
	excludeWorks: [
		// Different edition of the same poem as `mickiewicz-kochanek-duchow`:
		'liryki-lozanskie-zal-rozrzutnika',
	],
};
