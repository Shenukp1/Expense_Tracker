{
  description = "Modular C# and TypeScript development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    git-hooks-nix.url = "github:cachix/git-hooks.nix";
    impeccable-src = {
      url = "github:pbakaus/impeccable/skill-v4.13.22";
      flake = false;
    };
  };

  outputs = inputs@{ flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" "x86_64-darwin" ];

      imports = [
        inputs.git-hooks-nix.flakeModule
        ./nix/cs-ts-env.nix
        ./nix/pre-commit.nix
      ];
    };
}
