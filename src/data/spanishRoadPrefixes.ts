export interface SpanishRoadPrefixEntry {
  code: string;
  province: string;
  aliases?: string[];
}

/**
 * Official provincial road prefix codes (matrículas / carreteras provinciales)
 * for all 50 provinces of Spain, matched verbatim to `properties.name` in
 * `public/data/adm1/esp.geojson`.
 */
export const SPANISH_ROAD_PREFIXES: Array<{
  code: string;
  province: string;
  aliases?: string[];
}> = [
  { code: 'A', province: 'Alicante' },
  { code: 'AB', province: 'Albacete' },
  { code: 'AL', province: 'Almería' },
  { code: 'AV', province: 'Ávila' },
  { code: 'B', province: 'Barcelona' },
  { code: 'BA', province: 'Badajoz' },
  { code: 'BI', province: 'Biscay' },
  { code: 'BU', province: 'Burgos' },
  { code: 'C', province: 'A Coruña' },
  { code: 'CA', province: 'Cádiz' },
  { code: 'CC', province: 'Cáceres' },
  { code: 'CO', province: 'Córdoba' },
  { code: 'CR', province: 'Ciudad Real' },
  { code: 'CS', province: 'Castellón' },
  { code: 'CU', province: 'Cuenca' },
  { code: 'GC', province: 'Las Palmas' },
  { code: 'GI', province: 'Girona', aliases: ['GE'] },
  { code: 'GR', province: 'Granada' },
  { code: 'GU', province: 'Guadalajara' },
  { code: 'H', province: 'Huelva' },
  { code: 'HU', province: 'Huesca' },
  { code: 'J', province: 'Jaén' },
  { code: 'L', province: 'Lleida' },
  { code: 'LE', province: 'León' },
  { code: 'LO', province: 'La Rioja' },
  { code: 'LU', province: 'Lugo' },
  { code: 'M', province: 'Community of Madrid' },
  { code: 'MA', province: 'Málaga' },
  { code: 'MU', province: 'Murcia' },
  { code: 'NA', province: 'Navarre' },
  { code: 'O', province: 'Asturias' },
  { code: 'OU', province: 'Ourense', aliases: ['OR'] },
  { code: 'P', province: 'Palencia' },
  { code: 'PM', province: 'Balearic Islands', aliases: ['IB'] },
  { code: 'PO', province: 'Pontevedra' },
  { code: 'S', province: 'Cantabria' },
  { code: 'SA', province: 'Salamanca' },
  { code: 'SE', province: 'Seville' },
  { code: 'SG', province: 'Segovia' },
  { code: 'SO', province: 'Soria' },
  { code: 'SS', province: 'Gipuzkoa' },
  { code: 'T', province: 'Tarragona' },
  { code: 'TE', province: 'Teruel' },
  { code: 'TF', province: 'Santa Cruz de Tenerife' },
  { code: 'TO', province: 'Toledo' },
  { code: 'V', province: 'Valencia' },
  { code: 'VA', province: 'Valladolid' },
  { code: 'VI', province: 'Araba / Álava' },
  { code: 'Z', province: 'Zaragoza' },
  { code: 'ZA', province: 'Zamora' },
];
