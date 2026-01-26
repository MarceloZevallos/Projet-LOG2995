export class Cell {
    static nextId: number = 0;

    texture: string;
    id: number;
    path: string;
    object: string | null;
    objectPath: string | null = null;

    constructor() {
        this.texture = "terrain";
        this.id = Cell.nextId++;
        this.path = `/assets/tiles/${this.texture}.png`;
    }

    updateTexture(texture: string) {
        this.texture = texture;
        this.path = `/assets/tiles/${this.texture}.png`;
    }

    updateObject(objectName: string) {
        this.object = objectName;
        this.objectPath = `/assets/objects/${objectName}.png`;
    }

    
    resetObject() {
        this.object = null;
        this.objectPath = null;
    }

    resetTile() {
      this.updateTexture("terrain");
    }
}