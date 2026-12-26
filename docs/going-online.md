# Going online

What we know about putting the app on a public website. Checked on 25 December 2026. Nothing has been put online yet.

## Two versions

| | Phone version | Full version |
|---|---|---|
| Size | About 262 MB, all in one folder | App plus 1.04 GB of map tiles |
| Contacts other servers | No | Yes: NASA Trek for planet colour, Esri for close photos |
| Close photos | Only around Erebus Montes | Whole planet |

**Recommended:** put the phone version online first. It doesn't depend on anyone else's server.

## Who allows what

| Data | What its owner says | Ready? |
|---|---|---|
| HiRISE photo and terrain | [No copyright on its images, credit asked for](https://www.uahirise.org/media/usage.php). The page doesn't mention terrain models by name. | Yes, with credit |
| CTX terrain and photo near the base | The USGS files we used are marked CC0, which means free for any use. | Yes |
| CTX photos of the whole planet | [The Murray Lab allows free use of version 1](https://murray-lab.caltech.edu/CTX/). [Esri's copy](https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer?f=pjson) says the same about the earlier test version. We haven't found out whether Esri lets a public app load tiles from its server. | Full version only: ask Esri first |
| Planet colour (Viking) | Listed as public domain in search results for the USGS page. The page itself wouldn't open for us, so check it by hand. | Probably |
| NASA Trek tiles | No terms found on the pages we read. The phone version carries its own copy of the Viking tiles. | Probably, with credit |
| Planet heights (MOLA) | NASA data. The USGS page wouldn't open for us. | Probably |
| Buried ice (SWIM) | [No terms found](https://swim.psi.edu/SWIM4MIMProducts.php), only a Planetary Science Institute copyright line. | Ask them first, or leave the ice view out |

## Where to put it

| Host | Limits, from its own pages | Fits the phone version? |
|---|---|---|
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/), free | 20,000 files, 25 MiB a file. That page gives no traffic limit. | Yes |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), free | 1 GB site, about 100 GB of traffic a month, not for running a business | Yes, for roughly 600 full visits a month |
| [Netlify](https://www.netlify.com/pricing/), free | 300 credits a month at 20 credits a GB, so about 15 GB | No, too little traffic |

**Recommended:** Cloudflare Pages. The map tiles aren't in the GitHub repository, so the `dist-phone` folder has to be uploaded from the laptop.

## Before going public

- [ ] Choose a host and make the account
- [ ] Ask the Planetary Science Institute about the ice map, or leave it out
- [ ] Open the USGS pages for Viking and MOLA by hand and check their terms
- [ ] Try it on at least one iPhone and one Android phone
