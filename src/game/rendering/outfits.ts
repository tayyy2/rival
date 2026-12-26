import * as THREE from 'three';
import { FighterClass } from '../types';

type TextureSet = 'caustic' | 'rock' | 'moss' | 'bone' | 'filigree' | 'waves' | 'quilt' | 'hammered' | 'linen' | 'wool' | 'brocade' | 'silk' | 'leather' | 'plate' | 'iron' | 'mail' | 'lamellar' | 'scale' | 'straw' | 'hair' | 'feather' | 'polish' | 'knot' | 'ornate' | 'ember' | 'horn';
type FabricName = TextureSet | 'glowing' | 'gem' | 'lacquer' | 'wood' | 'gilt' | 'wrap' | 'magma' | 'crystal';

interface Fabric {
  maps?: TextureSet;
  /** Size in metres of one texture tile; 0 keeps the model's own UV layout. */
  tile: number;
  normal: number;
  roughness: number;
  metalness: number;
  /** Strand cards: the shape comes from an alpha texture. */
  cutout?: boolean;
  /** Light given off, multiplied by the colour map. */
  glow?: number;
}

const FABRICS: Record<FabricName, Fabric> = {
  linen: { tile: 0.28, normal: 0.9, roughness: 1, metalness: 0 },
  wool: { tile: 0.3, normal: 1, roughness: 1, metalness: 0 },
  brocade: { tile: 0.42, normal: 0.9, roughness: 0.85, metalness: 0 },
  silk: { tile: 0.35, normal: 0.7, roughness: 1.35, metalness: 0 },
  leather: { tile: 0.45, normal: 1.1, roughness: 0.85, metalness: 0 },
  plate: { tile: 0, normal: 1, roughness: 1, metalness: 1 },
  iron: { tile: 0.6, normal: 0.8, roughness: 1, metalness: 1 },
  mail: { tile: 0.11, normal: 1, roughness: 1, metalness: 1 },
  lamellar: { tile: 0.24, normal: 1, roughness: 1, metalness: 1 },
  scale: { tile: 0.2, normal: 1, roughness: 1, metalness: 1 },
  straw: { tile: 0.12, normal: 1, roughness: 1, metalness: 0 },
  hair: { tile: 0, normal: 0.8, roughness: 1, metalness: 0, cutout: true },
  feather: { tile: 0, normal: 1, roughness: 1, metalness: 1 },
  polish: { tile: 0.5, normal: 0.45, roughness: 1, metalness: 1 },
  knot: { tile: 1, normal: 1, roughness: 1, metalness: 1 },
  ornate: { tile: 0, normal: 1, roughness: 1, metalness: 1 },
  ember: { tile: 0.16, normal: 1, roughness: 1, metalness: 1, glow: 2.6 },
  glowing: { maps: 'horn', tile: 0.25, normal: 0.2, roughness: 1, metalness: 0, glow: 3 },
  gem: { maps: 'polish', tile: 0.5, normal: 0.1, roughness: 0.3, metalness: 0.2 },
  horn: { tile: 0.25, normal: 0.9, roughness: 1, metalness: 0 },
  filigree: { tile: 0.17, normal: 1.1, roughness: 1, metalness: 1 },
  waves: { tile: 0.3, normal: 0.8, roughness: 1, metalness: 0 },
  quilt: { tile: 0.24, normal: 1, roughness: 1, metalness: 0 },
  hammered: { tile: 0.36, normal: 0.55, roughness: 1, metalness: 1 },
  gilt: { maps: 'iron', tile: 0.6, normal: 0.4, roughness: 0.8, metalness: 1 },
  wrap: { maps: 'linen', tile: 0.16, normal: 1.3, roughness: 1, metalness: 0 },
  bone: { tile: 0.3, normal: 0.8, roughness: 1, metalness: 0 },
  magma: { maps: 'ember', tile: 0.34, normal: 1, roughness: 1, metalness: 0, glow: 2.2 },
  caustic: { tile: 0.36, normal: 0.7, roughness: 1, metalness: 0, glow: 0.8 },
  rock: { tile: 0.4, normal: 1.1, roughness: 1, metalness: 0 },
  moss: { tile: 0.22, normal: 1.2, roughness: 1, metalness: 0 },
  crystal: { maps: 'polish', tile: 0.5, normal: 0.1, roughness: 0.35, metalness: 0, glow: 0.9 },
  lacquer: { maps: 'iron', tile: 0.6, normal: 0.5, roughness: 0.75, metalness: 0.25 },
  wood: { maps: 'leather', tile: 0.45, normal: 0.3, roughness: 0.55, metalness: 0 },
};

