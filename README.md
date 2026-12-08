<a href="https://jekyll-themes.com">
<img src="https://img.shields.io/badge/featured%20on-JT-red.svg" height="20" alt="Jekyll Themes Shield" >
</a>

# Orbit
> This theme is designed by Xiaoying Riley at [3rd Wave Media](http://themes.3rdwavemedia.com/).
> Visit [her website](http://themes.3rdwavemedia.com/) for more themes.

I have made this into a Jekyll Theme. Checkout the live demo [here](https://online-cv.webjeda.com).

<table>
  <tr>
    <th>Desktop</th>
    <th>Mobile</th>
  </tr>
  <tr>
    <td>
        <img src="https://online-cv.webjeda.com/assets/images/desktop.png?raw=true" width="600"/>
    </td>
    <td>
        <img src="https://online-cv.webjeda.com/assets/images/mobile.png?raw=true" width="250"/>
    </td>
  </tr>
</table>

## Installation

* [Fork](https://github.com/sharu725/online-cv/fork) the repository;
* Go to settings and set master branch as Github Pages source;
* Your new site should be ready at `https://<username>.github.io/online-cv/`;
* Printable version of the site can be found at `https://<username>.github.io/online-cv/print`. It uses the same rendered layout as the main page and paginates it on standard A4 sheets when printing.

## CV content

Edit the CV content in `_data/data.yml`; the online page and printable `/print`
page share this data. The Ariba AI Knowledge experience is described in the
career profile, SAP Ariba role, projects, and skills, covering ingestion,
ontology engineering, knowledge graphs, MCP, and AI agents. Keep descriptions
suitable for a public CV and avoid internal endpoints or unverified metrics.
Training descriptions should match the issued certificates; do not publish
personal certificate files or private storage paths.
The December 2026 source-file counts exclude skipped files and include reused
extractions. The CatMan rate measures 31 newly extracted files over 7.576 seconds
in a deterministic incremental extraction stage; it excludes cache screening,
embedding, graph processing, and RDF publication, and is not an end-to-end benchmark.

### PDF export

Click **Resume PDF** to generate and download a fresh A4 PDF in the browser.
The exporter reads the current `/print` content at desktop width, retains the
selected theme's column structure and colours, embeds fonts, and keeps text
searchable/selectable and links clickable. No CV data is sent to a PDF service.
The PDF uses Roboto rather than relying on fonts installed on the visitor's
device; decorative CSS effects are simplified, so it is not a pixel-identical
browser print. Short entries stay together; oversized entries can paginate.
The current CV exports as exactly **two A4 pages**, using compact 7.5-9 pt
body text, reduced spacing, and a smaller header without omitting content.
These compact settings apply only to the generated download; the website
and browser printing are unchanged. Longer future content may need editing
to remain within two pages; it is never truncated to meet the limit.
For the closest visual match, use `/print` and the browser's **Save as PDF**.

The PDF engine and fonts are bundled locally and loaded only on export. After
changing `scripts/pdf-engine.js` or its dependencies, rebuild and commit the
generated `assets/js/pdf-engine.js`:

```bash
npm ci
npm run build:pdf
bundle exec jekyll build
```

The existing `sidebar.pdf` setting enables the link and supplies its download
filename; its URL is no longer fetched. Historical PDF files remain snapshots.
Without JavaScript, the link opens `/print` for manual printing.

To validate the export, install Chromium (`npx playwright install chromium`)
and Poppler (`pdfinfo` and `pdftotext`), build the site, then run `npm test`.
An installed Chrome can be used with `PDF_BROWSER_CHANNEL=chrome npm test`.

## CV themes

Select the layout in `_config.yml` and restart Jekyll after changing it:

```yaml
cv_theme: editorial # editorial, ats, or classic
```

- `editorial` uses the warm two-column layout in `_sass/themes/editorial/`.
- `ats` uses a single-column layout with plain-text contact details, no photo
  or icons, and a standard A4 printable version for recruitment platforms.
- `classic` uses the original Orbit layout in `_sass/`; its color is selected
  separately with `theme_skin`.

### Recruiter and ATS versions

The site serves two versions of the same content (both from `_data/data.yml`):

- `/` and `/print` use the site theme (`editorial`) for human readers.
- `/ats` always uses the `ats` theme, via `cv_theme: ats` in `ats.html` and its
  own stylesheet `assets/css/ats.scss`. It has no photo, icons or letter-spaced
  headings. Its "ATS-friendly PDF" link downloads `hyoussef-online-cv-ats.pdf`.

The ATS version is a separate, visible page rather than hidden text. Invisible
or white-on-white keywords are flagged by many applicant tracking systems and
can get an application rejected. Upload the ATS PDF to application portals and
share the editorial PDF with people.

New layouts should be added under `_sass/themes/<theme-name>/` and imported
conditionally from `assets/css/main.scss`.

### To preview/edit locally with docker

```sh
docker-compose up
```

*docker-compose.yml* file is used to create a container that is reachable under <http://localhost:4000>.
Changes *_data/data.yml* will be visible after a while.

### Local machine

* Get the repo into your machine 

```bash
git clone https://github.com/sharu725/online-cv.git
```

* Install required ruby gems

```bash
bundle install
```

* Serve the site locally

```bash
bundle exec jekyll serve
```

* Navigate to `http://localhost:4000`


## Skins

There are 6 color schemes available:

| Blue | Turquoise | Green |
|---------|---------|---------|
| <img src="https://online-cv.webjeda.com/assets/images/blue.jpg" width="300"/> | <img src="https://online-cv.webjeda.com/assets/images/turquoise.jpg" width="300"/> | <img src="https://online-cv.webjeda.com/assets/images/green.jpg" width="300"/> |

| Berry | Orange | Ceramic |
|---------|---------|---------|
| <img src="https://online-cv.webjeda.com/assets/images/berry.jpg" width="300"/> | <img src="https://online-cv.webjeda.com/assets/images/orange.jpg" width="300"/> | <img src="https://online-cv.webjeda.com/assets/images/ceramic.jpg" width="300"/> |

## Credits

Thanks to [Nelson Estevão](https://github.com/nelsonmestevao) for all the [contributions](https://github.com/sharu725/online-cv/commits?author=nelsonmestevao).

Thanks to [t-h-e(sfrost)](https://github.com/t-h-e) for all the [contributions](https://github.com/sharu725/online-cv/commits?author=t-h-e).

Check out for more themes: [**Jekyll Themes**](http://jekyll-themes.com).

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=sharu725/online-cv&type=Date)](https://star-history.com/#sharu725/online-cv&Date)

