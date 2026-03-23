import { JoinableGameAvailabilityReason } from '@common/joinable-game';

export const AVATARS: string[] = [
  'assets/avatars/Zeus.png',
  'assets/avatars/Hera.png',
  'assets/avatars/Poseidon.png',
  'assets/avatars/Athena.png',
  'assets/avatars/Apollo.png',
  'assets/avatars/Artemis.png',
  'assets/avatars/Ares.png',
  'assets/avatars/Aphrodite.png',
  'assets/avatars/Hermes.png',
  'assets/avatars/Dionysus.png',
  'assets/avatars/Hephaestus.png',
  'assets/avatars/Demeter.png',
];

export const RANDOM_NAMES: string[] = [
  'Zeus',
  'Hera',
  'Poseidon',
  'Athena',
  'Apollo',
  'Artemis',
  'Ares',
  'Aphrodite',
  'Hermes',
  'Dionysus',
  'Hephaestus',
  'Demeter',
];

export enum CharacterCreationErrorMessage {
  MissingAvatar = 'Veuillez choisir un avatar.',
  MissingJoinableGame = 'Impossible de rejoindre la partie pour le moment.',
  MissingPlayerSocket = 'Connexion au lobby introuvable. Veuillez reessayer.',
  UnexpectedFailure = 'Impossible de creer le personnage.',
}

export function getCharacterCreationErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const responseError = 'error' in error ? error.error : undefined;
    if (typeof responseError === 'string') {
      return responseError;
    }
    if (responseError && typeof responseError === 'object' && 'message' in responseError && typeof responseError.message === 'string') {
      return responseError.message;
    }
    if ('message' in error && typeof error.message === 'string') {
      return error.message;
    }
  }

  return CharacterCreationErrorMessage.UnexpectedFailure;
}

export function resolveJoinUnavailableMessage(reason: JoinableGameAvailabilityReason | undefined): string {
  switch (reason) {
    case 'locked':
      return 'La partie est verrouillee pour le moment.';
    case 'full':
      return 'La partie est complete pour le moment.';
    case 'closed':
      return 'La partie n est plus disponible.';
    default:
      return CharacterCreationErrorMessage.MissingJoinableGame;
  }
}
