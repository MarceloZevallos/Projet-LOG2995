import { getSanctuaryLimitByGridSize, getSpawnLimitsByGridSize as getSpawnLimitsByGridSizeCommon } from '@common/object-limits.utils';

export const getSpawnLimitsByGridSize = getSpawnLimitsByGridSizeCommon;
export const getSanctuaryLimitsByGridSize = (size: number): number => getSanctuaryLimitByGridSize(size);
