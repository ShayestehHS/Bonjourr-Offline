# Bonjourr Offline

Bonjourr Offline is a Chrome new-tab extension forked from [Bonjourr](https://github.com/victrme/Bonjourr) 22.3.0. The new tab and its settings work without third-party network requests. Settings stay in Chrome's local extension storage. Opening a link or submitting a search still takes you to the chosen site.

## Install in Chrome

1. Download the Chrome ZIP from [GitHub Releases](https://github.com/ShayestehHS/Bonjourr-Offline/releases) and extract it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.

## Build and test

Use [Deno](https://docs.deno.com/runtime/) 2.8.1, the version used in CI. The build downloads dependencies if they are not already cached; Chrome does not need them at runtime.

```sh
deno install --frozen
deno lint
deno task types
deno task test
deno task build chrome
```

For a local install, load `release/chrome` as the unpacked extension. To run the CI smoke test locally on Linux, pass the path to a [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) or Chromium executable:

```sh
chrome=/path/to/chrome
deno run --allow-read --allow-write --allow-run="$chrome" --allow-net=127.0.0.1 tests/chrome-smoke.ts "$chrome"
```

## Release

CI checks pull requests and pushes to `offline`. Push an annotated tag matching `v*-offline.*` to run the same checks and publish a Chrome release:

```sh
git tag -a v22.3.0-offline.1 -m "Bonjourr Offline v22.3.0-offline.1"
git push origin v22.3.0-offline.1
```

Each release includes a Chrome ZIP, a source tarball from the exact commit CI built, and `SHA256SUMS`. To check the downloads, run `sha256sum -c SHA256SUMS` in their directory.

## Upstream attribution

Bonjourr was created by:

- **Tahoe Beetschen** · [portfolio](https://tahoe.be) · [GitHub](https://github.com/morceaudebois)
- **Victor Azevedo** · [portfolio](https://victr.me) · [GitHub](https://github.com/victrme)

<br>

## 🌏 Translators

- **🇸🇪 Swedish translation** · [Benjamin Horn](https://benjaminhorn.io/) · [GitHub](https://github.com/beije)
- **🇳🇱 Dutch translation** · [Osman Temiz](https://www.reddit.com/user/manllac)
- **🇵🇱 Polish translation** · [Mateusz K](https://www.reddit.com/user/DiVine92) & [Jakub Mikuło](https://github.com/jmikulo)
- **🇷🇺 Russian translation** · [OemDef](https://www.reddit.com/user/OemDef)
- **🇨🇳 Simplified Chinese translation** · Shuhuai Cao · [GitHub](https://github.com/csh980717)
- **🇧🇷 Brazilian Portuguese translation** · [Adilson Santos](http://adilsonsantos.pages.dev) · [Github](https://github.com/adilsonfsantos)
- **🇸🇰 Slovak translation** · Tomáš Švec · [Github](https://github.com/Svec-Tomas) & Roman Bartík
- **🇨🇿 Czech translation** · Daniel Zima · [Github](https://github.com/ZimaDaniel)
- **🇩🇪 German translation** · [Bernhard Wittmann](https://bernhardwittmann.com/) · [GitHub](https://github.com/berniwittmann)
- **🇮🇹 Italian translation** · Trazalca · [GitHub](https://github.com/Trazalca)
- **🇪🇸 Spanish translation** · [José Alberto](https://github.com/joatb) & [Alí Sinisterra](https://github.com/alisinisterra)
- **🇷🇴 Romanian translation** · [UnifeGi](https://github.com/UnifeGi) & [Astra](https://dry.nl.eu.org/links)
- **🇺🇦 Ukrainian translation** · [Anton Boksha](https://antonboksha.dev/) · [GitHub](https://github.com/4doge)
- **🇹🇷 Turkish translation** · Müslüm Barış Korkmazer · [GitHub](https://github.com/babico)
- **🇮🇩 Indonesian translation** · Imam Ali Mustofa · [GitHub](https://github.com/darkterminal)
- **🇩🇰 Danish translation** · kar1 · [GitHub](https://github.com/kar1)
- **🇫🇮 Finnish translation** · jaajko · [Jaajko](https://jaajko.fi) · [GitHub](https://github.com/jaajko)
- **🇭🇺 Hungarian translation** · cook3r · [GitHub](https://github.com/cook3r)
- **🇷🇸 Serbian translation** · [stormigy](https://github.com/stormigy) & [Radoš Milićev](https://github.com/rammba)
- **🇭🇰 Traditional Chinese translation** · Pu · [GitHub](https://github.com/unknownnumbers)
- **🇬🇷 Modern Greek translation** · [tseli0s](https://github.com/tseli0s) · [trlef19](https://github.com/trlef19)
- **🇮🇷 Farsi translation** · ar3h1d · [Github](https://github.com/ar3h1d)
- **🇵🇹 European Portuguese translation** · [harkadya](https://harkadya.com) & [BlackSpirits](https://github.com/Blackspirits)
- **🇯🇵 Japanese translation** · [Kou365](https://github.com/Kou365) & 石原英里華 (IshiharaErika)
- **🇭🇷 Croatian translation** · Ghost
- **🇦🇿 Azerbaijani translation** · Hacıağa Sadıxov · [GitHub](https://github.com/Hajiagha-Sadikhov)
- **🇺🇿 Uzbek translation** · Uchkun Rakhimov · [GitHub](https://github.com/uchkunr)
- **🇧🇾 Belarusian translation** · Eduard Račkoŭski · [GitHub](https://github.com/The518thGuy)
- **🇰🇷 Korean translation** · Kim JeongHyeon · [GitHub](https://github.com/kimtibber)
- **🇹🇼 Taigi (Hanji)** · GHSRobert Ciang · [GitHub](https://github.com/GJRobert)
- **🇮🇳 Telugu translation** · Hajiaga Sadikhov · [GitHub](https://github.com/Hajiaga-Sadikhov)
- **🇮🇸 Icelandic translation** · JonGretar · [GitHub](https://github.com/JonGretar)
- **🇮🇳 Hindi translation** · Shriyash Patil · [GitHub](https://github.com/Shriyash-24)
- **🇮🇳 Marathi translation** · AKDB · [GitHub](https://github.com/akdbtas)
- **🇲🇹 Maltese translation** · Lucas Fenech Beaumont · [GitHub](https://github.com/lucasfenech18)

## License

Bonjourr Offline is distributed under the [GNU General Public License, version 3](LICENSE.md).
