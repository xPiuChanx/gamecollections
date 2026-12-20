# Privat Backloggd

ich möchte eine website oder ein tool um meine videospiele zu kategoriesieen

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://gamecollections.lovable.app

## IGDB-Cover

Für die automatische Videospiel-Coversuche eine Anwendung in der
[Twitch Developer Console](https://dev.twitch.tv/console/apps) registrieren.
Die Client-ID und das generierte Client-Secret in den Lovable-Projektsecrets
als `IGDB_CLIENT_ID` und `IGDB_CLIENT_SECRET` hinterlegen. Die Suche läuft
über den Server. Ohne diese Angaben oder bei einem Ausfall wird Wikipedia
verwendet. Bereits gespeicherte Cover bleiben erhalten.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/06e605ca-9e4c-5eed-b2cf-ee19dc789201).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
