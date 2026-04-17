export function buildSocketSelectionCleanupUpdate(playerSocketId: string) {
    return {
        $pull: {
            reservedAvatars: { socketId: playerSocketId },
            characterCreationSocketIds: playerSocketId,
            playerSocketIds: playerSocketId,
            selectedAvatars: { socketId: playerSocketId },
        },
    };
}

export function buildSocketSelectionLookup(playerSocketId: string) {
    const selectedAvatarSocketKey = 'selectedAvatars.socketId';
    const reservedAvatarSocketKey = 'reservedAvatars.socketId';
    return {
        $or: [
            { playerSocketIds: playerSocketId },
            { characterCreationSocketIds: playerSocketId },
            { [selectedAvatarSocketKey]: playerSocketId },
            { [reservedAvatarSocketKey]: playerSocketId },
        ],
    };
}
