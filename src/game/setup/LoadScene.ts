import { GLTFParser } from "../../parsers/GLTFParser.ts";

// LOAD MUSHROOM
const mushroomParser = new GLTFParser();
const mushroomContent = await fetch("data/mushroom.gltf").then((r) => r.text());
mushroomParser.setJson(mushroomContent, 'data/');
const mushroomScene = await mushroomParser.parseScene(0);

// LOAD GROUND
const groundParser = new GLTFParser();
const groundContent = await fetch("data/ground.gltf").then((r) => r.text());
groundParser.setJson(groundContent, 'data/');
const groundScene = await groundParser.parseScene(0);