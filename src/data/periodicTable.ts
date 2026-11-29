export type ElementCategory =
  | 'alkali-metal'
  | 'alkaline-earth'
  | 'transition-metal'
  | 'post-transition'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble-gas'
  | 'lanthanide'
  | 'actinide';

export interface PeriodicElement {
  number: number;
  symbol: string;
  name: string;
  row: number; // 1..7 main table, 9 lanthanides, 10 actinides
  col: number; // 1..18
  category: ElementCategory;
  /** Standard melting point in Kelvin (null if unknown/predicted only) */
  meltingPointK: number | null;
  /** Standard boiling point in Kelvin (null if unknown/predicted only) */
  boilingPointK: number | null;
}

export const CATEGORY_COLORS: Record<ElementCategory, string> = {
  'alkali-metal': '#ef4444',
  'alkaline-earth': '#f97316',
  'transition-metal': '#eab308',
  'post-transition': '#22c55e',
  metalloid: '#14b8a6',
  nonmetal: '#3b82f6',
  halogen: '#6366f1',
  'noble-gas': '#a855f7',
  lanthanide: '#ec4899',
  actinide: '#f43f5e',
};

// [number, symbol, name, row, col, category, mpK, bpK]
const RAW_ELEMENTS: Array<
  [number, string, string, number, number, ElementCategory, number | null, number | null]