/** [fabric, colour for player 1, colour for player 2, brightness, self-lit strength]. Keys are the material names inside the fighter models. */
type Dye = [fabric: FabricName, p1: number, p2: number, gain?: number, glow?: number];

const OUTFITS: Record<FighterClass, Record<string, Dye>> = {
  // Wandering swordsman: torn long coat over a bandaged chest, one great shoulder guard
  ronin: {
    cloth: ['linen', 0x33444f, 0x44322d],
    cloth2: ['wrap', 0xb9ad97, 0xb3a58e],
    cloth3: ['wool', 0x36363a, 0x342e2c],
    lining: ['wool', 0x141518, 0x181314],
    lamellar: ['lamellar', 0x15707a, 0x961d19],
    iron: ['hammered', 0x7d7f86, 0x857a76],
    lacquer: ['lacquer', 0x17181c, 0x1d1213],
    leather: ['leather', 0x3a2a20, 0x36241d],
    wrap: ['wrap', 0x2a2a2e, 0x2e2424],
    sash: ['wrap', 0x147480, 0x9c1f1a],
    wood: ['wood', 0x4a2412, 0x3a1c10],
    straw: ['straw', 0xb79a63, 0xa88c5a],
  },
  // Hoplite: cast bronze, tall horsehair crest, cloak over one shoulder
  warden: {
    bronze: ['polish', 0xd08a4a, 0xc87f42, 1.05],
    goldp: ['polish', 0xf2b85c, 0xeeb052],
    trim: ['knot', 0xeab55a, 0xe6ac50],
    gem: ['gem', 0x1a9ad8, 0xe02030, 1.4],
    leather: ['leather', 0x5b3420, 0x4e2a1a],
    leather2: ['leather', 0x1f5f74, 0x86221a],
    cloth: ['wool', 0x1b5368, 0x7e1a16],
    cape: ['wool', 0x135a78, 0x981a16],
    crest: ['hair', 0x1c86b0, 0xc4241a, 1.2],
  },
  // Giant warlord: bear pelt, horned skull, iron and chains, braided beard and mohawk
  breaker: {
    leather: ['leather', 0x5a3a24, 0x54301f],
    hide: ['wool', 0x5a4028, 0x543923],
    fur: ['hair', 0x8a6440, 0x7e5638, 1.1],
    hair: ['hair', 0x7a3f1c, 0x5c2a14, 1.1],
    iron: ['iron', 0x9a9a9e, 0x9c9490],
    brass: ['polish', 0xc08a40, 0xc08a40],
    bone: ['horn', 0xe2d6ba, 0xdccdb0, 1.1],
    horn: ['horn', 0x6a5644, 0x66503e],
    cloth: ['wool', 0x15596e, 0x8a1a16],
    cloth2: ['wool', 0x3e362e, 0x3a302a],
  },
  // War general: crimson laced armour, horned helmet and war mask, cloth in the player colour
  vanguard: {
    cloth: ['wool', 0x24282e, 0x261e20],
    cloth3: ['linen', 0x1b1c20, 0x1c1718],
    plate: ['lacquer', 0x7e0f12, 0x5a0c0f, 1.1],
    mask: ['lacquer', 0x6e0c10, 0x24090b, 1.1],
    lacquer: ['lacquer', 0x17161a, 0x120e10],
    lace: ['lamellar', 0x167a88, 0xd23a1e],
    gilt: ['gilt', 0xc89c50, 0xc49648],
    horn: ['gilt', 0xf0cf86, 0xf0c47c, 1.1],
    leather: ['leather', 0x2a201c, 0x2a1c1a],
    sash: ['brocade', 0x136e7c, 0xa8141c],
  },
  // Ninja: blackened plates over quilted night cloth, scarf in the player colour
  shinobi: {
    cloth: ['linen', 0x24262c, 0x29242a],
    edgecloth: ['linen', 0x121317, 0x151115],
    quilt: ['quilt', 0x2b2f38, 0x352a30],
    wrap: ['wrap', 0x4a4e58, 0x54474c],
    leather: ['leather', 0x2a2320, 0x2a2020],
    sole: ['leather', 0x15120f, 0x15100f],
    plate: ['hammered', 0x5c626e, 0x665a5e],
    steel: ['hammered', 0xaab0bc, 0xb8acae, 1.2],
    edge: ['gilt', 0xb9c0cc, 0xc4b8ba],
    lacquer: ['lacquer', 0x14161b, 0x1a1214],
    accent: ['lacquer', 0x18a0ac, 0xc8262c, 1.1],
    accentcloth: ['linen', 0x126f7a, 0x8f1820],
    sash: ['wrap', 0x0f7d8a, 0xa3141f],
  },
  // Lion paladin: white and gold full plate, lion pauldrons, fur mantle and crown
  valiant: {
    plate: ['ornate', 0xd4d6dc, 0xd8d2ca, 1.05],
    steel: ['polish', 0xc4c8d0, 0xcac2ba],
    gold: ['polish', 0xc89648, 0xc48e40],
    trim: ['knot', 0xc89a50, 0xc49048],
    gem: ['gem', 0x1a7ae0, 0xe02030, 1.4],
    glove: ['leather', 0x6a5a48, 0x5e4a3c],
    cloth: ['wool', 0x17498f, 0x951a1c],
    cape: ['wool', 0x143f86, 0x8c1218],
    fur: ['hair', 0xf4e6cc, 0xf0e0c4, 1.3],
    hair: ['hair', 0x9a6832, 0x9a6832, 1.15],
  },
  // Blade dancer: layered jade robes, silver and jade shoulder armour, ribbons in the player colour
  kensai: {
    cloth: ['waves', 0xb4dccb, 0xc4d6b8],
    cloth2: ['silk', 0xe2dfd2, 0xe6cfc0],
    sash: ['silk', 0x14677e, 0x98141b],
    silver: ['filigree', 0xd5dcda, 0xdcd8d2, 1.3],
    gilt: ['gilt', 0xe2c078, 0xe2b870, 1.1],
    jade: ['lacquer', 0x2fae84, 0x2fae84, 1.2],
    leather: ['leather', 0x3a3028, 0x3a2a24],
  },
  // Headsman: his face under a deep hood, ragged coat, iron, chains and keys
  executioner: {
    coat: ['wool', 0x23272d, 0x2b2224],
    cloth: ['wool', 0x2c3036, 0x33292a],
    cloth2: ['wool', 0x24262a, 0x282224],
    apron: ['leather', 0x16485a, 0x5e1210],
    leather: ['leather', 0x2a2422, 0x2a211c],
    leather2: ['leather', 0x6a452c, 0x63392a],
    glove: ['leather', 0x2a2422, 0x2a201e],
    iron: ['iron', 0x9ea3aa, 0xa49a94],
    bone: ['horn', 0xd8ccb4, 0xd2c2a8],
  },
  // Travelling monk: half robe, great prayer beads, tattooed arm
  monk: {
    cloth: ['linen', 0x9a4e1c, 0x7a2e1a],
    cloth2: ['wrap', 0xc9bda4, 0xc0b094],
    cloth3: ['linen', 0x2c2a30, 0x2c2426],
    sash: ['wrap', 0x14707e, 0x941a1c],
    leather: ['leather', 0x4a3020, 0x44291c],
    bronze: ['filigree', 0xc88a4a, 0xc07c42, 1.3],
    gilt: ['gilt', 0xd8a050, 0xd09448],
    bead: ['wood', 0x5a1f12, 0x2a1512, 1.1],
    glow: ['linen', 0x1d3038, 0x3a1a18],
  },
  // Knight: dark layered plate over leather, bare head, torn cape
  dragoon: {
    steel: ['polish', 0x8c97a6, 0xa08c88],
    scale: ['scale', 0x2b5a68, 0x6e2420],
    ember: ['leather', 0x33292a, 0x33282a],
    glow: ['gem', 0x1a9ad8, 0xe02030, 1.2],
    glove: ['scale', 0x39424c, 0x4a3a38],
    cape: ['wool', 0x0f5468, 0x7a1418],
  },
  // Shield-maiden: silver and gold plate over mail, fur collar, long braids
  valkyrie: {
    steel: ['polish', 0xb4bac4, 0xbab4ae],
    silver: ['feather', 0xb8bec8, 0xbcb8b2, 1.05],
    gold: ['feather', 0xc89c58, 0xc49650, 1.05],
    goldp: ['polish', 0xc0904a, 0xbc8a44],
    trim: ['knot', 0xf0bc58, 0xf0b450],
    gem: ['gem', 0x1a9ad8, 0xe02030, 1.4],
    cloth: ['wool', 0x123a86, 0x8e1420],
    mail: ['mail', 0xb8c0cc, 0xc0b8b2],
    glove: ['leather', 0x4a3324, 0x40281c],
    fur: ['hair', 0xf6f0e4, 0xf4eadc, 1.25],
    hair: ['hair', 0xe2b768, 0xe0b060],
  },
  // Prize fighter: bare chest, bronze gauntlets and a scarf in the player colour
  asura: {
    cloth: ['linen', 0x26262c, 0x2a2022],
    cloth2: ['wool', 0x4a2c26, 0x34191a],
    sash: ['silk', 0x0f7484, 0xa8141c],
    leather: ['leather', 0x2c201a, 0x2a1a18],
    plate: ['hammered', 0x5a4a3c, 0x54403a],
    bronze: ['filigree', 0xa07444, 0x9a6c40, 1.1],
    gilt: ['gilt', 0xa88050, 0xa87c4c],
    glow: ['gem', 0x1a9ad8, 0xe02030, 1.2],
    bead: ['wood', 0x4a1a12, 0x2a1210, 1.1],
  },
  // Scythe man: torn black robes and a deep hood
  reaper: {
    cloth: ['linen', 0x24252b, 0x272226],
    cloth2: ['wool', 0x3a3d46, 0x41353a],
    wrap: ['wrap', 0x1b1c21, 0x1e191c],
    sash: ['linen', 0x0f6a7a, 0x98121a],
    leather: ['leather', 0x1c1a1b, 0x1e1819],
    iron: ['hammered', 0x6a6e78, 0x74686a],
    shirt: ['linen', 0x1c1c20, 0x201a1c],
  },
  // Raider: grey fur cloak, dark mail and bronze, war paint and cloak in the player colour
  berserker: {
    cloth: ['wool', 0x3a322c, 0x382c28],
    sash: ['wool', 0x0f7484, 0x9c161c, 1.1],
    hide: ['wool', 0x8c8986, 0x8c8582],
    leather: ['leather', 0x4a3222, 0x46291c],
    mail: ['mail', 0x868b94, 0x8c8686],
    bronze: ['filigree', 0xc49250, 0xbe8248, 1.2],
    bone: ['bone', 0xdccfb0, 0xd8c6a6, 1.1],
    paint: ['linen', 0x1a6a80, 0x9a1a1c],
    glow: ['gem', 0x1a9ad8, 0xe02030, 1.2],
  },
  // Tomb guard: striped headcloth, gold and lapis, white pleats, front panel and cape in the player colour
  anubis: {
    cloth: ['linen', 0xe2d8c2, 0xdccdb4, 1.1],
    sash: ['silk', 0x0f7c8e, 0xa8141c, 1.1],
    leather: ['leather', 0x3a2a20, 0x38261e],
    scale: ['scale', 0x8a6236, 0x845432, 1.1],
    gilt: ['gilt', 0xc0965a, 0xbc9054],
    bronze: ['filigree', 0xa87848, 0xa07040, 1.1],
    lapis: ['lacquer', 0x16307e, 0x1c2a6c, 1.2],
    glow: ['gem', 0x18a0a8, 0xc83028, 1.2],
  },
  // Sailor of the coast guard: scale collar over a long coat; coat, cape and shin bands in the player colour
  poseidon: {
    water: ['waves', 0x1c3450, 0x4a1418, 1.1],
    foam: ['linen', 0xd8d2c0, 0xd8ccb8],
    scale: ['scale', 0x5a7680, 0x6e6862, 1.2],
    pearl: ['hammered', 0xb8d4d8, 0xb8d4d8, 1.2],
    gilt: ['gilt', 0xe8c070, 0xe8b050, 1.1],
    cloth: ['linen', 0x142c3a, 0x1c2830],
    sash: ['wool', 0x1a4590, 0x9c161c, 1.1],
    leather: ['leather', 0x2a2a2c, 0x2e2624],
    glow: ['gem', 0x1a9ad8, 0xe02030, 1.2],
  },
  // Blacksmith: leather vest and long coat; coat and belt in the player colour
  surtr: {
    flame: ['leather', 0x5a4636, 0x5a4636],
    magma: ['leather', 0x2c2420, 0x2c2220],
    coat: ['leather', 0x184a80, 0x8a1618, 1.2],
    vest: ['leather', 0x2a2422, 0x2a2220, 1.1],
    cloth: ['wool', 0x26242a, 0x2a2224],
    leather: ['leather', 0x4a3022, 0x4a2e20],
    iron: ['hammered', 0x5a5658, 0x5a5250, 1.1],
    sash: ['wool', 0x1488b4, 0xb8161e, 1.25],
  },
  // Drummer: open jacket and iron cuffs; hood, side panels and sash in the player colour
  raijin: {
    jacket: ['wool', 0x2a2438, 0x2c2230, 1.1],
    cloth: ['linen', 0x24222e, 0x282028, 1.1],
    sash: ['wool', 0x0f86b0, 0xb8141c, 1.25],
    leather: ['leather', 0x2a2426, 0x2c2222],
    iron: ['hammered', 0x6a6880, 0x74687a, 1.1],
    gilt: ['gilt', 0xf0c050, 0xf0c050, 1.15],
    glow: ['gilt', 0xc89a48, 0xc89a48],
  },
  // Dancer: pale layered silk; scarf, ribbons and trim in the player colour
  fujin: {
    robe: ['silk', 0xe4eee8, 0xeee8e2, 1.05],
    mint: ['silk', 0x6fc8a8, 0x6fc8a8, 1.05],
    cloth: ['quilt', 0x26403e, 0x2c3a3a, 1.1],
    sash: ['silk', 0x0f7cb4, 0xc01820, 1.2],
    leather: ['leather', 0x3a3434, 0x3c3232],
    silver: ['filigree', 0xc8d2d4, 0xd2d0ce, 1.2],
    gilt: ['gilt', 0xd8c890, 0xd8c890, 1.1],
    glow: ['gem', 0x1a9a78, 0x1a9a78, 1.1],
  },
  // Quarryman: heavy tunic, leather cuffs and boots; collar, front and back cloth in the player colour
  gaia: {
    crystal: ['wood', 0x6a4a2c, 0x6a4a2c],
    amber: ['bone', 0xd8ccb0, 0xd8ccb0],
    tunic: ['wool', 0x6a5238, 0x5e4a38, 1.1],
    cloth: ['wool', 0x3a322a, 0x382e28],
    sash: ['wool', 0x0f7c98, 0xa8141c, 1.2],
    leather: ['leather', 0x4a3424, 0x4a3024],
    gilt: ['gilt', 0xc89a50, 0xc89a50, 1.1],
  },
  // Thai sword dancer: silk breeches tied at the knee, inked back and arm, waist cloth in the player colour
  krabi: {
    cloth3: ['silk', 0x8a1c22, 0x23305e],
    cloth2: ['wrap', 0xcfc4ac, 0xcfc4ac],
    bronze: ['filigree', 0xb8864a, 0xb8864a, 1.1],
    gilt: ['gilt', 0xc89a50, 0xc89a50],
    leather: ['leather', 0x3a2418, 0x3a2418],
    sash: ['silk', 0x12708a, 0xb01c22, 1.1],
    panel: ['silk', 0x12708a, 0xb01c22, 1.1],
    glow: ['linen', 0x1c2428, 0x1c2428],
  },
  // Thai boxer: silk shorts in the player colour, rope-bound hands, headband and armbands
  nakmuay: {
    shorts: ['silk', 0x145a8c, 0xa81a1e, 1.1],
    trim: ['silk', 0xd8b060, 0xd8b060],
    rope: ['wrap', 0xd8cdb4, 0xd8cdb4],
    anklet: ['wrap', 0x1c1c20, 0x1c1c20],
    sash: ['silk', 0xd8b060, 0xd8b060],
  },
  // Duellist: quilted jacket, white collar, tall boots, cape over the back in the player colour
  fencer: {
    jacket: ['quilt', 0x24303c, 0x40201f],
    breeches: ['wool', 0x26221f, 0x26201e],
    glove: ['leather', 0x4a3324, 0x40281c],
    boots: ['leather', 0x2a1e18, 0x2a1e18],
    goldp: ['polish', 0xb08a48, 0xb08a48],
    trim: ['leather', 0x2a1e18, 0x2a1e18],
    cape: ['wool', 0x17506e, 0x7e1a1e],
    collar: ['linen', 0xe0dac8, 0xe0dac8],
    skirt: ['quilt', 0x24303c, 0x40201f],
    hair: ['hair', 0x5a3620, 0x5a3620],
  },
  // Pirate captain: long leather coat over a linen shirt, waist sash and bandana in the player colour
  corsair: {
    cloth: ['linen', 0xcfc6b2, 0xcfc6b2],
    robe: ['leather', 0x1f3a4c, 0x5a1c1a, 1.1],
    leather: ['leather', 0x33231a, 0x33231a],
    sash: ['silk', 0x1788a0, 0xc4242a],
    gilt: ['gilt', 0xc89a50, 0xc89a50],
    bandana: ['linen', 0x1788a0, 0xc4242a],
  },
  // Gladiator: bare chest, plated sword arm, bronze greaves, kilt in the player colour
  gladiator: {
    cloth: ['wool', 0x1c5a78, 0x8e1a18],
    strap: ['leather', 0x4a2e1c, 0x4a2e1c],
    leather: ['leather', 0x5a3822, 0x5a3822],
    bronze: ['hammered', 0xb08048, 0xb08048, 1.1],
    iron: ['hammered', 0x8a8a90, 0x8a8a90],
  },
  // Aztec warrior: quilted cotton armour, feather cloak, loincloth and headband in the player colour
  jaguar: {
    leather: ['leather', 0x5a3c26, 0x5a3c26],
    cloth3: ['linen', 0xc8bca4, 0xc8bca4],
    quilt: ['quilt', 0xd2c6aa, 0xd2c6aa],
    cape: ['wool', 0x146a80, 0xa02420],
    feather: ['linen', 0x1e6a4a, 0x1e6a4a],
    feather2: ['linen', 0xc8bca0, 0xc8bca0],
    panel: ['linen', 0x146a80, 0xa02420],
    belt: ['leather', 0x4a2e1c, 0x4a2e1c],
    fur: ['wool', 0xb08850, 0xb08850],
    collar: ['bone', 0x6a9a84, 0x6a9a84],
  },
  // Zulu warrior: hide kilt with tails, white fur on the calves, beads, armbands in the player colour
  impi: {
    hide: ['wool', 0x6a4a30, 0x6a4a30],
    strap: ['wool', 0xb8a284, 0xb8a284],
    fur: ['wool', 0xe0d8c8, 0xe0d8c8],
    belt: ['leather', 0x3a2418, 0x3a2418],
    bead: ['bone', 0xd8d0bc, 0xd8d0bc],
    band: ['wool', 0xb08850, 0xb08850],
    sash: ['wool', 0x1788a0, 0xc4242a],
    wrap: ['wrap', 0xb8a284, 0xb8a284],
  },
  // Crusader: plain steel plate and closed helmet, pale tabard, cape in the player colour
  crusader: {
    plate: ['ornate', 0x9a9ea6, 0x9a9896],
    glove: ['leather', 0x3a2a20, 0x3a2a20],
    steel: ['polish', 0x9a9ea6, 0x9a9896],
    gold: ['polish', 0x7a6a50, 0x7a6a50],
    trim: ['leather', 0x3a2a20, 0x3a2a20],
    cloth: ['wool', 0xd2ccbc, 0xd2ccbc],
    cape: ['wool', 0x174a72, 0x8a181c],
    helm: ['hammered', 0x8c9098, 0x8c8e92],
  },
  // Okinawan karate woman: short indigo jacket, pale trousers, sash in the player colour
  ryukyu: {
    gi: ['linen', 0x1c2c48, 0x501c20],
    shirt: ['linen', 0xd8d2c2, 0xd8d2c2],
    pants: ['linen', 0xd0c8b6, 0xd0c8b6],
    leather: ['linen', 0x2a2622, 0x2a2622],
    sash: ['silk', 0x1788a0, 0xc4242a],
    gilt: ['gilt', 0xc89a50, 0xc89a50],
  },
  // Rajput warrior: saffron coat, steel arm and shin plates, turban in the player colour
  rajput: {
    cloth: ['linen', 0xd8d0bc, 0xd8d0bc],
    leather: ['leather', 0x5a3822, 0x5a3822],
    sash: ['silk', 0xd8a040, 0xd8a040],
    gilt: ['gilt', 0xc89a50, 0xc89a50],
    pearl: ['hammered', 0x9a9ea4, 0x9a9ea4],
    foam: ['silk', 0xa82028, 0xa82028],
    turban: ['silk', 0x146a8c, 0xb01c22],
  },
  // Whip sword dancer: plum vest over cream trousers, rose wrap, long sash and scarves in the player colour
  kalari: {
    robe: ['silk', 0x5a2c48, 0x5a2c48, 1.05],
    cloth: ['brocade', 0xe8d8c8, 0xe8d8c8],
    pants: ['linen', 0xe6dccb, 0xe6dccb],
    wrap: ['silk', 0x9c3a34, 0x9c3a34, 1.05],
    anklet: ['wrap', 0xd8ccb8, 0xd8ccb8],
    sash: ['silk', 0x1688a4, 0xc4242a, 1.1],
    leather: ['leather', 0x4a3028, 0x4a3028],
    gilt: ['gilt', 0xd0a45c, 0xd0a45c],
    hair: ['hair', 0x5e2a20, 0x5e2a20, 1.05],
  },
  // Fire boxer, the one fighter with a power: scorched arms, glowing wraps, open black jacket
  blaze: {
    jacket: ['leather', 0x242022, 0x261f1f],
    cloth: ['wool', 0x1e1c20, 0x211c1c],
    leather: ['leather', 0x2a1c16, 0x2a1a16],
    sash: ['wool', 0x1a6e90, 0xa82018, 1.1],
    wrap: ['wrap', 0x4a3c34, 0x4a3a34],
    flame: ['silk', 0xff5a10, 0xff5a10, 1, 1.7],
  },
};

