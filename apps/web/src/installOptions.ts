export interface InstallOption {
  id: string;
  platform: string;
  badge: string;
  command: string;
  note: string;
}

export const INSTALL_TAB_ID = "install-cli";
export const INSTALL_TAB_LABEL = "⬇️ No Node.js? Install standalone binary";

export const BROWSER_QUICKSTART_TEXT =
  "No Node.js or terminal? Use the interactive visual studio at spica.simway.io to design, validate, and export models directly in your browser.";

export const STANDALONE_INSTALL_OPTIONS: InstallOption[] = [
  {
    id: "unix-curl",
    platform: "macOS & Linux (Shell)",
    badge: "Zero Node.js",
    command: "curl -fsSL https://spica.simway.io/install.sh | bash",
    note: "Auto-detects OS/arch (x64 & arm64), verifies SHA-256 checksum, and installs to ~/.local/bin/spica (or /usr/local/bin/spica as root)."
  },
  {
    id: "homebrew",
    platform: "macOS & Linux (Homebrew)",
    badge: "Homebrew Tap",
    command: "brew install sim-way/tap/spica",
    note: "Installs the precompiled standalone binary via the official sim-way/tap formula."
  },
  {
    id: "windows-ps",
    platform: "Windows (PowerShell)",
    badge: "Zero Node.js",
    command: "irm https://spica.simway.io/install.ps1 | iex",
    note: "Downloads spica-windows-x64.zip, verifies SHA-256 checksum, and installs to %LOCALAPPDATA%\\Spica\\bin\\spica.exe."
  },
  {
    id: "windows-scoop",
    platform: "Windows (Scoop)",
    badge: "Scoop Manifest",
    command: "scoop install https://github.com/sim-way/spica/releases/download/v0.0.19-alpha/spica.json",
    note: "Uses the versioned Windows Scoop manifest attached to each GitHub Release. Replace v0.0.19-alpha with the desired release tag."
  }
];

export const STANDALONE_VERIFY_COMMANDS = [
  "spica --version",
  "spica new ECommerce",
  "spica validate .spica/ECommerce.adm.json",
  "spica build .spica/ECommerce.adm.json"
].join("\n");

export const NPX_QUICKSTART_COMMANDS = [
  "npx -y @simway/spica new ECommerce",
  "npx -y @simway/spica validate .spica/ECommerce.adm.json"
].join("\n");
