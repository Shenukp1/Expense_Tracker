{
  perSystem = { pkgs, ... }: {
    devShells.default = pkgs.mkShell {
      packages = with pkgs; [
        dotnet-sdk_8
        nodejs_22
        typescript-language-server
      ];

      DOTNET_CLI_TELEMETRY_OPTOUT = "1";
      DOTNET_NOLOGO = "1";

      shellHook = ''
        echo "C# & TypeScript Development Environment Activated"
      '';
    };
  };
}