const ROOT = `${import.meta.env?.BASE_URL ?? '/'}assets/outfits/`;
const textureCache = new Map<string, THREE.Texture>();
const textureLoads = new Map<string, Promise<unknown>>();

const mapKey = (fabric: FabricName, kind: string) => `${FABRICS[fabric].maps ?? fabric}_${kind}`;

/** Decodes away from the main thread, already turned the right way up: fitted atlases use the model's own glTF UVs. */
async function loadPicture(t: THREE.Texture, url: string, flip: boolean): Promise<void> {
  t.flipY = false;
  try {
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${file.status}`);
    t.image = await createImageBitmap(await file.blob(), {
      imageOrientation: flip ? 'flipY' : 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    t.needsUpdate = true;
  } catch (e) {
    console.warn(`Texture ${url} failed to load`, e);
  }
}

function texture(fabric: FabricName, kind: 'diff' | 'nor' | 'arm' | 'alpha'): THREE.Texture {
  const key = mapKey(fabric, kind);
  let t = textureCache.get(key);
  if (!t) {
    const { tile } = FABRICS[fabric];
    t = new THREE.Texture();
    textureLoads.set(key, loadPicture(t, `${ROOT}${key}.jpg`, tile > 0));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    if (tile > 0) t.repeat.setScalar(1 / tile); // Garment UVs are in metres
    textureCache.set(key, t);
  }
  return t;
}

/** Resolves when every texture of the outfit is ready, so clothes never appear untextured. */
export async function loadOutfit(cls: FighterClass): Promise<void> {
  const pending: (Promise<unknown> | undefined)[] = [];
  for (const [fabric] of Object.values(OUTFITS[cls])) {
    for (const kind of FABRICS[fabric].cutout ? (['diff', 'nor', 'arm', 'alpha'] as const) : (['diff', 'nor', 'arm'] as const)) {
      texture(fabric, kind);
      pending.push(textureLoads.get(mapKey(fabric, kind)));
    }
  }
  await Promise.all(pending);
}

/** Material for one garment of a class, or null when the name belongs to the scanned body. */
export function createOutfitMaterial(cls: FighterClass, name: string, slot: 0 | 1): THREE.MeshStandardMaterial | null {
  const dye = OUTFITS[cls][name];
  if (!dye) return null;
  const fabric = FABRICS[dye[0]];
  const arm = texture(dye[0], 'arm');
  const material = new THREE.MeshStandardMaterial({
    name,
    color: dye[slot + 1],
    map: texture(dye[0], 'diff'),
    normalMap: texture(dye[0], 'nor'),
    normalScale: new THREE.Vector2(fabric.normal, fabric.normal),
    roughnessMap: arm,
    metalnessMap: arm,
    roughness: fabric.roughness,
    metalness: fabric.metalness,
    vertexColors: true, // Baked ambient occlusion
    side: THREE.DoubleSide,
  });
  material.color.multiplyScalar(dye[3] ?? 1);
  if (fabric.cutout) {
    material.alphaMap = texture(dye[0], 'alpha');
    material.alphaTest = 0.35;
    material.alphaToCoverage = true; // Multisampled strand edges
  }
  if (fabric.glow) {
    // Kept apart from `emissive`, which the hit flash overwrites
    const glow = fabric.glow.toFixed(2);
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${glow};`
      );
    };
    material.customProgramCacheKey = () => `glow${glow}`;
  }
  const selfLit = dye[4];
  if (selfLit) {
    // Added in the shader, because `emissive` belongs to the hit flash
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuse * ${selfLit.toFixed(2)};`
      );
    };
    material.customProgramCacheKey = () => `dyeglow${selfLit}`;
  }
  return material;
}
