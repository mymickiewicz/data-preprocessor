import path from 'path';
import * as t from 'io-ts';
import cliProgress from 'cli-progress';
import fs, { promises as fsPromises } from 'fs';
import { greenBright, yellow, red, bold } from 'colorette';
import { paths, downloadConfig as config } from './config';
import { makeConcurrentHttpsReqs } from './utils/makeConcurrentHttpsReqs';
import { getWithRetry, describeError } from './utils/getWithRetry';

// Texts are downloaded to a temp dir first, so an interrupted run doesn't leave a partial `raw` dir behind:
const outputRawPath = `${paths.raw}.tmp`;
const progBar = new cliProgress.SingleBar(
	{
		fps: 30,
		hideCursor: true,
		autopadding: true,
		forceRedraw: true,
		stopOnComplete: true,
		format: `(${greenBright('{bar}')}) - ${bold(greenBright('{percentage}%'))} | ETA: ${bold(
			greenBright('{eta}s')
		)} | ${bold(greenBright('{value}/{total}'))}`,
	},
	cliProgress.Presets.shades_classic
);

const retryOptions = { retries: config.reqRetries, retryDelayMs: config.reqRetryDelayMs };

const TextsDataCodec = t.array(
	t.type({
		slug: t.string,
	})
);

const TextDetailCodec = t.type({
	language: t.literal(config.textsLang), // check if `language` exists and is an exact string
	children: t.refinement(t.array(t.string), (children) => children.length === 0), // check if `children` exists and is empty
	txt: t.string, // check if `txt` exists and is a string
});

const main = async () => {
	console.clear();
	const startTime = performance.now();

	// Check if `/output/raw` folders don't exist:
	if (!fs.existsSync(paths.raw)) {
		// Create them (removing leftovers of an interrupted run):
		fs.rmSync(outputRawPath, { recursive: true, force: true });
		fs.mkdirSync(outputRawPath, { recursive: true });

		console.log(bold(greenBright('@ Getting text slugs')));

		// Get texts data:
		const { data: textsData } = await getWithRetry(
			`${config.apiBaseUrl}/authors/${config.textsAuthor}/books/`,
			{ timeout: 5000, ...retryOptions }
		);

		// Check response format:
		const textsDataResult = TextsDataCodec.decode(textsData);
		if (textsDataResult._tag === 'Left') {
			throw new Error('invalid texts data req response format');
		}

		// Extract slugs from the response:
		const slugs = textsDataResult.right.map((textObj) => textObj.slug);

		console.log(bold(greenBright('\n@ Filtering out collections.')));

		progBar.start(slugs.length, 0);

		// Filter out collections of works and get URLs of single ones:
		const txtUrls = await makeConcurrentHttpsReqs(
			slugs,
			config.reqConcurrency,
			(acc, currRes) => {
				const { data: textDetailObj } = currRes;

				// Check the properties:
				const textsDetailResult = TextDetailCodec.decode(textDetailObj);
				if (textsDetailResult._tag === 'Right') {
					acc.push(textsDetailResult.right.txt);
				}

				return acc;
			},
			(amount) => {
				progBar.increment(amount);
			},
			(slug) => `${config.apiBaseUrl}/books/${slug}/`,
			retryOptions
		);

		console.log(bold(greenBright('\n@ Downloading and writing texts.')));

		progBar.start(txtUrls.length, 0);

		// Download and write texts to files:
		await Promise.all(
			await makeConcurrentHttpsReqs(
				txtUrls,
				config.reqConcurrency,
				(acc, currRes) => {
					const {
						config: { url },
						data: text,
					} = currRes;

					acc.push(fsPromises.writeFile(path.join(outputRawPath, url.split('/').pop()), text));

					return acc;
				},
				(amount) => {
					progBar.increment(amount);
				},
				undefined,
				retryOptions
			)
		);

		// All texts downloaded, mark the download as complete:
		fs.renameSync(outputRawPath, paths.raw);
	} else {
		console.log(yellow(`@ Texts already downloaded to '${paths.raw}', skipping.`));
	}

	// Print execution time:
	console.log(yellow(`\n@ Done in: ${bold(red((performance.now() - startTime).toFixed(2)))} ms!`));
};

main().catch((err) => {
	progBar.stop();
	console.error(red(bold(`\n@ Download failed: ${describeError(err)}`)));
	console.error(
		red(
			'  The site may be down or your connection may be off. Run `npm run download` to try again.'
		)
	);
	process.exitCode = 1;
});
