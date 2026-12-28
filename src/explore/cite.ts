/** Where each fact on the map comes from, as links that people can open and check. */
import type { Box } from '../mars/geo'
import type { Zone } from '../mars/sources'

export type Ref = readonly [url: string, text: string]

const hirise = (id: string): Ref => [`https://www.uahirise.org/${id}`, `HiRISE photo ${id}`]
const hiriseHeights = (id: string): Ref => [`https://www.uahirise.org/dtm/${id}`, `HiRISE heights ${id}`]
const trekList = (service: string) => `https://trek.nasa.gov/mars/trekarcgis/rest/services/${service}`
/** One row of a list in NASA's Mars Trek. */
export const record = (service: string, id: number): Ref => [`${trekList(service)}/query?where=FID%3D${id}&outFields=*&returnGeometry=false&f=html`, 'NASA’s record of this place']
export const NAMES = 'combinedNom/MapServer/0', ICY = 'RSLs_Gullies_New_IcyCraters_clon0/MapServer/0', GLACIERS = 'Mars_Fans_Glaciers_Gullies/MapServer/1'

export const STUDY: Ref = ['https://www.hou.usra.edu/meetings/lpsc2021/pdf/2420.pdf', 'Golombek and others, 2021']
export const DUNDAS: Ref = ['https://doi.org/10.1002/2013JE004482', 'Dundas and others, 2014']
export const SOUNESS: Ref = ['https://doi.org/10.1016/j.icarus.2011.10.020', 'Souness and others, 2012']
export const WORKSHOP: Ref = ['https://www.hou.usra.edu/meetings/explorationzone2015/', 'NASA’s 2015 workshop']
export const SWIM: Ref[] = [['https://doi.org/10.3847/PSJ/ad9b24', 'Morgan and others, 2025'], ['https://swim.psi.edu/SWIM4MIMProducts.php', 'the ice maps']]
export const TREK: Ref = ['https://trek.nasa.gov/mars/', 'NASA’s Mars Trek']
export const NAME_LIST: Ref = [trekList(NAMES), 'NASA’s list of names']
export const MISSION_PAGE: Ref = ['https://science.nasa.gov/planetary-science/programs/mars-exploration/', 'NASA’s Mars missions']
export const CTX: Ref = ['https://murray-lab.caltech.edu/CTX/', 'CTX photo map, Caltech']
export const CTX_HEIGHTS: Ref = ['https://stac.astrogeology.usgs.gov/docs/data/mars/ctxdtms', 'CTX heights, USGS']
export const PLANET_HEIGHTS: Ref = ['https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m', 'planet heights, USGS']
export const MESA: Ref = ['https://registry.opendata.aws/mesa-mars-dem/', 'MESA heights, MIT']
/** The limits for walking, and where the path search comes from. */
export const WALKS: Ref[] = [['https://github.com/NASASpaceHacks/NASASpaceHacks2026', 'Marswalk'], ['https://ntrs.nasa.gov/citations/20230005904', 'slope limit, NASA'], ['https://ntrs.nasa.gov/citations/20230008183', 'distance limit, NASA']]
export const PLANET_COLOUR: Ref = ['https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m', 'Viking colour map, USGS']

const picture = (pia: string, text: string): Ref => [`https://photojournal.jpl.nasa.gov/catalog/${pia}`, text]
/** The sun's path and light, then the rover pictures that the sky colours were matched to. */
export const SKY: Ref[] = [['https://ntrs.nasa.gov/citations/19890018252', 'NASA study of sunlight, 1989'], picture('PIA25830', 'clear day'), picture('PIA19400', 'sunset'), picture('PIA22520', 'dust storm')]

