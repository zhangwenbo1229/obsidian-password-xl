import { PasswordData } from '../types';

export function reorderPasswordEntries(
	entries: PasswordData[],
	_sourcePath: string,
	orderedCardIds: string[],
): PasswordData[] {
	if (orderedCardIds.length !== entries.length) {
		throw new Error('排序结果未包含该文件的全部账密');
	}
	const indexes = orderedCardIds.map((cardId) => entries.findIndex((entry) => entry.id === cardId));
	if (indexes.some((index) => index < 0)) throw new Error('账密排序标识无效');
	if (new Set(indexes).size !== entries.length) {
		throw new Error('账密排序包含重复或缺失条目');
	}
	return indexes.map((index) => entries[index] as PasswordData);
}

export function movePasswordEntryAcrossFiles(
	sourceEntries: PasswordData[],
	sourceIndex: number,
	targetEntries: PasswordData[],
	targetIndex: number,
	insertAfter: boolean,
): { sourceEntries: PasswordData[]; targetEntries: PasswordData[] } {
	const nextSource = [...sourceEntries];
	const [movedEntry] = nextSource.splice(sourceIndex, 1);
	if (!movedEntry) throw new Error('原密码文件中的账密不存在');
	if (targetIndex < 0 || targetIndex >= targetEntries.length) {
		throw new Error('目标密码文件中的插入位置无效');
	}
	const nextTarget = [...targetEntries];
	nextTarget.splice(targetIndex + (insertAfter ? 1 : 0), 0, movedEntry);
	return { sourceEntries: nextSource, targetEntries: nextTarget };
}
