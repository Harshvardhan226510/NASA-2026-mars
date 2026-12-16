export const products = {
  ceresrelief: {
    url: 'https://trek.nasa.gov/tiles/Ceres/EQ/Ceres_Dawn_FC_HAMO_ClrShade_DLR_Global_60ppd_Oct2016/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 5,
  },
  mimas: {
    url: 'https://trek.nasa.gov/tiles/Mimas/EQ/MI_170630_DLR_basemap/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 4,
  },
  ceres: {
    url: 'https://trek.nasa.gov/tiles/Ceres/EQ/Ceres_Dawn_FC_DLR_global_59ppd_Feb2016/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 5,
  },
  mercury: {
    url: 'https://trek.nasa.gov/tiles/Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 7,
  },
  enceladus: {
    url: 'https://trek.nasa.gov/tiles/Enceladus/EQ/Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF/1.0.0/default/default028mm/{z}/{y}/{x}.png',
    max: 5,
  },
  tethys: {
    url: 'https://trek.nasa.gov/tiles/Tethys/EQ/Tethys_Cassini_mosaic_global_293m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 4,
  },
  dione: {
    url: 'https://trek.nasa.gov/tiles/Dione/EQ/Dione_Cassini_Voyageglobal_154m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 5,
  },
  rhea: {
    url: 'https://trek.nasa.gov/tiles/Rhea/EQ/RH_120803_DLR_basemap/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 4,
  },
  titan: {
    url: 'https://trek.nasa.gov/tiles/Titan/EQ/Titan_ISS_P19658_Mosaic_Global_4km/1.0.0/default/default028mm/{z}/{y}/{x}.png',
    max: 3,
  },
  iapetus: {
    url: 'https://trek.nasa.gov/tiles/Iapetus/EQ/Iapetus_Cassini_Voyager_mosaic_global_783m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 3,
  },
  vesta: {
    url: 'https://trek.nasa.gov/tiles/Vesta/EQ/VestaHAMOLAMOBlend.eq/1.0.0/default/default028mm/{z}/{y}/{x}.png',
    max: 7,
  },
  mercurycolor: {
    url: 'https://trek.nasa.gov/tiles/Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 7,
  },
  moon: {
    url: 'https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    max: 8,
  },
}
export function tileURL(id, z, x, y) {
  if (
    !Object.hasOwn(products, id) ||
    ![z, x, y].every(Number.isInteger) ||
    z < 0 ||
    z > products[id].max ||
    x < 0 ||
    x >= 2 ** (z + 1) ||
    y < 0 ||
    y >= 2 ** z
  )
    return null
  return products[id].url.replace('{z}', z).replace('{x}', x).replace('{y}', y)
}
