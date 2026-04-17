import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CharacterCreationService } from '@app/services/character/character-creation.service';
import { Character } from '@common/character';
import { environment } from 'src/environments/environment';

describe('CharacterCreationService', () => {
    let service: CharacterCreationService;
    let httpMock: HttpTestingController;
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
        TestBed.configureTestingModule({
            providers: [
                CharacterCreationService,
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

    it('createCharacter should be a post method', () => {
        service.createCharacter(character).subscribe((created) => {
            expect(created).toEqual(character);
        });

        const req = httpMock.expectOne(`${baseUrl}/characters`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual(character);
    });
});
