# Syncro Platform

Open-source party-game portal shell built on **[Syncro](https://github.com/karolangrys/syncro)** (.NET 10 + SignalR + React + Tailwind).

## Features
- **Zero-account guest play:** Nickname + custom avatar & color persisted in `localStorage`, backed by HTTP-only guest identity cookies and SignalR JWTs.
- **Multi-game rooms:** Create a room or share a `/join/:inviteCode` link on Discord — switch games and tweak round settings live between rounds without recreating the room.
- **Social room controls:** Room ownership transfer (`TransferHost`), player kick/ban, real-time room text chat, floating emoji reactions, and synthesized Web Audio SFX with global mute.
- **Bilingual (`PL` / `EN`) & Responsive:** Designed for both desktop browsers and mobile phones.
- **Composable Submodule Architecture:** Exports `SyncroPlatform.Submodule.props` (.NET) and `@syncro/platform-web` (`<SyncroPlatformApp games={[...]} />`) so private game repositories (e.g. `syncro-games`) can plug in custom games without forking.

## Local Development (No Docker Required)

```bash
# Clone with nested Syncro submodule
git clone --recurse-submodules https://github.com/karolangrys/syncro-platform.git
cd syncro-platform

# Terminal 1 — Start AllInOne .NET backend (InMemory mode on http://localhost:5000)
dotnet run --project apps/SyncroPlatform.Host

# Terminal 2 — Start Vite React frontend (http://localhost:5173)
pnpm install
pnpm dev
```

## Production / Redis Stack

```bash
docker compose up --build
# Open http://localhost:5002
```

## License

Released under the [MIT License](LICENSE).
