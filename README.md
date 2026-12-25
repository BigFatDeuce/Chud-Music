<div align="center">

<img src="images/logo.svg" width="112" alt="Chud Music logo">

# Chud Music

**The desktop music player, modern and retro.**
Your files, YouTube Music, radio from all over the world and synced lyrics, in one app.

[![Latest release](https://img.shields.io/github/v/release/BigFatDeuce/Chud-Music?label=release&color=c6ff2e&labelColor=101216)](https://github.com/BigFatDeuce/Chud-Music/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/BigFatDeuce/Chud-Music/total?label=downloads&color=3fd8ff&labelColor=101216)](https://github.com/BigFatDeuce/Chud-Music/releases)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-1c5bcc?labelColor=101216)
![Linux](https://img.shields.io/badge/Linux-AppImage%20%7C%20deb%20%7C%20rpm-ffb21f?labelColor=101216)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-c6ff2e?labelColor=101216)](LICENSE)

[**Download**](#download) · [Features](#features) · [Skins](#five-skins) · [Installation](#installation) · [Privacy](#privacy) · [Build from source](#building-from-source) · [License](#license) · [Android: Chud Music More](https://github.com/BigFatDeuce/Chud-Music-More)

<img src="images/home.png" alt="Chud Music: home page with the track playing" width="900">

</div>

> **Languages:** English, French, Spanish, German, Italian, Portuguese (Brazil), Russian, Japanese, Simplified Chinese and Korean. Chud Music follows your system language by default; you can change it in Settings › Language.

## Download

All files are on the [latest release](https://github.com/BigFatDeuce/Chud-Music/releases/latest) page.

| System | File | Updates |
|---|---|---|
| **Windows** 10 and 11 (64-bit), installer | `Chud-Music-Setup-x.y.z.exe` | in the app, one click |
| Windows, portable (no installation) | `Chud-Music-x.y.z-Portable.exe` | notified, download by hand |
| Windows, zip | `Chud-Music-x.y.z-win-x64.zip` | notified, download by hand |
| **Linux** x86_64, any distribution | `Chud-Music-x.y.z-x86_64.AppImage` | in the app, one click |
| Linux, Fedora / openSUSE / RHEL | `Chud-Music-x.y.z-x86_64.rpm` | notified, download by hand |
| Linux, Debian / Ubuntu / Mint | `Chud-Music-x.y.z-amd64.deb` | notified, download by hand |
| Linux, archive | `Chud-Music-x.y.z-x86_64.tar.gz` | notified, download by hand |

macOS is not available: building and signing for macOS needs a Mac.

**On Android?** Try [**Chud Music More**](https://github.com/BigFatDeuce/Chud-Music-More), the music player for your phone: your local music, SMB and WebDAV shares, YouTube Music and Internet radio. Free software (GPL-3.0).

Free, no account, no ads. Every installation is independent: no key, no credential and no personal setting ships with the app.

## Features

### Your music, every format
- **Library**: add your folders (subfolders and linked folders included). Chud Music reads tags and covers and picks up new files. Browse by tracks, albums or artists, with instant search, even across very large libraries (tested with 200,000 tracks). Artist and album names are clickable, two albums with the same name stay apart, and small albums (fewer than 4 tracks) are hidden from the album grid unless you want them. Folders on a NAS or a shared drive work too: they are checked for changes every hour (or when you scan by hand), and the scanning of any folder can be paused in Settings when you know nothing changed. Several shares work side by side: one that is off does not hold back the others, and it is found again by itself. Modest PCs start with lighter effects so the app stays smooth. Tracks without a cover can get one from Deezer or iTunes (kept in Chud Music's own folder, never written into your files), and a wrong one goes away with a right-click.
- **All common formats**: MP3, FLAC, AAC/M4A, Ogg, Opus, WAV… plus ALAC, WMA, AIFF, WavPack, AC3 or TTA, converted on the fly by FFmpeg (included).
- **Video files too**: MP4, MKV, MOV, M4V, WebM, 3GP, AVI, FLV, WMV, MPG, M2TS, VOB, OGV… play like songs. In the *Video clip* tab, MP4, MKV, MOV, M4V, WebM and 3GP files show their own picture (H.264, VP9 or AV1), in sync with the music; the others play their sound.
- **Double-click in your file manager**: the file opens in the *Opened files* tab of the running window, and the next ones join it.
- **Tabs, playlists and queue**: drag and drop everywhere, reorder tracks and tabs with the mouse, the same track can appear twice in a playlist. Playlists have their own search, and the open list follows the track playing. A playlist's … menu › *Replace with my local files* swaps its YouTube Music tracks for the same songs from your library, so they play offline and in full quality. Playlists sort by title, artist, album or duration like the library, *Find duplicates…* clears repeated tracks (after asking) and keeps the best copy of each (FLAC rather than MP3, the higher bit rate, a file rather than its YouTube Music twin; a video file is never taken for a song), an empty playlist fills itself from a pasted YouTube Music, YouTube or Spotify link, and Settings can delete every playlist at once (asked twice).
- **Import and export**: playlists written by other players (VLC, Winamp, foobar2000, Windows Media Player… in M3U or M3U8) open in Chud Music, several at once. Yours go out as M3U8, for any player, or as JSON, which keeps everything (YouTube Music tracks, smart playlist rules) for another computer.
- **Smart playlists**: rules on genre, artist, year, plays, date added, last played, duration…, with exclusions, order and a maximum; they update by themselves. Never played, Rediscover, Recently added and Most played are ready-made. Any playlist can have its own cover image (right-click).
- **Your files are never modified or deleted.** Removing a track from the library does not touch the disk.

<img src="images/library.png" alt="The library: titles, artists, albums, formats" width="900">

### YouTube Music, no account
Search tracks, albums and artists (in your own language and country), start a mix: playback goes through **YouTube's official player**, shown inside the app. No Google sign-in, no download, no stream extraction. An ad blocker (uBlock Origin filter lists, updated automatically) can be turned on or off in the settings. Subtitles are always off. While the player is small, YouTube is asked for 480p at most (sharper would not show, and it saves bandwidth). **New mix** draws another list from the radios of several tracks close to the first one, at most three tracks per artist: a different mix each time, in the same mood. A right-click on one of your own files › *Start mix (Online)* finds the same song on YouTube Music and starts its mix.

**Paste a YouTube or Spotify link** (track, album or playlist) into the search box: Chud Music finds the same music on YouTube Music, ready to play or to save as a playlist. Artist and album names of YouTube Music tracks open their pages in the app, and a right-click on one of your own files finds its artist on YouTube Music. An artist you never want to hear can be hidden (right-click › *Hide artist*): it leaves searches and mixes, and comes back from Settings.

When the window is narrow, the YouTube player moves into the player bar: the controls stay exactly where they are, and above them you get the **synced lyrics** or, when there are none, the **track card** (artist, album, your listening history, and links to learn more about the artist on YouTube Music, Wikipedia, Grokipedia, Last.fm and Discogs).

### Radio from all over the world
Tens of thousands of stations by country, most listened first, thanks to the open directory [Radio Browser](https://www.radio-browser.info). Search, favorites on top, and the title on air when the station broadcasts it. **Rewind**: the last 30 minutes stay in memory, so you can go back to what you missed and return to live, and a paused station goes on where you left it. **Record**: one click saves what you hear, as the station broadcasts it (no re-encoding), into your Music folder. All of this works whatever the station broadcasts in: MP3, AAC, Ogg, Opus or FLAC. A station that drops out is tuned in again by itself.

<img src="images/radio.png" alt="Radio: countries, stations and favorites" width="900">

### Synced lyrics
The lyrics of the track playing, synced line by line when available, thanks to [LRCLIB](https://lrclib.net). Otherwise the app says so and lets you search by hand. When one of your files has lyrics, a **Synced Lyrics** or **Lyrics** button appears in the player bar.

### Video clip tab
Right-click a track › *Open the video clip* (or the clip button left of Shuffle): the music plays big in its own tab, with its lyrics on the right, or below in *Large* mode, and a full-screen button: full screen stays on from one track to the next, whether it is a YouTube video or one of your files. The picture always fits the window, also on displays scaled to 125 % or 150 %. YouTube Music songs play as their official music video when one exists. Your video files show their own picture; your songs show their cover, the artist's picture from YouTube Music, or a looping VHS tape. The next tracks stay in the same layout. A picture effect (VHS, Glitch, CRT, Noir or Neon) can be added to covers and pictures. In a narrow window, the lyrics go below the picture and the tab scrolls.

<img src="images/clip.png" alt="The video clip tab: the cover with the VHS effect, the lyrics on the right" width="900">

### MilkDrop visualizer
Hundreds of MilkDrop presets (butterchurn) reacting to the music, full screen if you like, with automatic cycling.

<img src="images/visualizer.png" alt="The MilkDrop visualizer" width="900">

### And also
- **10-band equalizer** with preamp, presets (Rock, Pop, Jazz, Vocals…) and your own settings.
- **Listening statistics**: listening time, streaks, favorite hours and days, top tracks, artists and albums, sources.
- **Mini player**, always on top, cover and controls only.
- **Gapless playback**, **crossfade** (1 to 12 s, optional) and **volume normalisation** (ReplayGain) for your files.
- **Sleep timer**: after a while, at the end of the track or of the album.
- **Resume**: the last track, its position and the queue come back at the next start.
- **Playback speed** from 0.5× to 2× (pitch kept), for your files and YouTube Music.
- **Home your way**: a Random shelf drawn at each launch (or again with one click), a big LCD clock, a right-click to take a track out of *Recently played* or *Recently added*, and each section can be hidden in Settings.
- **Media keys** (play, next, previous) and buttons in the Windows taskbar thumbnail.
- **Audio output choice** (headphones, speakers, audio interface) in the settings or with a right-click on the volume.
- **10 interface languages**, the system's by default.
- **Adjustable interface size**, and a layout that adapts to narrow windows and portrait screens.
- **Updates**: the app tells you when a new version is published here (the check can be turned off).

<p align="center">
  <img src="images/equalizer.png" alt="The 10-band equalizer" width="640">
  <img src="images/mini-player.png" alt="The mini player" width="200">
</p>

## Five skins

*Chud Nocturne* (dark, LCD green, above), *Cassette 98* (bevelled plastic, the '90s), *Aqua Glow* (midnight-blue glass, the 2000s), *Platine* (light grey, the most readable) and *Signal* (graphite, old-monitor glitches, ASCII, dithering, a glitchy timecode clock and glitchy player buttons). Accent color of your choice, and three effect levels: full, reduced or off.

| Cassette 98 | Aqua Glow |
|---|---|
| <img src="images/skin-cassette.png" alt="Cassette 98 skin"> | <img src="images/skin-aqua.png" alt="Aqua Glow skin"> |
| **Platine** | **Signal** |
| <img src="images/skin-platine.png" alt="Platine skin"> | <img src="images/skin-signal.png" alt="Signal skin"> |

## Installation

### Windows
1. Download `Chud-Music-Setup-x.y.z.exe` from the [latest release](https://github.com/BigFatDeuce/Chud-Music/releases/latest) and run it. The installer speaks your system's language.
2. The installer is not code-signed: Windows SmartScreen may show "Windows protected your PC". Click **More info**, then **Run anyway**.
3. Choose the installation folder. No administrator rights are needed by default.

Updates then happen from inside the app, in one click. Your data is kept.

**Portable** (`…-Portable.exe`): runs without installing, from any folder or a USB stick. The **zip** is the same app, unpacked: extract it and run `Chud Music.exe`. Neither registers file associations. Your playlists and settings are stored in your user profile in every case, so switching between them keeps your data.

### Linux
**AppImage** (any distribution, updates itself):
```bash
chmod +x Chud-Music-*-x86_64.AppImage
./Chud-Music-*-x86_64.AppImage
```
At its first start, the AppImage adds itself to the applications menu (with its icon, so it can be pinned to the taskbar); if an AppImage manager already made a launcher for it, that one is completed instead. It works with FUSE 3, which current distributions already have (`libfuse2` is no longer needed).

**rpm** (Fedora, openSUSE, RHEL…):
```bash
sudo dnf install ./Chud-Music-*-x86_64.rpm
```
**deb** (Debian, Ubuntu, Mint…):
```bash
sudo apt install ./Chud-Music-*-amd64.deb
```
Both install Chud Music in `/opt/Chud Music`, add it to the applications menu and as the `chud-music` command. Uninstalling (`sudo dnf remove chud-music`, `sudo apt remove chud-music`) keeps your playlists and settings.

**tar.gz**: extract it anywhere and run `chud-music` from the extracted folder.

Tested on Fedora 45 (AppImage, rpm, tar.gz). The deb is built from the same files but was not tried on a Debian-based system.

## Privacy

- **No account, no telemetry, no statistics sent anywhere.** Your library, playlists, settings and listening statistics stay on your computer.
- Chud Music only goes online for what you use:
  YouTube (search and official player, when you open YouTube Music),
  Spotify's public embed page (only when you paste a Spotify link, to read the track names),
  Radio Browser (station list) and the station you pick,
  LRCLIB (lyrics),
  Deezer and iTunes (only when you start *Find missing covers*: the artist, album and title of the files without cover),
  uBlock Origin filter lists (if the ad blocker is on),
  GitHub (update check, can be turned off).
- To animate its little spectrum while YouTube plays, the app measures the sound levels of the official player; playback is not changed and nothing is recorded.
- App data: `%APPDATA%\Chud Music` on Windows, `~/.config/Chud Music` on Linux. The database is copied once a week, and before every change of its format; if it is ever found damaged, the app goes back to the last good copy by itself and tells you.

## Building from source

You need [Node.js](https://nodejs.org) 22.12 or later and npm.

```bash
npm ci
npm run dev          # run from source
npm run dist:win     # Windows packages in dist/
npm run dist:linux   # Linux packages in dist/ (on Linux)
```

FFmpeg is built separately by `scripts/build-ffmpeg.sh` (on Fedora, WSL works), into `build/vendor/`; without it the packages are built without FFmpeg, and formats Chromium cannot play (ALAC, WMA…) are not available. The tests (`npm run test:unit`, `npm run test:e2e`) need the test tracks made by `npm run test:fixtures` (needs `ffmpeg` on the PATH).

## License

© 2026 BigFatDeuce. The code is free software under the GPL-3.0-or-later (see [LICENSE](LICENSE)). Third-party components keep their own licences.

## Licenses and credits

Chud Music is built on open-source software, shipped with their licenses (`THIRD-PARTY-NOTICES.txt` in the app folder):

- [FFmpeg](https://ffmpeg.org) (LGPL 2.1 or later), built without any external library, as a separate, replaceable program. Its exact source code is attached to every release.
- [Electron](https://www.electronjs.org) and Chromium, [React](https://react.dev), [Motion](https://motion.dev), [Lucide](https://lucide.dev), [three.js](https://threejs.org).
- [butterchurn](https://github.com/jberg/butterchurn) and its MilkDrop presets, [music-metadata](https://github.com/Borewit/music-metadata), [YouTube.js](https://github.com/LuanRT/YouTube.js), [Ghostery adblocker](https://github.com/ghostery/adblocker) (MPL 2.0) with the [uBlock Origin](https://github.com/uBlockOrigin/uAssets) lists (GPL v3, downloaded by the app).
- Effects from [Canvas UI](https://canvasui.dev) (MIT + Commons Clause).
- Inter, Space Grotesk and VT323 fonts (SIL Open Font License).
- Data: [Radio Browser](https://www.radio-browser.info), [LRCLIB](https://lrclib.net).

Chud Music is not affiliated with or endorsed by YouTube, Google or Spotify. YouTube is a trademark of Google LLC; Spotify is a trademark of Spotify AB.
