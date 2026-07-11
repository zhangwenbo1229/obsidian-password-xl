import { readFile } from 'node:fs/promises';

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const [packageJson, manifest, versions] = await Promise.all([
	readJson('package.json'),
	readJson('manifest.json'),
	readJson('versions.json'),
]);

const releaseTag = process.env.RELEASE_TAG?.trim() || process.argv[2]?.trim();
const semanticVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

if (!semanticVersion.test(manifest.version)) {
	throw new Error(`manifest.json version is not valid SemVer: ${manifest.version}`);
}
if (packageJson.version !== manifest.version) {
	throw new Error(
		`Version mismatch: package.json=${packageJson.version}, manifest.json=${manifest.version}`,
	);
}
if (versions[manifest.version] !== manifest.minAppVersion) {
	throw new Error(
		`versions.json must map ${manifest.version} to ${manifest.minAppVersion}`,
	);
}
if (releaseTag) {
	if (!semanticVersion.test(releaseTag)) {
		throw new Error(`Release tags must use SemVer without a leading v: ${releaseTag}`);
	}
	if (releaseTag !== manifest.version) {
		throw new Error(
			`Release tag ${releaseTag} does not match manifest version ${manifest.version}`,
		);
	}
}

console.log(`Release metadata is valid for Password XL ${manifest.version}`);
