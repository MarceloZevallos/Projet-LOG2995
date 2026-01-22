export class Cell {
    static nextId: number = 0;

    texture: string;
    id: number;
    
    constructor() {
        this.texture = "terrain";
        this.id = Cell.nextId++;
    }
}