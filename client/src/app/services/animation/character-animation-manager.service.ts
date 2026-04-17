import { Injectable } from '@angular/core';
import { PartyPlayer } from '@common/party';
import { CharacterAnimationKey, CharacterAnimationRenderSide, CharacterAnimationSet } from './character-animation-manager.types';

interface CharacterAnimationConfig {
    fileNames?: Partial<Record<CharacterAnimationKey, string>>;
    folder?: string;
    invertMirroringByAnimation?: Partial<Record<CharacterAnimationKey, boolean>>;
    preserveForegroundGreens?: boolean;
}

const DEFAULT_ANIMATION_FOLDER = 'ares';
const DEFAULT_ANIMATION_FILE_NAMES: Record<CharacterAnimationKey, string> = {
    attack: 'Attack.webm',
    hurt: 'Hurt.webm',
    idle: 'Idle.webm',
    ko: 'KOed.webm',
    victory: 'victory.webm',
};

const LOWERCASE_ANIMATION_FILE_NAMES: Record<CharacterAnimationKey, string> = {
    attack: 'attack.webm',
    hurt: 'hurt.webm',
    idle: 'idle.webm',
    ko: 'KO.webm',
    victory: 'celebration.webm',
};

const CHARACTER_ANIMATION_CONFIG_BY_AVATAR_NAME: Partial<Record<string, CharacterAnimationConfig>> = {
    aphrodite: {
        fileNames: {
            attack: 'Attack.webm',
            hurt: 'Hurt.webm',
            idle: 'Idle.webm',
            ko: 'KO.webm',
            victory: 'Celebration.webm',
        },
    },
    apollo: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    artemis: {
        fileNames: {
            ...LOWERCASE_ANIMATION_FILE_NAMES,
            victory: 'celebrate.webm',
        },
        invertMirroringByAnimation: {
            attack: true,
        },
        preserveForegroundGreens: true,
    },
    athena: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    demeter: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    dionysus: {
        folder: 'dyonisus',
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    hephaestus: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    helios: {
        fileNames: {
            ...LOWERCASE_ANIMATION_FILE_NAMES,
            idle: 'Idle.webm',
        },
    },
    hera: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
        invertMirroringByAnimation: {
            attack: true,
        },
    },
    hermes: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
    },
    poseidon: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
        preserveForegroundGreens: true,
    },
    zeus: {
        fileNames: LOWERCASE_ANIMATION_FILE_NAMES,
        invertMirroringByAnimation: {
            attack: true,
        },
    },
};

@Injectable({
    providedIn: 'root',
})
export class CharacterAnimationManagerService {
    getAnimationsForPlayer(player?: PartyPlayer): CharacterAnimationSet {
        return this.getAnimationsForAvatar(player?.attributes.avatar);
    }

    getAnimationPathsForPlayer(player?: PartyPlayer): string[] {
        return this.getAnimationPathsForAvatar(player?.attributes.avatar);
    }

    getAnimationPathsForAvatar(avatarPath?: string | null): string[] {
        return Object.values(this.getAnimationsForAvatar(avatarPath));
    }

    getAnimationsForAvatar(avatarPath?: string | null): CharacterAnimationSet {
        const avatarName = this.extractAvatarName(avatarPath)?.toLowerCase() ?? null;
        const folder = this.resolveAnimationFolder(avatarPath);
        const fileNames = this.resolveAnimationFileNames(avatarName);

        return {
            attack: this.buildAnimationPath(folder, fileNames.attack),
            hurt: this.buildAnimationPath(folder, fileNames.hurt),
            idle: this.buildAnimationPath(folder, fileNames.idle),
            ko: this.buildAnimationPath(folder, fileNames.ko),
            victory: this.buildAnimationPath(folder, fileNames.victory),
        };
    }

    shouldMirrorAnimationForSide(
        avatarPath: string | null | undefined,
        animation: CharacterAnimationKey,
        side: CharacterAnimationRenderSide,
    ): boolean {
        const avatarName = this.extractAvatarName(avatarPath)?.toLowerCase() ?? '';
        const invertMirroring = CHARACTER_ANIMATION_CONFIG_BY_AVATAR_NAME[avatarName]?.invertMirroringByAnimation?.[animation] ?? false;
        if (invertMirroring) {
            return side === 'right';
        }
        return side === 'left';
    }

    shouldPreserveForegroundGreens(avatarPath: string | null | undefined): boolean {
        const avatarName = this.extractAvatarName(avatarPath)?.toLowerCase() ?? '';
        return CHARACTER_ANIMATION_CONFIG_BY_AVATAR_NAME[avatarName]?.preserveForegroundGreens ?? false;
    }

    resolveAnimationFolder(avatarPath?: string | null): string {
        const avatarName = this.extractAvatarName(avatarPath);
        if (!avatarName) {
            return DEFAULT_ANIMATION_FOLDER;
        }

        const normalizedAvatarName = avatarName.toLowerCase();
        return CHARACTER_ANIMATION_CONFIG_BY_AVATAR_NAME[normalizedAvatarName]?.folder ?? normalizedAvatarName;
    }

    private extractAvatarName(avatarPath?: string | null): string | null {
        const normalizedPath = avatarPath?.trim();
        if (!normalizedPath) {
            return null;
        }

        const fileName = normalizedPath.split('/').pop();
        if (!fileName) {
            return null;
        }

        return fileName.replace(/\.[^/.]+$/, '');
    }

    private resolveAnimationFileNames(avatarName: string | null): Record<CharacterAnimationKey, string> {
        return {
            ...DEFAULT_ANIMATION_FILE_NAMES,
            ...CHARACTER_ANIMATION_CONFIG_BY_AVATAR_NAME[avatarName ?? '']?.fileNames,
        };
    }

    private buildAnimationPath(folder: string, fileName: string): string {
        return `assets/animations/${folder}/${fileName}`;
    }
}
