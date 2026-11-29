FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props SyncroPlatform.Submodule.props global.json ./
COPY lib/syncro/Syncro.Submodule.props lib/syncro/
COPY lib/syncro/src/Syncro.Abstractions/Syncro.Abstractions.csproj lib/syncro/src/Syncro.Abstractions/
COPY lib/syncro/src/Syncro.Server/Syncro.Server.csproj lib/syncro/src/Syncro.Server/
COPY lib/syncro/src/Syncro.Persistence.Redis/Syncro.Persistence.Redis.csproj lib/syncro/src/Syncro.Persistence.Redis/
COPY src/SyncroPlatform.Abstractions/SyncroPlatform.Abstractions.csproj src/SyncroPlatform.Abstractions/
COPY src/SyncroPlatform.Server/SyncroPlatform.Server.csproj src/SyncroPlatform.Server/
COPY src/SyncroPlatform.Games.Demo/SyncroPlatform.Games.Demo.csproj src/SyncroPlatform.Games.Demo/
COPY apps/SyncroPlatform.Host/SyncroPlatform.Host.csproj apps/SyncroPlatform.Host/

RUN dotnet restore apps/SyncroPlatform.Host/SyncroPlatform.Host.csproj

COPY lib/syncro/src/ lib/syncro/src/
COPY src/ src/
COPY apps/SyncroPlatform.Host/ apps/SyncroPlatform.Host/

RUN dotnet publish apps/SyncroPlatform.Host/SyncroPlatform.Host.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "SyncroPlatform.Host.dll"]
