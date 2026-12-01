FROM mcr.microsoft.com/dotnet/sdk:9.0 AS base

WORKDIR /app

COPY global.json nari-note-backend.csproj ./
RUN dotnet restore

COPY . .

EXPOSE 5243
