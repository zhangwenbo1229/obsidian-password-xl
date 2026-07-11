import { readFile, writeFile } from 'node:fs/promises';
import postcss from 'postcss';
import discardDuplicates from 'postcss-discard-duplicates';

const input = await readFile('styles.css', 'utf8');
const result = await postcss([discardDuplicates()]).process(input, {
	from: 'styles.css',
	to: 'styles.css',
});
await writeFile('styles.css', result.css, 'utf8');
console.log(`Removed exact duplicate CSS rules (${input.length} -> ${result.css.length} characters)`);
