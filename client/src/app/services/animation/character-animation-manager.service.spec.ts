import { CharacterAnimationManagerService } from './character-animation-manager.service';

describe('CharacterAnimationManagerService', () => {
    let service: CharacterAnimationManagerService;

    beforeEach(() => {
        service = new CharacterAnimationManagerService();
    });

    it('should resolve the ares animation folder from the selected avatar', () => {
        expect(service.resolveAnimationFolder('assets/avatars/Ares.png')).toBe('ares');
    });

    it('should resolve the aphrodite animation folder from the selected avatar', () => {
        expect(service.resolveAnimationFolder('assets/avatars/Aphrodite.png')).toBe('aphrodite');
    });

    it('should resolve the animation folder directly from the avatar name', () => {
        expect(service.resolveAnimationFolder('assets/avatars/Athena.png')).toBe('athena');
    });

    it('should build the animation paths for the resolved character folder', () => {
        expect(service.getAnimationsForAvatar('assets/avatars/Aphrodite.png')).toEqual({
            attack: 'assets/animations/aphrodite/Attack.webm',
            hurt: 'assets/animations/aphrodite/Hurt.webm',
            idle: 'assets/animations/aphrodite/Idle.webm',
            ko: 'assets/animations/aphrodite/KOed.webm',
            victory: 'assets/animations/aphrodite/victory.webm',
        });
    });
});
