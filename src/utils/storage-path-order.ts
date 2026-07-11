export function reorderStoragePaths<T>(
	paths: readonly T[],
	fromIndex: number,
	targetIndex: number,
	insertAfter: boolean,
): T[] {
	if (
		!Number.isInteger(fromIndex) ||
		!Number.isInteger(targetIndex) ||
		fromIndex < 0 ||
		targetIndex < 0 ||
		fromIndex >= paths.length ||
		targetIndex >= paths.length
	) {
		throw new Error('Invalid storage path reorder indices');
	}
	if (fromIndex === targetIndex) return [...paths];

	const reordered = [...paths];
	const [movedPath] = reordered.splice(fromIndex, 1);
	if (movedPath === undefined) return [...paths];

	let insertionIndex = targetIndex + (insertAfter ? 1 : 0);
	if (fromIndex < insertionIndex) insertionIndex--;
	reordered.splice(insertionIndex, 0, movedPath);
	return reordered;
}
