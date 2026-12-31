# The purpose of this file is to define the Nix dev shell with .NET 8, Node 22, CSharpier, PostgreSQL, Impeccable, and Chromium on Linux.

{ inputs, ... }:
{
  perSystem = { config, pkgs, ... }:
    let
      impeccable = pkgs.callPackage ./impeccable.nix { };
    in
    {
      packages.impeccable = impeccable;

      devShells.default = pkgs.mkShell {
        packages = with pkgs; [
          dotnet-sdk_8
          nodejs_22
          typescript-language-server
          csharpier
          postgresql
          impeccable
        ] ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux [
          pkgs.chromium
        ];

        DOTNET_CLI_TELEMETRY_OPTOUT = "1";
        DOTNET_NOLOGO = "1";

        # IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
        # Pin Impeccable to the Nix store binary and Chromium so skill launchers
        # never download executables into ~/.impeccable/bin at runtime.
        IMPECCABLE_BIN = "${impeccable}/bin/impeccable";
        IMPECCABLE_BROWSER = pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux "${pkgs.chromium}/bin/chromium";
        IMPECCABLE_NO_UPDATE_CHECK = "1";
        DO_NOT_TRACK = "1";

        shellHook = ''
          ${config.pre-commit.installationScript}
          if [ -d .git ] || [ -f .git ]; then
            mkdir -p .agent/skills
            ln -sfn "${inputs.impeccable-src}/.agent/skills/impeccable" .agent/skills/impeccable
          fi
          echo "C# & TypeScript Development Environment Activated"
        '';
      };
    };
}
