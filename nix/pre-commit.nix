{
  perSystem = { pkgs, ... }: {
    pre-commit.settings = {
      hooks = {
        # General file hygiene
        trim-trailing-whitespace.enable = true;
        end-of-file-fixer.enable = true;
        check-yaml.enable = true;

        # Nix formatting
        nixpkgs-fmt.enable = true;

        # C# Formatting
        csharpier = {
          enable = true;
          name = "csharpier";
          entry = "${pkgs.csharpier}/bin/dotnet-csharpier";
          files = "\\.(cs)$";
          language = "system";
        };

        # Frontend (TypeScript / React / CSS) formatting & linting
        prettier = {
          enable = true;
          files = "\\.(js|jsx|ts|tsx|css|json|md)$";
        };

        eslint = {
          enable = true;
          name = "eslint";
          entry = "bash -c 'cd frontend && ./node_modules/.bin/eslint \"\${@#frontend/}\"' --";
          files = "^frontend/.*\\.(js|jsx|ts|tsx)$";
          language = "system";
        };
      };
    };
  };
}
