# Elyas Zenoz · personal website

Plain HTML, CSS and JavaScript. There is no build step, no framework and nothing to install. Everything in this folder is the website, and every page also works when opened straight from the folder.

1. [Look at the site on your computer](#1-look-at-the-site-on-your-computer)
2. [Publish it](#2-publish-it)
3. [Before you launch](#3-before-you-launch)
4. [Edit the site](#4-edit-the-site)
5. [The Central Bank Simulator](#5-the-central-bank-simulator)
6. [Files](#6-files)

---

## 1. Look at the site on your computer

Double-click `index.html`. That is enough for reading and for playing the simulator.

To see the site exactly as visitors will, start a small local server from this folder. Python comes with macOS and Linux; on Windows use `python` instead of `python3`.

```
cd path/to/website
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Stop the server with Ctrl+C.

---

## 2. Publish it

### GitHub Pages (recommended, free)

1. Sign in at [github.com](https://github.com), or create a free account.
2. Create a repository: the **+** at the top right, then **New repository**.
   - Name it `USERNAME.github.io`, where `USERNAME` is your GitHub username. The site will then live at `https://USERNAME.github.io/`. Any other name works too, but then the address becomes `https://USERNAME.github.io/REPOSITORY-NAME/`.
   - Make it **Public** and leave "Add a README file" unticked.
3. On the new, empty repository page, click **uploading an existing file**. Open this folder on your computer, select everything in it and drag it onto the page: the `assets` and `tools` folders, all `.html` files, `robots.txt`, `README.md` and `.nojekyll`. Then click **Commit changes**.
   - `.nojekyll` is an empty file that tells GitHub to serve the files exactly as they are. The Mac Finder hides names that start with a dot; press Cmd+Shift+. to show them. If it gets left out, the site still works.
4. Open **Settings → Pages**. Under "Build and deployment", set **Source** to *Deploy from a branch*, **Branch** to *main* and the folder to */ (root)*, then click **Save**.
5. After a minute or two the same page shows "Your site is live at …". Open the address and click through every page.

**Changing something later.** Open the file on github.com, click the pencil icon, edit and click **Commit changes**. The live site updates within a minute or two. For bigger changes, edit the files on your computer and upload them again the same way; files with the same name are replaced. If you do this often, the free GitHub Desktop app syncs the folder in one click.

### Netlify Drop (fastest)

Open [app.netlify.com/drop](https://app.netlify.com/drop) and drag this whole folder onto the page. Within seconds you get an address like `random-name-123.netlify.app`. Create a free account to keep the site and to give it a nicer name in its settings. To publish a new version, drag the folder onto the site's **Deploys** page again.

Vercel also works: create a project from the folder or from the GitHub repository, choose the *Other* framework preset and leave the build command empty.

### Your own domain (optional)

A domain such as `yourname.com` or `yourname.de` costs roughly €5–20 a year from any domain registrar.

- **GitHub Pages:** Settings → Pages → **Custom domain**, enter the domain, then add the DNS records that GitHub's guide lists ([Managing a custom domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)). Tick **Enforce HTTPS** as soon as it becomes available.
- **Netlify:** Domain management → **Add a domain**, then follow the steps.

---

## 3. Before you launch

- [ ] **Name.** The header, page titles and footer say "Elyas Zenoz"; the CV heading uses the full name. To change the short name everywhere, search and replace `Elyas Zenoz` in all `.html` files.
- [ ] **Privacy page.** `legal.html` names the host as GitHub Pages. If you host elsewhere, change the "Hosting" section. It has no postal address by your choice; German law usually expects one for a public site (Impressum), so add one there if that ever matters.
- [ ] **Phone check.** Read every page on your phone, in light and dark mode.
- [ ] **Simulator.** Play one term to the end.
- [x] **Address-dependent extras.** Done for `elyas.zenoz.de` (see below).

### The address, and how to change it

The site lives at **https://elyas.zenoz.de**. That address appears in:

- `CNAME` (tells GitHub Pages which domain to serve),
- the `canonical`, `og:url` and `og:image` lines in each page's `<head>`,
- `sitemap.xml` and the `Sitemap:` line in `robots.txt`.

To move to another address later (for example a `.com`), run this from the website folder, then change the domain in GitHub **Settings → Pages → Custom domain** and point the new domain's DNS at GitHub:

```
sh tools/set-domain.sh new-domain.com
```

The link-preview picture is `assets/share.png` (1200 × 630 px). Replace it with any picture of the same size.

Optionally, register the site in Google Search Console and submit `https://elyas.zenoz.de/sitemap.xml` so it is indexed sooner.

**The 404 page** uses absolute links (`/assets/style.css`, `/index.html`), because the site sits at the root of its own domain. Opened straight from the folder it looks unstyled; online it is fine.

---

## 4. Edit the site

Each page is one HTML file. Open it in any text editor (the free VS Code shows the structure clearly), keep the tags as they are and change only the text between them.

| What | File | Look for |
| --- | --- | --- |
| Name and introduction on the home page | `index.html` | `<section class="opening">` |
| Projects and CV entries on the home page | `index.html` | `<section class="column"` |
| Project list | `projects.html` | `<ul class="works works-list">` |
| CV entries | `cv.html` | one `<li class="cv-item">` per entry |
| Detector page | `hawkish-dovish.html` | the sections inside `<main>` |
| How to play, glossary | `simulator.html` | `id="how"` and `id="glossary"` |
| Model notes | `simulator-models.html` | the sections inside `<main>` |
| Email and LinkedIn | every page (footer), `index.html`, `cv.html` | search for the email address |
| Browser tab title, search and link preview text | every page | `<title>`, `description` and the `og:` lines in `<head>` |

When you change a file in `assets/` (CSS or JavaScript), also change the `?v=…` date after its name in every HTML page, for example `assets/style.css?v=2026-12-23g`. Browsers keep old copies of these files for a while, and the new date makes them load the fresh one. Otherwise a visitor can get a new page with an old script, and new buttons may do nothing.

### Update the CV

Copy an existing `<li class="cv-item"> … </li>` block, paste it where the entry belongs and change:

- the role in `<h3>`,
- the organisation in `<p class="where">`,
- the dates in `<span class="when">`,
- the bullet points, one `<li>` each inside `<ul class="points">` (delete that list if the entry needs none).

**Logos.** Save a square PNG of about 200 × 200 px on a white or transparent background in `assets/logos/` and point the entry's `<img src="…">` to it. Without a logo, use an initials tile instead: `<span class="logo mono" role="img" aria-label="Organisation name">ABC</span>`.

### Add a project

1. Copy `hawkish-dovish.html` to a new name such as `my-project.html` and change its title, description and text.
2. In `projects.html`, copy one `<li>` block inside `<ul class="works works-list">` and change the link (`href`), the picture, the name, the status, the year and the description. The picture is the `<div class="art …">`: an inline drawing, or simply `<div class="art"><img src="assets/my-picture.png" alt="…"></div>` with a picture of about 1280 × 800 px.
3. To feature it on the home page as well, do the same in `index.html` under "Projects".

### Colours and fonts

All colours are variables at the top of `assets/style.css`, defined once for light mode and twice for dark mode; keep the two dark blocks identical. `--glass`, `--rim` and `--lift` make the glass surfaces (class `glass`), `--flow-…` and `--glow-…` colour the lines in the background. The font is Schibsted Grotesk, with STIX Two Text for equations. Both are stored in `assets/fonts/` together with their licence (SIL Open Font License).

### Movement

`assets/flow.js` draws the lines at the top of every page. They are decoration: a sheet of lines that drifts slowly and gives way like water under the pointer or a finger. They move only on the home page.

`assets/home.js` gathers the project and CV entries of the home page into two small overviews when the page is at the top. Scrolling makes the entries separate and fall into place; once they have all landed, the page stays open until it is loaded again. The page is always written in its final layout, so you edit only `index.html`; the script measures the entries and works out the rest. An entry you add there also appears in the overview, so keep the list short enough to fit on one screen. On phones the CV comes before the projects (`order` in the "Home" part of `style.css`).

Visitors who ask their device for less motion see still lines and the final layout.

### What the site stores

The light/dark button remembers the visitor's choice in their own browser (`localStorage`). The simulator remembers the last setup and the best score for each combination the same way. Nothing is sent anywhere.

---

## 5. The Central Bank Simulator

| File | What it does |
| --- | --- |
| `simulator.html` | The page: setup screen, game screen, how to play and glossary |
| `simulator-models.html` | Model notes with every equation, the scoring rule and the simulation results |
| `assets/sim-model.js` | The economics. Pure functions with no page code, so it also runs in Node |
| `assets/sim-ui.js` | Everything on screen: setup cards, the policy desk, charts, model desk, auto-run, news, the board and the end-of-term report |

**Where to change things in `sim-model.js`:**

- `BELIEFS` and `learn()`: the four models of how people form expectations. Each has a row in `SCALE`.
- `STRATEGIES`: the rules that can run the bank and that the player is compared with.
- `GOV`: the government measures the player can switch on.
- `encode()` and `decode()`: game codes such as `STA-2C-1Z9K3F` (scenario, economy and expectations, seed). A link like `simulator.html#STA-2C-1Z9K3F~74` opens that economy with 74 points to beat. A new scenario needs a three-letter code here. Changing an equation or an event changes what old codes play like.
- `SCENARIOS`: the starting point of each scenario, its scripted news and how many random events it gets. A new entry appears on the setup screen automatically; it also needs a row in `SCALE` (see below).
- `EVENTS`: the news events. `demand` and `supply` are shocks in percentage points, and `decay` is the share of the shock that is still there the next quarter.
- `step()`: the equations of the model. `simulator-models.html` explains each one; if you change a coefficient, update that page too.
- `advice()`: what the chief economist, the hawk and the dove recommend.
- `SCALE`: converts the average loss into points (see below).

**Check the difficulty after every change.** With Node.js installed (free from [nodejs.org](https://nodejs.org)), run this from the website folder:

```
node tools/calibrate.js
```

It plays 400 terms of every combination with five fixed strategies (Taylor rule, nominal GDP rule, always hawk, always dove, never move), which takes about half a minute, and prints the tables that appear under "Simulation results" on the model notes page. It also suggests `SCALE` values that put the autopilot's median at 72 points. If the autopilot's median has moved more than about two points away from 72, copy the suggested values into `SCALE`. Then update the results tables on `simulator-models.html`.

---

## 6. Files

```
index.html               Home and about
projects.html            Project list
cv.html                  CV
hawkish-dovish.html      Hawkish–Dovish Detector (in progress)
simulator.html           Central Bank Simulator
simulator-models.html    Model notes for the simulator
404.html                 Shown for addresses that do not exist
legal.html               Contact and privacy page (linked in every footer)
robots.txt               Lets search engines index the site
.nojekyll                Tells GitHub Pages to serve the files as they are
assets/style.css         All styling
assets/site.js           Light/dark toggle and copy buttons
assets/flow.js           The lines at the top of every page
assets/home.js           The home page opening that falls into place on scrolling
assets/sim-model.js      Simulator: the economics
assets/sim-ui.js         Simulator: page logic and charts
assets/fonts/            Self-hosted fonts and their licence
assets/logos/            Logos on the CV page
assets/favicon.svg       Browser tab icon
assets/apple-touch-icon.png   Home-screen icon on phones
tools/calibrate.js       Simulator difficulty check (not used by the website)
README.md                This guide
```
