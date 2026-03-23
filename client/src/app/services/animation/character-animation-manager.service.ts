import { Injectable } from '@angular/core';
import { PartyPlayer } from '@common/party';

export type CharacterAnimationKey = 'attack' | 'hurt' | 'idle' | 'ko' | 'victory';

export interface CharacterAnimationSet {
    attack: string;
    hurt: string;
    idle: string;
    ko: string;
    victory: string;
}

const DEFAULT_ANIMATION_FOLDER = 'ares';
const ANIMATION_FILE_NAMES: Record<CharacterAnimationKey, string> = {
    attack: 'Attack.webm',
    hurt: 'Hurt.webm',
    idle: 'Idle.webm',
    ko: 'KOed.webm',
    victory: 'victory.webm',
};

@Injectable({
    providedIn: 'root',
})
export class CharacterAnimationManagerService {
    getAnimationsForPlayer(player?: PartyPlayer): CharacterAnimationSet {
        return this.getAnimationsForAvatar(player?.attributes.avatar);
    }

    getAnimationsForAvatar(avatarPath?: string | null): CharacterAnimationSet {
        const folder = this.resolveAnimationFolder(avatarPath);

        return {
            attack: this.buildAnimationPath(folder, 'attack'),
            hurt: this.buildAnimationPath(folder, 'hurt'),
            idle: this.buildAnimationPath(folder, 'idle'),
            ko: this.buildAnimationPath(folder, 'ko'),
            victory: this.buildAnimationPath(folder, 'victory'),
        };
    }

    resolveAnimationFolder(avatarPath?: string | null): string {
        const avatarName = this.extractAvatarName(avatarPath);
        if (!avatarName) {
            return DEFAULT_ANIMATION_FOLDER;
        }

        return avatarName.toLowerCase();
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

    private buildAnimationPath(folder: string, animation: CharacterAnimationKey): string {
        return `assets/animations/${folder}/${ANIMATION_FILE_NAMES[animation]}`;
    }
}
