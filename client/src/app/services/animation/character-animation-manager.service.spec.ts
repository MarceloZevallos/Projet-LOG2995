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

    it('should build the animation paths using the actual athena file names', () => {
        expect(service.getAnimationsForAvatar('assets/avatars/Athena.png')).toEqual({
            attack: 'assets/animations/athena/attack.webm',
            hurt: 'assets/animations/athena/hurt.webm',
            idle: 'assets/animations/athena/idle.webm',
            ko: 'assets/animations/athena/KO.webm',
            victory: 'assets/animations/athena/celebration.webm',
        });
    });

    it('should map Dionysus to the dyonisus animation folder', () => {
        expect(service.getAnimationsForAvatar('assets/avatars/Dionysus.png')).toEqual({
            attack: 'assets/animations/dyonisus/attack.webm',
            hurt: 'assets/animations/dyonisus/hurt.webm',
            idle: 'assets/animations/dyonisus/idle.webm',
            ko: 'assets/animations/dyonisus/KO.webm',
            victory: 'assets/animations/dyonisus/celebration.webm',
        });
    });

    it('should support artemis custom victory file name', () => {
        expect(service.getAnimationsForAvatar('assets/avatars/Artemis.png')).toEqual({
            attack: 'assets/animations/artemis/attack.webm',
            hurt: 'assets/animations/artemis/hurt.webm',
            idle: 'assets/animations/artemis/idle.webm',
            ko: 'assets/animations/artemis/KO.webm',
            victory: 'assets/animations/artemis/celebrate.webm',
        });
    });

    it('should support helios custom animation file names', () => {
        expect(service.getAnimationsForAvatar('assets/avatars/Helios.png')).toEqual({
            attack: 'assets/animations/helios/attack.webm',
            hurt: 'assets/animations/helios/hurt.webm',
            idle: 'assets/animations/helios/Idle.webm',
            ko: 'assets/animations/helios/KO.webm',
            victory: 'assets/animations/helios/celebration.webm',
        });
    });

    it('should expose all animation paths for a selected avatar', () => {
        expect(service.getAnimationPathsForAvatar('assets/avatars/Artemis.png')).toEqual([
            'assets/animations/artemis/attack.webm',
            'assets/animations/artemis/hurt.webm',
            'assets/animations/artemis/idle.webm',
            'assets/animations/artemis/KO.webm',
            'assets/animations/artemis/celebrate.webm',
        ]);
    });

    it('should support the actual animation packs for the remaining selectable characters', () => {
        const testCases = [
            {
                avatarPath: 'assets/avatars/Aphrodite.png',
                attack: 'assets/animations/aphrodite/Attack.webm',
                hurt: 'assets/animations/aphrodite/Hurt.webm',
                idle: 'assets/animations/aphrodite/Idle.webm',
                ko: 'assets/animations/aphrodite/KO.webm',
                victory: 'assets/animations/aphrodite/Celebration.webm',
            },
            {
                avatarPath: 'assets/avatars/Apollo.png',
                attack: 'assets/animations/apollo/attack.webm',
                hurt: 'assets/animations/apollo/hurt.webm',
                idle: 'assets/animations/apollo/idle.webm',
                ko: 'assets/animations/apollo/KO.webm',
                victory: 'assets/animations/apollo/celebration.webm',
            },
            {
                avatarPath: 'assets/avatars/Hermes.png',
                attack: 'assets/animations/hermes/attack.webm',
                hurt: 'assets/animations/hermes/hurt.webm',
                idle: 'assets/animations/hermes/idle.webm',
                ko: 'assets/animations/hermes/KO.webm',
                victory: 'assets/animations/hermes/celebration.webm',
            },
            {
                avatarPath: 'assets/avatars/Poseidon.png',
                attack: 'assets/animations/poseidon/attack.webm',
                hurt: 'assets/animations/poseidon/hurt.webm',
                idle: 'assets/animations/poseidon/idle.webm',
                ko: 'assets/animations/poseidon/KO.webm',
                victory: 'assets/animations/poseidon/celebration.webm',
            },
            {
                avatarPath: 'assets/avatars/Zeus.png',
                attack: 'assets/animations/zeus/attack.webm',
                hurt: 'assets/animations/zeus/hurt.webm',
                idle: 'assets/animations/zeus/idle.webm',
                ko: 'assets/animations/zeus/KO.webm',
                victory: 'assets/animations/zeus/celebration.webm',
            },
        ];

        for (const testCase of testCases) {
            expect(service.getAnimationsForAvatar(testCase.avatarPath)).toEqual({
                attack: testCase.attack,
                hurt: testCase.hurt,
                idle: testCase.idle,
                ko: testCase.ko,
                victory: testCase.victory,
            });
        }
    });

    it('should invert the Zeus, Hera and Artemis attack mirroring compared to the default side behavior', () => {
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Zeus.png', 'attack', 'left')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Zeus.png', 'attack', 'right')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Zeus.png', 'idle', 'left')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Zeus.png', 'idle', 'right')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Hera.png', 'attack', 'left')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Hera.png', 'attack', 'right')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Hera.png', 'idle', 'left')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Hera.png', 'idle', 'right')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Artemis.png', 'attack', 'left')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Artemis.png', 'attack', 'right')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Artemis.png', 'idle', 'left')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Artemis.png', 'idle', 'right')).toBeFalse();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Athena.png', 'attack', 'left')).toBeTrue();
        expect(service.shouldMirrorAnimationForSide('assets/avatars/Athena.png', 'attack', 'right')).toBeFalse();
    });

    it('should preserve foreground greens only for characters that need it', () => {
        expect(service.shouldPreserveForegroundGreens('assets/avatars/Artemis.png')).toBeTrue();
        expect(service.shouldPreserveForegroundGreens('assets/avatars/Poseidon.png')).toBeTrue();
        expect(service.shouldPreserveForegroundGreens('assets/avatars/Athena.png')).toBeFalse();
    });
});
