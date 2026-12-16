export const REGIONAL_IMAGERY={
 'jezero-ctx':{product:'JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0',bounds:[77.1605,18.2110,77.6992,18.7212],min:9,max:13,metres:6,name:'Jezero CTX'},
 'jezero-hirise':{product:'JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first_dd',bounds:[77.2229,18.3068,77.5840,18.6693],min:11,max:17,metres:.25,name:'Jezero HiRISE'},
 'gale-hirise':{product:'curiosity_hirise_mosaic',bounds:[137.1225,-4.9255,137.7298,-4.2490],min:10,max:16,metres:.25,name:'Gale HiRISE'},
 'insight-hirise':{product:'ESP_058005_1845_RED_spline_rect',bounds:[135.5687727, 4.3304903, 135.6963018, 4.6680121],min:10,max:17,metres:.25,name:'InSight HiRISE'},
 'opportunity-hirise':{product:'opportunity_hirise_mosaic',bounds:[-5.5964391, -2.7513281, -4.9954112, -1.8994384],min:10,max:17,metres:.25,name:'Opportunity HiRISE'},
 'columbia-hirise':{product:'spirit_hirise_mosaic',bounds:[175.4278511, -14.6925026, 175.5858031, -14.5357546],min:10,max:17,metres:.25,name:'Columbia Hills HiRISE'},
 'phoenix-hirise':{product:'phoenix_hirise_mosaic',bounds:[-125.8898226, 68.165978, -125.6607922, 68.2499439],min:10,max:16,metres:.25,name:'Phoenix HiRISE'},
 'sojourner-hirise':{product:'sojourner_hirise_mosaic',bounds:[-33.2879718, 19.0227898, -33.208734, 19.1598471],min:10,max:16,metres:.25,name:'Sojourner HiRISE'},
 'candor-hirise':{product:'PSP_001918_1735_RED_A_01_ORTHO_longlat',bounds:[-76.9823817, -6.5613214, -76.8732883, -6.3775787],min:10,max:16,metres:.25,name:'Southwest Candor Chasma HiRISE'},
 'viking1-hirise':{product:'PSP_001521_2025_RED',bounds:[-48.0315109, 22.0911996, -47.8627669, 22.4608596],min:10,max:17,metres:.25,name:'Viking 1 HiRISE'},
 'viking2-hirise':{product:'PSP_001501_2280_RED',bounds:[134.1990102, 47.5633533, 134.3996328, 47.7836251],min:10,max:16,metres:.25,name:'Viking 2 HiRISE'},
 'marth-hirise':{product:'ESP_042252_1930_RED_B_01_ORTHO',bounds:[-4.3189165, 12.4509362, -4.1936811, 12.8286463],min:10,max:15,metres:.25,name:'Marth Crater HiRISE'}
};
export const VIKING_PRODUCT='Mars_Viking_MDIM21_ClrMosaic_global_232m';
export const trekTile=(product,z,y,x,ext='png')=>`https://trek.nasa.gov/tiles/Mars/EQ/${product}/1.0.0/default/default028mm/${z}/${y}/${x}.${ext}`;
export const regionalTileUrl=kind=>`/api/planet?kind=${kind}&z={z}&y={y}&x={x}&v=trek-1`;
