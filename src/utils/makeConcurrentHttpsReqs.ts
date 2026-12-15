import { getWithRetry } from './getWithRetry';

/**
 * Perform multiple concurrent HTTPS requests and optionally process them.
 *
 * @async
 * @function makeConcurrentHttpsReqs
 *
 * @param {string[]} urls - Array of URLs that the rqeuests will be performed on (or a string that will be formated in to an URL).
 * @param {number} concurrency - Number of concurrent requests.
 * @param {(accumulator: any[], currentAxiosResponseObj: any) => any[]} [processData] - Reduce function for processsing the responses.
 * @param {(amount: number)} [updateProgress] - Function for tracking progress of requests externally (in a progress bar, value, etc.)
 * @param {(url: string) => string} [formatUrl] - Function for formatting the `urls` strings before performing requests.
 * @param {{ retries: number, retryDelayMs: number }} [retryOptions] - How many times (and after how long) to retry failed requests (see `getWithRetry`).
 * @returns {Promise<any[]>} Results of the HTTPS requests / output of the `processData` function.
 *
 * @example
 * console.log(await makeConcurrentHttpsReqs(
 *     slugs,
 * 	   5,
 * 	   undefined,
 *     (slug) => `https://example.com/api/${slug}/`
 * ));
 * @example
 * await Promise.all(await makeConcurrentHttpsReqs(
 *         txtUrls,
 *         10,
 *         (acc, currRes) => {
 * 	           const {
 * 	               config: {url},
 * 	        	   data
 * 	            } = currRes;
 *
 *              acc.push(fsPromises.writeFile(path.join(outputRawPath, url.split('/').pop()), data));
 *
 *              return acc;
 *         }
 *     )
 * );
 * @example
 * const progBar = new cliProgress.SingleBar({}, cliProgress.Presets.shades_classic);
 * progBar.start(slugs.length, 0);
 *
 * const txtUrls = await makeConcurrentHttpsReqs(
 *		   slugs,
 *		   15,
 *         (acc, currRes) => {
 * 		       const { data: textDetailObj } = currRes;
 *
 *             // Check the properties:
 *             const textsDetailResult = TextDetailCodec.decode(textDetailObj);
 *             if (textsDetailResult._tag === 'Right') {
 *		           acc.push(textsDetailResult.right.txt);
 *			   }
 *
 *             return acc;
 *         },
 *		   (amount) => { progBar.increment(amount) },
 *         (slug) => `${config.apiBaseUrl}/books/${slug}/`,
 * );
 *
 * progBar.stop();
 */
export const makeConcurrentHttpsReqs = async (
	urls: string[],
	concurrency: number,
	processData?: (accumulator: any[], currentAxiosResponseObj: any) => any[],
	updateProgress?: (amount: number) => void,
	formatUrl?: (url: string) => string,
	retryOptions: { retries: number; retryDelayMs: number } = { retries: 0, retryDelayMs: 0 }
): Promise<any[]> => {
	let final: any[] = [];
	let reqResults: any[] = [];

	// Go through slugs by batch (dictated by concurrency):
	for (let i = 0; i < urls.length; i += concurrency) {
		// Get batch of urls:
		const urlBatch = urls.slice(i, i + concurrency);

		// Perform requests on batch, concurrently:
		reqResults.push(
			...(await Promise.all(
				urlBatch.map((url) =>
					getWithRetry(formatUrl ? formatUrl(url) : url, { timeout: 10000, ...retryOptions })
				)
			))
		);

		if (updateProgress) updateProgress(urlBatch.length);
	}

	if (processData) {
		final = reqResults.reduce((acc, reqResult) => processData(acc, reqResult), []);
	} else {
		reqResults.forEach((reqResult) => final.push(reqResult.data));
	}

	return final;
};
