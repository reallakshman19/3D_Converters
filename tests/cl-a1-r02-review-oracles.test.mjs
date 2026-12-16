import {runReviewOracles} from './cl-a1-r02-review-oracles.mjs';
const ids=process.argv.slice(2);
for(const row of runReviewOracles(ids.length?ids:undefined))console.log(JSON.stringify(row));
