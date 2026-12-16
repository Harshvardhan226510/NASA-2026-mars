# Explorer map tools

Open a surface map, choose Map tools, then switch between 2D and 3D. Measurements follow short great-circle arcs on a sphere. Distances exclude terrain undulations. The area readout assumes a simple polygon and returns the smaller spherical region. This is an educational viewer. The Mars globe uses terrain geometry. Other bodies use spherical geometry even where elevation colours are available. The tools are disabled on illustrative atmospheric maps and single photographs.

## Time and coverage

| Display | What it represents |
| --- | --- |
| Earth wind | [Open-Meteo](https://open-meteo.com/en/docs) model output on a sample of nine locations in the current view, refreshed on navigation and every 15 minutes while enabled. Temperature is at 2 m and wind is at 10 m. Pressure is surface pressure. Wind labels give the direction of origin. Arrows point downwind. Only enabled requests transmit map coordinates. The [free service](https://open-meteo.com/en/terms) is for non-commercial use, with provider quotas. Data attribution is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| Mars wind | [Mars Climate Database 6.2](https://www-mars.lmd.jussieu.fr/mcd_python/) from LMD/OU/IAA/ESA/CNES, average solar climatology, 10 m above surface, solar longitude 90°, noon at the prime meridian. The nearest of 64 × 48 sampled wind vectors is used. A fixed model snapshot carries no information about today's weather. The database providers and authors give no warranty of accuracy or fitness for use. |
| Space weather | [NOAA SWPC](https://www.swpc.noaa.gov/products/real-time-solar-wind) upstream of Earth near L1. Scalar proton speed, magnetic magnitude and GSM Bz are fetched separately at /api/space every minute. Each stream has its own timestamp. Older readings are marked stale after 30 minutes. These values refer only to Earth's upstream environment wherever the panel is opened. |
| Day and night | Solar elevation from the shared Mars24 calculations on Mars, or Astronomy Engine heliocentric vectors and rotation axes on Earth, the Moon, Mercury, Venus and Pluto. Approximate surface illumination ignores local horizon, eclipses and weather. The slider changes lighting only. |

## Regional grids

The magnetic overlay shows the **outward radial component** in nanoteslas. Positive values are red and negative values blue. The display scales the opacity by the square root of the magnitude up to the indicated saturation value. These are fixed internal-field models. Solar wind and transient external fields are excluded.

- Earth uses [NOAA and BGS WMM2025](https://www.ncei.noaa.gov/products/world-magnetic-model) at its 2025 epoch, radius 6371.2 km.
- Mars uses [Langlais et al. (2019)](https://zenodo.org/records/3876714) 150 km above the 3393.5 km reference sphere.
- The Moon uses [Tsunakawa et al. (2015), expanded by Wieczorek](https://zenodo.org/records/3873648) 30 km above 1737.4 km. Lunar elevation uses [Wieczorek (2024), LRO LOLA](https://zenodo.org/records/11533784) relative to 1737.4 km in the principal-axis frame. Small registration differences from the imagery are possible.

These Zenodo products are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Grids use 2° cell centres, harmonic degree up to 89 and quantization documented in prepare-fields.py. Coarse regional elevations cannot resolve small craters or local slopes.

To reproduce the bundled data, download the source files indicated in prepare-fields.py, with the filenames used by the script. Save the ASCII result of the linked MCD query as winds90.txt alongside them. From apps/explorer, run `python prepare-fields.py /path/to/data` with NumPy available. This is an offline preparation step. No scientific downloads or Python installation are required for the normal web build.
