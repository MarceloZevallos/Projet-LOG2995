export class SelectorItem {
    path: string;
    name: string;
    description: string;
    isActive: boolean;

    constructor(path: string, name: string, description: string) {
        this.path = path;
        this.name = name;
        this.description = description;
        this.isActive = false;
    }
}

export const tiles: SelectorItem[] = [
    // new SelectorItem("../../../assets/tiles/terrain.png", "Terrain", "Tuile de base"),
    new SelectorItem("../../../assets/tiles/wall.png", "Mur", "Bloque le chemin"),
    new SelectorItem("../../../assets/tiles/water.png", "Eau", "Ralentit le déplacement"),
    new SelectorItem("../../../assets/tiles/ice.png", "Glace", "Permet de se déplacer sans coût"),
];
