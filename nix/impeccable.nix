# The purpose of this file is to package the pinned pbakaus/impeccable CLI engine binary for all supported Nix flake systems.

{ pkgs }:

let
  version = "0.1.57";

  targets = {
    x86_64-linux = {
      asset = "impeccable-linux-x64";
      sha256 = "1517e176bb5c6ffe4cbec115daf160d5bb993fc612d3fba942ab873de1eb5f3a";
    };
    aarch64-linux = {
      asset = "impeccable-linux-arm64";
      sha256 = "49061c2d74369e7c86896f0e4a1ee78481c2640f11cfd8c963c9293980c09f99";
    };
    x86_64-darwin = {
      asset = "impeccable-darwin-x64";
      sha256 = "c25e4df20461439e8febfb9b7c257e5792699b2217bb3c664a2cf44577e49d3d";
    };
    aarch64-darwin = {
      asset = "impeccable-darwin-arm64";
      sha256 = "3ce4718bc8d239c6f270d37efec5d137fe106d83875b7e69591d48517ece15cf";
    };
  };

  system = pkgs.stdenv.hostPlatform.system;
  target = targets.${system} or (throw "Unsupported system for impeccable: ${system}");

  binary = pkgs.fetchurl {
    url = "https://github.com/pbakaus/impeccable/releases/download/engine-v${version}/${target.asset}";
    sha256 = target.sha256;
  };
in
pkgs.stdenvNoCC.mkDerivation {
  pname = "impeccable";
  inherit version;
  dontUnpack = true;
  dontBuild = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 ${binary} $out/bin/impeccable
    runHook postInstall
  '';

  meta = {
    description = "Impeccable design CLI and slop detector for AI coding agents";
    homepage = "https://github.com/pbakaus/impeccable";
    license = pkgs.lib.licenses.asl20;
    mainProgram = "impeccable";
  };
}
