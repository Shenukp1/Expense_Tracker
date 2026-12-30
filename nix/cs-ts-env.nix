# The purpose of this file is to define the Nix dev shell with .NET 8, Node 22, CSharpier, and PostgreSQL.

{
  perSystem = { config, pkgs, ... }: {
    devShells.default = pkgs.mkShell {
      packages = with pkgs; [
        dotnet-sdk_8
        nodejs_22
        typescript-language-server
        csharpier
        postgresql
      ];

      DOTNET_CLI_TELEMETRY_OPTOUT = "1";
      DOTNET_NOLOGO = "1";

      shellHook = ''
        ${config.pre-commit.installationScript}
        echo "C# & TypeScript Development Environment Activated"
      '';
    };
  };
}
