// Producer location is NOT distillation origin. Never treat a vendor, brand
// or blender as the distiller. Null means check the actual label.
// Iowa subset adapted from Iowa Liquor Products, CC BY 4.0. See also
// https://www.aswdistillery.com/fiddler for variable-proof releases.
type Source = 'NC ABC' | 'Iowa' | 'Producer'
function listing(name: string, producer: string, state: string, type: string,
  size: number | null, proof: number | null, upc: string | null, source: Source, ref: string) {
  const url = source === 'NC ABC' ? 'https://abc2.nc.gov/Pricing/ViewItemDetails/' + ref : ref
  return { name, producer, state, type, size, proof, upc, source, url }
}
export type CraftListing = ReturnType<typeof listing>
const iowa = 'https://catalog.data.gov/dataset/iowa-liquor-products'
export const craftListings = [
  listing('Southern Star Bourbon', 'Southern Distilling Company', 'NC', 'Bourbon', 750, 90, '818237020018', 'NC ABC', '167653'),
  listing('Southern Star Single Barrel', 'Southern Distilling Company', 'NC', 'Whiskey', 750, null, '818237020049', 'NC ABC', '124465'),
  listing('Southern Star Bourbon Cask Strength', 'Southern Distilling Company', 'NC', 'Bourbon', 750, null, '818237020032', 'NC ABC', '162499'),
  listing('Southern Star Paragon Straight Bourbon', 'Southern Distilling Company', 'NC', 'Bourbon', 750, 92, '818237020070', 'NC ABC', '143702'),
  listing('ONW Straight Bourbon 2Y', 'The Old Nick Williams Co.', 'NC', 'Bourbon', 750, 92, '860153000223', 'NC ABC', '156149'),
  listing('ONW Carolina Whiskey', 'The Old Nick Williams Co.', 'NC', 'Whiskey', 750, 92, '860153000209', 'NC ABC', '154348'),
  listing('ONW Straight Bourbon Bottled in Bond', 'The Old Nick Williams Co.', 'NC', 'Bourbon', 750, 100, '860005815814', 'NC ABC', '146902'),
  listing('ONW Straight Bourbon Commemorative', 'The Old Nick Williams Co.', 'NC', 'Bourbon', 750, 90, '860005815821', 'NC ABC', '156625'),
  listing('Rúa American Single Malt Whiskey', 'Great Wagon Road Distilling', 'NC', 'Whiskey', 750, 92, '864888000121', 'NC ABC', '162393'),
  listing('Rúa Gold Label', 'Great Wagon Road Distilling', 'NC', 'Whiskey', 750, 92, '853736007191', 'NC ABC', '145400'),
  listing('Rúa Caledonia Edition', 'Great Wagon Road Distilling', 'NC', 'Whiskey', 750, 92, '853736007290', 'NC ABC', '137579'),
  listing('Rúa Sherry Cask', 'Great Wagon Road Distilling', 'NC', 'Whiskey', 750, null, '853736007061', 'NC ABC', '155349'),
  listing('Oaklore Four Grain Bourbon Whiskey', 'Oaklore Distilling Co', 'NC', 'Bourbon', 750, 92, '860008872272', 'NC ABC', '165221'),
  listing('Oaklore Four Grain Straight Bourbon Whiskey', 'Oaklore Distilling Co', 'NC', 'Bourbon', 750, 93, '860008872210', 'NC ABC', '144177'),
  listing('Oaklore Four Grain Bourbon Honey Cask Finish', 'Oaklore Distilling Co', 'NC', 'Bourbon', 750, 100, '850067663195', 'NC ABC', '178887'),
  listing('Oaklore Four Grain Bourbon Port Cask Finish', 'Oaklore Distilling Co', 'NC', 'Bourbon', 750, 92, '860008872296', 'NC ABC', '173506'),
  listing('Oaklore NC Straight Rye Whiskey', 'Oaklore Distilling Co', 'NC', 'Rye', 750, 92, '860008872265', 'NC ABC', '165036'),
  listing('Oaklore NC Straight Rye Whiskey Single Barrel', 'Oaklore Distilling Co', 'NC', 'Rye', 750, null, '860008872203', 'NC ABC', '144178'),
  listing('Weldon Mills Wheated Straight Bourbon Whiskey', 'Weldon Mills Distillery', 'NC', 'Bourbon', 750, 118, '850047923028', 'NC ABC', '171727'),
  listing('Weldon Mills Select Bourbon Whiskey', 'Weldon Mills Distillery', 'NC', 'Bourbon', 750, 94, '850017104099', 'NC ABC', '155062'),
  listing('Weldon Mills The All Malt Bourbon Whiskey', 'Weldon Mills Distillery', 'NC', 'Bourbon', 750, 109, '850017104112', 'NC ABC', '140041'),
  listing('Olde Raleigh Whiskey Society Bourbon', 'Olde Raleigh Distillery', 'NC', 'Bourbon', 750, 93, '860006429911', 'NC ABC', '180135'),
  listing('Olde Raleigh Barrel Proof Bourbon', 'Olde Raleigh Distillery', 'NC', 'Bourbon', 750, null, '860006429959', 'NC ABC', '180139'),
  listing('Olde Raleigh Honey Barreled Bourbon', 'Olde Raleigh Distillery', 'NC', 'Bourbon', 750, 100, '860006429928', 'NC ABC', '150926'),
  listing('Olde Raleigh Cigar Blend Bourbon', 'Olde Raleigh Distillery', 'NC', 'Bourbon', 750, 101, '860006429935', 'NC ABC', '149631'),
  listing('Fiddler Chin Music Toasted', 'ASW Distillery', 'GA', 'Whiskey', 750, 100, '851748007505', 'NC ABC', '156347'),
  listing('ASW Distillery Resurgens Rye', 'ASW Distillery', 'GA', 'Rye', 750, 100, '851748007017', 'Iowa', iowa),
  listing('Fiddler Georgia Heartwood Bourbon', 'ASW Distillery', 'GA', 'Bourbon', 750, null, '851748007109', 'Iowa', iowa),
  listing('Fiddler Soloist Bourbon', 'ASW Distillery', 'GA', 'Bourbon', 750, 100, '851748007178', 'Iowa', iowa),
  listing('Fiddler Toasted Bourbon', 'ASW Distillery', 'GA', 'Bourbon', 750, null, '851748007512', 'Iowa', iowa),
  listing('Fiddler Toasted Rye', 'ASW Distillery', 'GA', 'Rye', 750, null, '851748007529', 'Iowa', iowa),
  listing('Fiddler Wheated Bourbon Whiskey', 'ASW Distillery', 'GA', 'Bourbon', 750, 92, '851748007543', 'Iowa', iowa),
  listing('Fiddler Big Green Egg Bourbon', 'ASW Distillery', 'GA', 'Bourbon', 750, 100, '851748007727', 'Iowa', iowa),
  listing('Fiddler Combine Bourbon Whiskey', 'ASW Distillery', 'GA', 'Bourbon', 750, 112, '851748007734', 'Iowa', iowa),
  listing('Fiddler Steel Plow Rye Whiskey', 'ASW Distillery', 'GA', 'Rye', 750, 112, '851748007741', 'Iowa', iowa),
  listing('Fiddler Chin Music Curveball Blended Bourbon', 'ASW Distillery', 'GA', 'Blended whiskey', 750, 100, '851748007765', 'Iowa', iowa),
  listing('Kings County Distillery Straight Bourbon Whiskey', 'Kings County Distillery', 'NY', 'Bourbon', 750, 90, '853396007180', 'Iowa', iowa),
  listing('Kings County Distillery Peated Bourbon', 'Kings County Distillery', 'NY', 'Bourbon', 750, 90, '853396007197', 'Iowa', iowa),
  listing('Kings County Distillery Straight Empire Rye', 'Kings County Distillery', 'NY', 'Rye', 750, 90, '853396007784', 'Iowa', iowa),
  listing('New Riff Bottled in Bond Bourbon', 'New Riff Distilling', 'KY', 'Bourbon', 750, 100, '856302005218', 'Iowa', iowa),
  listing('New Riff Bottled in Bond Rye', 'New Riff Distilling', 'KY', 'Rye', 750, 100, '856302005225', 'Iowa', iowa),
  listing('New Riff 8yr Bourbon', 'New Riff Distilling', 'KY', 'Bourbon', 750, 100, '856302005546', 'Iowa', iowa),
  listing('Cedar Ridge Bourbon', 'Cedar Ridge Distillery', 'IA', 'Bourbon', 750, 86, '859824001300', 'Iowa', iowa),
  listing('Frey Ranch Straight Rye Whiskey', 'Frey Ranch Distillery', 'NV', 'Rye', 750, 100, '891211002316', 'Iowa', iowa),
  listing('Shortbarrel Rye 101', 'Shortbarrel', 'GA', 'Rye', 750, 101, null, 'Producer', 'https://shortbarrelbourbon.com/products/shortbarrel-bourbon-rye-101-750ml'),
  listing('Shortbarrel Four Grain Bourbon', 'Shortbarrel', 'GA', 'Bourbon', 750, 92, null, 'Producer', 'https://shortbarrelbourbon.com/products/shortbarrel-bourbon-four-grain-750ml'),
  listing('Shortbarrel Toasted Small Batch Bourbon', 'Shortbarrel', 'GA', 'Bourbon', 750, 94, null, 'Producer', 'https://shortbarrelbourbon.com/products/shortbarrel-bourbon-toasted-barrel-kentucky-straight-bourbon-94-proof-750ml'),
  listing('Shortbarrel Summer Solstice', 'Shortbarrel', 'GA', '', null, 100, null, 'Producer', 'https://shortbarrelbourbon.com/collections/limited-releases-1/products/summer-solstice'),
  listing('Shortbarrel Double Oaked Char #10', 'Shortbarrel', 'GA', '', null, 124.6, null, 'Producer', 'https://shortbarrelbourbon.com/products/double-oaked-char-10'),
  listing('Shortbarrel Double Oaked Char #9', 'Shortbarrel', 'GA', '', null, 126.2, null, 'Producer', 'https://shortbarrelbourbon.com/collections/shortbarrel-bourbon/products/double-oaked-char-9'),
  listing('Shortbarrel Cigar Batch IV', 'Shortbarrel', 'GA', '', null, null, null, 'Producer', 'https://shortbarrelbourbon.com/products/shortbarrel-cigar-batch-iv-new'),
  listing('Shortbarrel Bees Knees V – The Honey Pot', 'Shortbarrel', 'GA', '', null, null, null, 'Producer', 'https://shortbarrelbourbon.com/products/shortbarrel-bourbon-bees-knees-5-honey-pot'),
  listing('Shortbarrel Bees Knees VI – Texas Blend', 'Shortbarrel', 'GA', '', null, null, null, 'Producer', 'https://shortbarrelbourbon.com/products/bkvi-tx-blend'),
  listing('Fiddler Unison Bourbon', 'ASW Distillery', 'GA', 'Bourbon', null, 90, null, 'Producer', 'https://www.aswdistillery.com/our-spirits-blog/2024/3/12/fiddler-unison-bourbon'),
]

function words(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bshort barrel\b/g, 'shortbarrel')
    .replace(/\ba s w\b/g, 'asw').replace(/\b4 grain\b/g, 'four grain')
    .replace(/\bheart wood\b/g, 'heartwood').replace(/\bbge\b/g, 'big green egg')
    .replace(/\bold raleigh\b/g, 'olde raleigh').split(' ')
}

const index = craftListings.map(row => ({ row, tokens: words(row.name + ' ' + row.producer) }))
export function searchCraft(query: string) {
  const terms = words(query)
  if (!terms.some(t => t.length >= 3 && !/^(the|bourbon|rye|whiskey|distillery|straight|single|barrel|bond|bottled|grain|four|proof|cask|blend|whisky|toasted|batch|distilling|\d+)$/.test(t))) return []
  return index.filter(({ tokens }) => terms.every(t =>
    tokens.some(token => /\d/.test(t) ? token === t : token.startsWith(t))
  )).map(({ row }) => row)
}
