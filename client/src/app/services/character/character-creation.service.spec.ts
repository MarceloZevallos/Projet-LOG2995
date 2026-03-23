import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AppRoutePath } from '@app/constants/navigation.constants';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { Character } from '@common/character';
import { environment } from 'src/environments/environment';

describe('CharacterCreationService', () => {
    let service: CharacterCreationService;
    let httpMock: HttpTestingController;
    let routerSpy: jasmine.SpyObj<Router>;
    const baseUrl = environment.serverUrl;

    const character: Character = {
        name: 'Athena',
        avatar: 'avatar.png',
        health: 6,
        speed: 4,
        attack: { base: 4, dice: 'D4' },
        defense: { base: 4, dice: 'D6' },
    };

    beforeEach(() => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        TestBed.configureTestingModule({
            providers: [
                CharacterCreationService,
                { provide: Router, useValue: routerSpy },
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });

        service = TestBed.inject(CharacterCreationService);

        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('navigateBack should go to previous page', () => {
        service.previousPage = AppRoutePath.JoinGame;

        service.navigateBack();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/join-game']);
    });

    it('getAllCharacters should be a get method', () => {
        service.getAllCharacters().subscribe((characters) => {
            expect(characters).toEqual([character]);
        });

        const req = httpMock.expectOne(`${baseUrl}/characters`);
        expect(req.request.method).toBe('GET');
    });

    it('createCharacter should be a post method', () => {
        service.createCharacter(character).subscribe((created) => {
            expect(created).toEqual(character);
        });

        const req = httpMock.expectOne(`${baseUrl}/characters`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(character);
    });

    it('deleteCharacter should be a delete method', () => {
        const characterId = 'character-1' as unknown as Character;

        service.deleteCharacter(characterId).subscribe();

        const req = httpMock.expectOne(`${baseUrl}/characters/${characterId}`);
        expect(req.request.method).toBe('DELETE');
    });
});