export interface Ground { photo: Ref[]; heights: Ref[] }
const JEZERO = 'https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_hirise_orthorectified_image_mosaic'
/** The sharp photos and heights of each area that has its own. The ids are those of the map's areas. */
export const GROUND: Record<string, Ground> = {
  base: { photo: ['ESP_060363_2200', 'ESP_056908_2200', 'ESP_094135_2200', 'ESP_093858_2205', 'ESP_093278_2200'].map(hirise), heights: [hiriseHeights('ESP_060363_2200'), CTX_HEIGHTS] },
  ap1: { photo: ['ESP_052490_2200', 'ESP_052701_2200'].map(hirise), heights: [CTX_HEIGHTS] },
  ap9: { photo: [hirise('ESP_060811_2205')], heights: [CTX_HEIGHTS] },
  pm1: { photo: [hirise('ESP_059507_2155')], heights: [hiriseHeights('ESP_059507_2155'), CTX_HEIGHTS] },
  curiosity: { photo: [TREK], heights: [['https://astrogeology.usgs.gov/search/map/mars_msl_gale_merged_dem_1m', 'Gale heights, USGS']] },
  perseverance: { photo: [[JEZERO, 'Jezero photo, USGS']], heights: [['https://astrogeology.usgs.gov/search/map/Mars/Mars2020/JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40', 'Jezero heights, USGS']] },
  opportunity: { photo: [TREK], heights: [[trekList('DEM_1m_Endeavour_Crater_isis3_2017_04_14/ImageServer'), 'Endeavour heights, NASA'], hiriseHeights('ESP_021747_1780')] },
  spirit: { photo: [TREK], heights: [[trekList('DEM_1m_ColumbiaHills/ImageServer'), 'Columbia Hills heights, NASA']] },
  insight: { photo: [hirise('ESP_058005_1845')], heights: [[trekList('InSight_HiRISE_CTX_HRSC_dem_mosaic_50pix_sigma5_exp3_gcs/ImageServer'), 'InSight heights, NASA'], hiriseHeights('ESP_037262_1845')] },
  phoenix: { photo: [TREK], heights: [hiriseHeights('PSP_008591_2485')] },
  pathfinder: { photo: [TREK], heights: [hiriseHeights('PSP_002391_1995')] },
  viking1: { photo: [hirise('PSP_001521_2025')], heights: [hiriseHeights('PSP_001521_2025')] },
  viking2: { photo: [hirise('PSP_001501_2280')], heights: [hiriseHeights('PSP_002055_2280')] },
}

const inside = ([w, s, e, n]: Box, p: { lon: number; lat: number }) => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n
/** Where the photo and the heights of the ground at a place come from. */
export function groundAt(p: { lon: number; lat: number }, zones: Zone[], ctxBox: Box): Ground {
  const z = zones.find((x) => GROUND[x.id] && inside(x.box, p))
  return z ? GROUND[z.id] : { photo: [CTX], heights: [inside(ctxBox, p) ? CTX_HEIGHTS : MESA] }
}

/** What to call a link that comes with a mission or a stop. */
export function linkTo(url: string): Ref {
  const pia = /PIA\d{5}/.exec(url)?.[0], photo = /[EP]SP_\d{6}_\d{4}/.exec(url)?.[0]
  const text = pia ? `NASA picture ${pia}`
    : photo ? `HiRISE photo ${photo}`
      : url.includes('mars.nasa.gov/maps') ? 'NASA’s rover map'
        : /_traverse/.test(url) ? 'NASA’s table of drives'
          : url.includes('target_list') ? 'NASA’s list of targets'
            : url.includes('pancam-5') ? 'NASA’s Pancam pictures'
              : url.includes('mprv_0001') ? 'Sojourner’s log, NASA'
                : url.includes('trek.nasa.gov') ? 'NASA’s Mars Trek'
                  : url.includes('science.nasa.gov/mission') ? 'NASA’s mission page'
                    : url.includes('science.nasa.gov/blog') ? 'NASA’s mission blog'
                      : url.includes('nssdc') ? 'NASA’s archive'
                        : url.includes('nasa.gov') ? 'NASA'
                          : url.includes('esa.int') ? 'European Space Agency'
                            : url.includes('wikipedia') ? 'Wikipedia'
                              : url.includes('planetary.org') ? 'The Planetary Society'
                                : url.includes('eurekalert') ? 'EurekAlert'
                                  : 'Science paper'
  return [url, text]
}
/** Links for a list of addresses. Names that would repeat get a number. */
export function linksTo(urls: readonly string[]): Ref[] {
  const all = urls.map(linkTo), count = new Map<string, number>()
  return all.map(([url, text]) => {
    if (all.filter((r) => r[1] === text).length < 2) return [url, text]
    const n = (count.get(text) ?? 0) + 1
    count.set(text, n)
    return [url, `${text} (${n})`]
  })
}
