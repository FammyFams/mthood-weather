/** Build-time access to the snapshot. Pages read only this, never raw source shapes. */
import raw from '../data/snapshot.json';
import { Snapshot, type SnapshotBlocks } from './schema/snapshot.ts';

export const snapshot: Snapshot = Snapshot.parse(raw);
export const blocks: SnapshotBlocks = snapshot.blocks;