> = [
  [1, 'H', 'Hydrogen', 1, 1, 'nonmetal', 14.01, 20.28],
  [2, 'He', 'Helium', 1, 18, 'noble-gas', 0.95, 4.22],
  [3, 'Li', 'Lithium', 2, 1, 'alkali-metal', 453.69, 1615],
  [4, 'Be', 'Beryllium', 2, 2, 'alkaline-earth', 1560, 2742],
  [5, 'B', 'Boron', 2, 13, 'metalloid', 2349, 4200],
  [6, 'C', 'Carbon', 2, 14, 'nonmetal', 3823, 4098],
  [7, 'N', 'Nitrogen', 2, 15, 'nonmetal', 63.15, 77.36],
  [8, 'O', 'Oxygen', 2, 16, 'nonmetal', 54.36, 90.2],
  [9, 'F', 'Fluorine', 2, 17, 'halogen', 53.53, 85.03],
  [10, 'Ne', 'Neon', 2, 18, 'noble-gas', 24.56, 27.07],
  [11, 'Na', 'Sodium', 3, 1, 'alkali-metal', 370.87, 1156],
  [12, 'Mg', 'Magnesium', 3, 2, 'alkaline-earth', 923, 1363],
  [13, 'Al', 'Aluminium', 3, 13, 'post-transition', 933.47, 2792],
  [14, 'Si', 'Silicon', 3, 14, 'metalloid', 1687, 3538],
  [15, 'P', 'Phosphorus', 3, 15, 'nonmetal', 317.3, 553.65],
  [16, 'S', 'Sulfur', 3, 16, 'nonmetal', 388.36, 717.87],
  [17, 'Cl', 'Chlorine', 3, 17, 'halogen', 171.6, 239.11],
  [18, 'Ar', 'Argon', 3, 18, 'noble-gas', 83.8, 87.3],
  [19, 'K', 'Potassium', 4, 1, 'alkali-metal', 336.53, 1032],
  [20, 'Ca', 'Calcium', 4, 2, 'alkaline-earth', 1115, 1757],
  [21, 'Sc', 'Scandium', 4, 3, 'transition-metal', 1814, 3109],
  [22, 'Ti', 'Titanium', 4, 4, 'transition-metal', 1941, 3560],
  [23, 'V', 'Vanadium', 4, 5, 'transition-metal', 2183, 3680],
  [24, 'Cr', 'Chromium', 4, 6, 'transition-metal', 2180, 2944],
  [25, 'Mn', 'Manganese', 4, 7, 'transition-metal', 1519, 2334],
  [26, 'Fe', 'Iron', 4, 8, 'transition-metal', 1811, 3134],
  [27, 'Co', 'Cobalt', 4, 9, 'transition-metal', 1768, 3200],
  [28, 'Ni', 'Nickel', 4, 10, 'transition-metal', 1728, 3186],
  [29, 'Cu', 'Copper', 4, 11, 'transition-metal', 1357.77, 2835],
  [30, 'Zn', 'Zinc', 4, 12, 'transition-metal', 692.68, 1180],
  [31, 'Ga', 'Gallium', 4, 13, 'post-transition', 302.91, 2477],
  [32, 'Ge', 'Germanium', 4, 14, 'metalloid', 1211.4, 3106],
  [33, 'As', 'Arsenic', 4, 15, 'metalloid', 1090, 887],
  [34, 'Se', 'Selenium', 4, 16, 'nonmetal', 494, 958],
  [35, 'Br', 'Bromine', 4, 17, 'halogen', 265.8, 332],
  [36, 'Kr', 'Krypton', 4, 18, 'noble-gas', 115.79, 119.93],
  [37, 'Rb', 'Rubidium', 5, 1, 'alkali-metal', 312.46, 961],
  [38, 'Sr', 'Strontium', 5, 2, 'alkaline-earth', 1050, 1655],
  [39, 'Y', 'Yttrium', 5, 3, 'transition-metal', 1799, 3609],
  [40, 'Zr', 'Zirconium', 5, 4, 'transition-metal', 2128, 4682],
  [41, 'Nb', 'Niobium', 5, 5, 'transition-metal', 2750, 5017],
  [42, 'Mo', 'Molybdenum', 5, 6, 'transition-metal', 2896, 4912],
  [43, 'Tc', 'Technetium', 5, 7, 'transition-metal', 2430, 4538],
  [44, 'Ru', 'Ruthenium', 5, 8, 'transition-metal', 2607, 4423],
  [45, 'Rh', 'Rhodium', 5, 9, 'transition-metal', 2237, 3968],
  [46, 'Pd', 'Palladium', 5, 10, 'transition-metal', 1828.05, 3236],
  [47, 'Ag', 'Silver', 5, 11, 'transition-metal', 1234.93, 2435],
  [48, 'Cd', 'Cadmium', 5, 12, 'transition-metal', 594.22, 1040],
  [49, 'In', 'Indium', 5, 13, 'post-transition', 429.75, 2345],
  [50, 'Sn', 'Tin', 5, 14, 'post-transition', 505.08, 2875],
  [51, 'Sb', 'Antimony', 5, 15, 'metalloid', 903.78, 1860],
  [52, 'Te', 'Tellurium', 5, 16, 'metalloid', 722.66, 1261],
  [53, 'I', 'Iodine', 5, 17, 'halogen', 386.85, 457.4],
  [54, 'Xe', 'Xenon', 5, 18, 'noble-gas', 161.4, 165.03],
  [55, 'Cs', 'Cesium', 6, 1, 'alkali-metal', 301.59, 944],
  [56, 'Ba', 'Barium', 6, 2, 'alkaline-earth', 1000, 2170],
  [57, 'La', 'Lanthanum', 9, 4, 'lanthanide', 1193, 3737],
  [58, 'Ce', 'Cerium', 9, 5, 'lanthanide', 1068, 3716],
  [59, 'Pr', 'Praseodymium', 9, 6, 'lanthanide', 1208, 3793],
  [60, 'Nd', 'Neodymium', 9, 7, 'lanthanide', 1297, 3347],
  [61, 'Pm', 'Promethium', 9, 8, 'lanthanide', 1315, 3273],
  [62, 'Sm', 'Samarium', 9, 9, 'lanthanide', 1345, 2067],
  [63, 'Eu', 'Europium', 9, 10, 'lanthanide', 1099, 1802],
  [64, 'Gd', 'Gadolinium', 9, 11, 'lanthanide', 1585, 3546],
  [65, 'Tb', 'Terbium', 9, 12, 'lanthanide', 1629, 3503],
  [66, 'Dy', 'Dysprosium', 9, 13, 'lanthanide', 1680, 2840],
  [67, 'Ho', 'Holmium', 9, 14, 'lanthanide', 1734, 2993],
  [68, 'Er', 'Erbium', 9, 15, 'lanthanide', 1802, 3141],
  [69, 'Tm', 'Thulium', 9, 16, 'lanthanide', 1818, 2223],
  [70, 'Yb', 'Ytterbium', 9, 17, 'lanthanide', 1097, 1469],
  [71, 'Lu', 'Lutetium', 9, 18, 'lanthanide', 1925, 3675],
  [72, 'Hf', 'Hafnium', 6, 4, 'transition-metal', 2506, 4876],
  [73, 'Ta', 'Tantalum', 6, 5, 'transition-metal', 3290, 5731],
  [74, 'W', 'Tungsten', 6, 6, 'transition-metal', 3695, 5828],
  [75, 'Re', 'Rhenium', 6, 7, 'transition-metal', 3459, 5869],
  [76, 'Os', 'Osmium', 6, 8, 'transition-metal', 3306, 5285],
  [77, 'Ir', 'Iridium', 6, 9, 'transition-metal', 2719, 4701],
  [78, 'Pt', 'Platinum', 6, 10, 'transition-metal', 2041.4, 4098],
  [79, 'Au', 'Gold', 6, 11, 'transition-metal', 1337.33, 3129],
  [80, 'Hg', 'Mercury', 6, 12, 'transition-metal', 234.32, 629.88],
  [81, 'Tl', 'Thallium', 6, 13, 'post-transition', 577, 1746],
  [82, 'Pb', 'Lead', 6, 14, 'post-transition', 600.61, 2022],
  [83, 'Bi', 'Bismuth', 6, 15, 'post-transition', 544.7, 1837],
  [84, 'Po', 'Polonium', 6, 16, 'post-transition', 527, 1235],
  [85, 'At', 'Astatine', 6, 17, 'halogen', 575, 610],
  [86, 'Rn', 'Radon', 6, 18, 'noble-gas', 202, 211.3],
  [87, 'Fr', 'Francium', 7, 1, 'alkali-metal', 300, 950],
  [88, 'Ra', 'Radium', 7, 2, 'alkaline-earth', 973, 2010],
  [89, 'Ac', 'Actinium', 10, 4, 'actinide', 1323, 3471],
  [90, 'Th', 'Thorium', 10, 5, 'actinide', 2023, 5061],
  [91, 'Pa', 'Protactinium', 10, 6, 'actinide', 1841, 4300],
  [92, 'U', 'Uranium', 10, 7, 'actinide', 1405.3, 4404],
  [93, 'Np', 'Neptunium', 10, 8, 'actinide', 917, 4273],
  [94, 'Pu', 'Plutonium', 10, 9, 'actinide', 912.5, 3501],
  [95, 'Am', 'Americium', 10, 10, 'actinide', 1449, 2880],
  [96, 'Cm', 'Curium', 10, 11, 'actinide', 1613, 3383],
  [97, 'Bk', 'Berkelium', 10, 12, 'actinide', 1259, 2900],
  [98, 'Cf', 'Californium', 10, 13, 'actinide', 1173, 1743],
  [99, 'Es', 'Einsteinium', 10, 14, 'actinide', 1133, 1269],
  [100, 'Fm', 'Fermium', 10, 15, 'actinide', 1800, null],
  [101, 'Md', 'Mendelevium', 10, 16, 'actinide', 1100, null],
  [102, 'No', 'Nobelium', 10, 17, 'actinide', 1100, null],
  [103, 'Lr', 'Lawrencium', 10, 18, 'actinide', 1900, null],
  [104, 'Rf', 'Rutherfordium', 7, 4, 'transition-metal', 2400, 5800],
  [105, 'Db', 'Dubnium', 7, 5, 'transition-metal', null, null],
  [106, 'Sg', 'Seaborgium', 7, 6, 'transition-metal', null, null],
  [107, 'Bh', 'Bohrium', 7, 7, 'transition-metal', null, null],
  [108, 'Hs', 'Hassium', 7, 8, 'transition-metal', null, null],
  [109, 'Mt', 'Meitnerium', 7, 9, 'transition-metal', null, null],
  [110, 'Ds', 'Darmstadtium', 7, 10, 'transition-metal', null, null],
  [111, 'Rg', 'Roentgenium', 7, 11, 'transition-metal', null, null],
  [112, 'Cn', 'Copernicium', 7, 12, 'transition-metal', null, 340],
  [113, 'Nh', 'Nihonium', 7, 13, 'post-transition', 700, 1430],
  [114, 'Fl', 'Flerovium', 7, 14, 'post-transition', 200, 380],
  [115, 'Mc', 'Moscovium', 7, 15, 'post-transition', 670, 1400],
  [116, 'Lv', 'Livermorium', 7, 16, 'post-transition', 709, 1085],
  [117, 'Ts', 'Tennessine', 7, 17, 'halogen', 723, 883],
  [118, 'Og', 'Oganesson', 7, 18, 'noble-gas', 325, 450],
];

export const PERIODIC_ELEMENTS: PeriodicElement[] = RAW_ELEMENTS.map(
  ([number, symbol, name, row, col, category, meltingPointK, boilingPointK]) => ({
    number,
    symbol,
    name,
    row,
    col,
    category,
    meltingPointK,
    boilingPointK,
  })
);

export const ELEMENT_NAME_ALIASES: Record<string, string[]> = {
  Aluminium: ['aluminum'],
  Sulfur: ['sulphur'],
  Cesium: ['caesium'],
};
