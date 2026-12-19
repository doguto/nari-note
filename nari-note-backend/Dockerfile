# global.json の SDK と同じ版にする（版が違うと global.json を満たせず restore できない）
FROM mcr.microsoft.com/dotnet/sdk:9.0.320 AS base

WORKDIR /app

COPY global.json nari-note-backend.csproj ./
RUN dotnet restore

COPY . .

EXPOSE 5243
