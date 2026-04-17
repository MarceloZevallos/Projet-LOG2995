import { TestBed } from '@angular/core/testing';
import { CharacterAnimationManagerService } from '@app/services/animation/character-animation-manager.service';
import { AnimationPreloadService } from './animation-preload.service';

interface AnimationPreloadServiceWithEnsurePooledVideo {
    ensurePooledVideo(path: string): Promise<void>;
}

describe('AnimationPreloadService', () => {
    let service: AnimationPreloadService;
    let characterAnimationManagerSpy: jasmine.SpyObj<CharacterAnimationManagerService>;

    beforeEach(() => {
        characterAnimationManagerSpy = jasmine.createSpyObj<CharacterAnimationManagerService>(
            'CharacterAnimationManagerService',
            ['getAnimationPathsForAvatar'],
        );
        characterAnimationManagerSpy.getAnimationPathsForAvatar.and.returnValue([]);

        TestBed.configureTestingModule({
            providers: [
                AnimationPreloadService,
                { provide: CharacterAnimationManagerService, useValue: characterAnimationManagerSpy },
            ],
        });

        service = TestBed.inject(AnimationPreloadService);
    });

    it('preloadAnimationAssets should normalize and deduplicate paths', async () => {
        const ensurePooledVideoSpy = spyOn(
            service as unknown as AnimationPreloadServiceWithEnsurePooledVideo,
            'ensurePooledVideo',
        ).and.returnValue(Promise.resolve());

        await service.preloadAnimationAssets([
            ' /assets/attack.mp4?version=1 ',
            '/assets/attack.mp4#preview',
            '/assets/idle.mp4',
            '',
        ]);

        expect(ensurePooledVideoSpy).toHaveBeenCalledTimes(2);
        expect(ensurePooledVideoSpy.calls.argsFor(0)).toEqual(['/assets/attack.mp4']);
        expect(ensurePooledVideoSpy.calls.argsFor(1)).toEqual(['/assets/idle.mp4']);
    });

    it('acquireAnimationVideo should return null for an empty path', async () => {
        const video = await service.acquireAnimationVideo('   ');

        expect(video).toBeNull();
    });

    it('releaseAnimationVideo should dispose videos when the path is invalid', () => {
        const video = document.createElement('video');
        const pauseSpy = spyOn(video, 'pause');
        const removeAttributeSpy = spyOn(video, 'removeAttribute');
        const loadSpy = spyOn(video, 'load');

        service.releaseAnimationVideo('', video);

        expect(pauseSpy).toHaveBeenCalled();
        expect(removeAttributeSpy).toHaveBeenCalledWith('src');
        expect(loadSpy).toHaveBeenCalled();
    });

    it('releaseAnimationVideo should pool videos and acquireAnimationVideo should reuse them', async () => {
        const video = document.createElement('video');

        service.releaseAnimationVideo('/assets/combat.mp4?cache=old', video);

        const acquired = await service.acquireAnimationVideo('/assets/combat.mp4#hash');

        expect(acquired).toBe(video);
    });

    it('preloadAvatarAnimations should preload avatar animation paths from manager', async () => {
        const ensurePooledVideoSpy = spyOn(
            service as unknown as AnimationPreloadServiceWithEnsurePooledVideo,
            'ensurePooledVideo',
        ).and.returnValue(Promise.resolve());
        characterAnimationManagerSpy.getAnimationPathsForAvatar.and.returnValue([
            '/assets/avatar/run.mp4',
            '/assets/avatar/attack.mp4',
        ]);

        await service.preloadAvatarAnimations('avatar-path.png');

        expect(characterAnimationManagerSpy.getAnimationPathsForAvatar).toHaveBeenCalledWith('avatar-path.png');
        expect(ensurePooledVideoSpy.calls.count()).toBe(2);
    });
});
