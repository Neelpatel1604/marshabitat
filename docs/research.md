# Research notes

Collected 24 December 2026. Dates and plans here change often, so check the sources before relying on them.

## SpaceX's goals

- A self-sufficient city needs upwards of one million people and millions of tonnes of cargo, carried by several thousand Starships. Transfer windows open about every 26 months. ([SpaceX](https://www.spacex.com/humanspaceflight/mars))
- Mars cargo flights start no earlier than 2028, at $100 million per tonne. (same page)
- First crews are to survey resources, prepare landing surfaces, set up power and build habitats. (same page)
- In February 2026 Musk said a Moon city has priority, with Mars city work starting in about 5 to 7 years. ([Reuters via US News](https://www.usnews.com/news/top-news/articles/2026-02-08/spacex-prioritizes-lunar-self-growing-city-over-mars-project-musk-says))

## Landing sites

From [Golombek et al. 2021](https://www.hou.usra.edu/meetings/lpsc2021/pdf/2420.pdf), written with SpaceX.

Site requirements:

- Elevation below -2 km, with below -3 km preferred
- Latitude below 40 degrees
- Slopes under 5 degrees over 10 m
- Less than 5% chance of landing on a rock over 0.5 m high
- Landing circle under 200 m across
- Several landing spots within a few km of each other
- Close to significant water ice

| Site | Rank | Latitude (N) | Longitude (E) | Elevation (km) |
|---|---|---|---|---|
| PM-1 (Phlegra Montes) | Primary | 35.23 | 163.95 | -3.2 |
| AP-1 (Arcadia Planitia) | Primary | 39.80 | 202.10 | -3.9 |
| AP-9 (Arcadia Planitia) | Primary | 40.02 | 203.35 | -3.9 |
| EM-16 (Erebus Montes) | Primary | 39.89 | 192.03 | -3.9 |
| AP-8 (Arcadia Planitia) | Secondary | 40.75 | 201.30 | -3.9 |
| EM-15 (Erebus Montes) | Secondary | 39.75 | 195.62 | -3.9 |
| PM-7 (Phlegra Montes) | Secondary | 36.43 | 162.16 | -2.3 |

The primary sites are in no priority order. No final choice was found.

HiRISE took new images labelled as Starship candidate sites on [4 August 2026](https://www.uahirise.org/ESP_093858_2205) (near EM-16) and [3 September 2026](https://www.uahirise.org/ESP_094240_2205) (near AP-9).

**Proposed first site: EM-16.** Of the three Erebus Montes sites studied, it has the strongest radar return for shallow ice and the highest combined ice score, and detailed terrain exists close by.

## Terrain data

HiRISE terrain models have roughly 1 m between height points and are released as [CC0](https://registry.opendata.aws/nasa-usgs-mars-hirise-dtms/). These were found among the Starship candidate images:

| Terrain model page | Centre latitude (N) | Centre longitude (E) | Nearest listed site |
|---|---|---|---|
| [ESP_060363_2200](https://www.uahirise.org/dtm/ESP_060363_2200) | 39.82 | 192.0 | EM-16, about 4 km |
| [ESP_060719_2200](https://www.uahirise.org/dtm/ESP_060719_2200) | 39.81 | 195.6 | EM-15, about 4 km |
| [ESP_061075_2195](https://www.uahirise.org/dtm/ESP_061075_2195) | 39.18 | 195.6 | None close |
| [ESP_060416_2195](https://www.uahirise.org/dtm/ESP_060416_2195) | 39.09 | 189.8 | None close |
| [ESP_061128_2190](https://www.uahirise.org/dtm/ESP_061128_2190) | 38.64 | 190.1 | None close |
| [ESP_060707_2160](https://www.uahirise.org/dtm/ESP_060707_2160) | 35.50 | 163.6 | None close |

Each covers a small area. Whether the first one contains the exact EM-16 point has not been checked. Two checked files were 330 MB and 444 MB, so terrain must be cut down before use in a browser.

[Cesium Mars](https://cesium.com/platform/cesium-ion/content/cesium-mars/) covers the whole planet at about 200 m for terrain and 232 m for imagery, with finer data only at Jezero and Gale craters. Its free plan is for personal, educational and evaluation use.

## Constraints to model

- **Power:** a fuel plant for two returning Starships needs about 3.37 MW. The same study could not find a feasible mission in SpaceX's published plans. ([Maiwald et al. 2024](https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf))
- **Water for fuel:** our estimate is about 600 t per 1,200 t of methane and oxygen propellant, before losses. It assumes a 3.6:1 oxygen to methane ratio and hydrogen taken only from Martian water.
- **Landing distance:** at least 1 km between landers and other infrastructure, page 10 of the [NASA exploration zone paper](https://www.hou.usra.edu/meetings/explorationzone2015/program_presenter_info/Supplemental%20_Paper.pdf). Its table instead lists a blast zone about 1 km in *diameter*. We use the stricter 1 km separation. A [2021 study](https://arxiv.org/abs/2104.06248) also estimates that a large lander throws debris about 1 km.
- **Slopes for living areas:** the same paper gives under about 10 degrees in its text, and under 15 degrees over 20 m in its table. We use the table, because it states the length measured. Landing uses the stricter 5 degrees above.
- **Nuclear power:** the same table gives a 1 to 5 km exclusion radius. A [NASA 40 kW reactor paper](https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf) puts the crew 1 km away, for at most 5 rem per year. It is a design for the Moon, 17.6 m tall with a 134 m² radiator. We use 1 km.
- **Solar power:** a [NASA study](https://ntrs.nasa.gov/api/citations/20170006908/downloads/20170006908.pdf) and others were found through a search summary, which mentions 1,000 m² of panels giving about 10 kW all day. To be checked before step 4 uses it.
- **Water from buried ice:** NASA has studied drilling into the ice, melting it and pumping it up, called a Rodriguez well. ([Hoffman and others](https://ntrs.nasa.gov/citations/20180007948), read through a search summary)
- **Where the ice is:** the [SWIM project](https://swim.psi.edu/SWIM4MIMProducts.php) maps signs of ice from orbit at 0 to 1 m, 1 to 5 m and over 5 m, in squares of about 3 km. +1 means all the data fit ice, 0 means no sign either way, and -1 means the data are against it. The first base reads +0.45, +0.30 and +0.05. ([Morgan and others, 2025](https://iopscience.iop.org/article/10.3847/PSJ/ad9b24)) We compared our copy with 26 craters in that paper where ice was seen: all match within one square. The paper is CC BY 4.0. The download page states no terms for the map files, so we credit both.
- **Road slope:** JPL says today's Mars rover design is [limited to slopes under 15° on loose soil](https://www.jpl.nasa.gov/site/research/media/posters/2023/R22016p.pdf). No limit for loaded or crewed vehicles was found.
- **Road width and surface:** a [1990 study for NASA](https://ntrs.nasa.gov/citations/19900015143) chose packed soil for a first Moon base, made with a grader and a compactor, and used a road 8 m wide in its sums. It also has machines follow marker posts.
- **Power cables:** a [NASA study of lunar cables](https://ntrs.nasa.gov/api/citations/20210021603/downloads/Power_Distribution_Study_Final.pdf) and others favour about 3,000 volts, because high voltage needs less cable. One [NASA talk](https://ntrs.nasa.gov/api/citations/20150006958/downloads/20150006958.pdf) gives about 60 kg for 1 km. (read through a search summary, to be checked in step 4)
- **Water pipes:** no figure for heat lost by a pipe on Mars was found. On Earth, cold places use insulation and heating wires, because insulation alone only slows freezing. (read through a search summary)
- **Digging robots:** NASA's [RASSOR](https://technology.nasa.gov/patent/KSC-TOPS-7) uses two drums that turn opposite ways, so a light robot can dig in low gravity. No overall size was found.
- **Crew rover:** 6.0 m long, 5.2 m wide and 3.8 m tall, planned for [Toyota's moon rover](https://global.toyota/en/newsroom/corporate/toyotatimes/27157958.html). (read through a search summary)
- **Humanoid robots:** 173 cm is widely reported for Tesla's Optimus, but [Wikipedia](https://www.wikipedia.org/wiki/Tesla_Bot) calls it a planned figure.
- **Fuel tank distance:** no safe distance for liquid oxygen with methane was found in two searches, so the planner has no warning for it. [Tests were still under way](https://ndia.dtic.mil/wp-content/uploads/2018/intexpsafety/Bangham.pdf) in 2018.
- **Growing area:** estimates found range from 46 to about 155 m² per person. Step 4 has to choose one.
- **Starship size:** 52.1 m tall and 9 m wide for [version 2](https://en.wikipedia.org/wiki/SpaceX_Starship_(spacecraft)). A [database listing](https://spacelaunchnow.me/vehicle/spacecraft/46/) gives the same for version 3. No official figure for a Mars version was found.
- **Radiation:** about 0.67 mSv per day at the surface, measured by Curiosity. ([review](https://arxiv.org/pdf/2101.04725), read through a search summary)
- **Oxygen:** about 0.84 kg per person per day. ([ICES 2017](https://ntrs.nasa.gov/api/citations/20170010337/downloads/20170010337.pdf), read through a search summary)
- **Food:** about 2.39 kg per person per day, including packaging. ([NASA BVAD 2022](https://ntrs.nasa.gov/api/citations/20210024855/downloads/BVAD_2.15.22-final.pdf), read through a search summary)
- **Robots:** in January 2026 Musk said no Optimus robots were doing useful factory work. Treat robot labour as an adjustable assumption. ([IIoT World](https://www.iiot-world.com/smart-manufacturing/tesla-optimus-manufacturing-2026/), read through a search summary)

## Existing tools

- [mars-sim](https://github.com/mars-sim/mars-sim) simulates settlement operations.
- [MarsMaker](https://github.com/zombodotcom/marsmaker) converts HiRISE terrain for game engines.
- Games such as Occupy Mars and Reshaping Mars offer base building.

No tool was found that combines real terrain, layout checks and delivery scheduling. The search was not exhaustive.

## Open questions

- Do the intended users want this?
- Does the EM-16 terrain model cover the exact site?
- How much detail can a phone browser display smoothly?
- What are sensible defaults for robot productivity and Starship cargo?
