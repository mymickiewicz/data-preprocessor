import path from 'path';

const outputPath = path.join(__dirname, '..', 'output');

export const paths = {
	output: outputPath,
	raw: path.join(outputPath, 'raw'),
};

export const downloadConfig = {
	textsLang: 'pol',
	textsAuthor: 'adam-mickiewicz',
	reqConcurrency: 10,
	apiBaseUrl: 'https://wolnelektury.pl/api',
};
