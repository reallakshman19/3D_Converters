import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { runAivD23ProductPathValidation } from '../tabs/vibration-aiv-d23-validation.js';

// The D.2.3 product-path run lives in tabs/vibration-aiv-d23-validation.js (R10.6) so the one-click
// validation panel runs the same code in the browser; this script prints its receipt.
export { AIV_D23_PRODUCT_PATH_RECEIPT_SCHEMA, runAivD23ProductPathValidation } from '../tabs/vibration-aiv-d23-validation.js';

const invokedAsScript = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (invokedAsScript) process.stdout.write(`${JSON.stringify(runAivD23ProductPathValidation(), null, 2)}\n`);
