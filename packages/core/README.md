# @simway/spica

The Open Domain Model and Projection Toolchain for Spec-Driven Development.

Spica validates Open ADM models offline and projects them into deterministic
Mermaid, C4, OpenAPI, Kiro, and DDD outputs.

## Quickstart

### Standalone Binary (No Node.js required)

```bash
# macOS / Linux
curl -fsSL https://spica.simway.io/install.sh | bash

# Homebrew
brew install sim-way/tap/spica
```

```powershell
# Windows (PowerShell)
irm https://spica.simway.io/install.ps1 | iex

# Windows (Scoop; replace the tag to choose a different release)
scoop install https://github.com/sim-way/spica/releases/download/v0.0.19-alpha/spica.json
```

```bash
spica --version
spica new ECommerce
spica validate .spica/ECommerce.adm.json
```

### Node.js (`npx`)

```bash
npx -y @simway/spica@0.0.19-alpha new ECommerce
npx -y @simway/spica@0.0.19-alpha validate .spica/ECommerce.adm.json
npx -y @simway/spica@0.0.19-alpha build .spica/ECommerce.adm.json -o dist/spica
npx -y @simway/spica@0.0.19-alpha share .spica/ECommerce.adm.json
npx -y @simway/spica@0.0.19-alpha skill install --agent claude --local
```

No Node.js or terminal? Use the interactive visual studio at <https://spica.simway.io> to design, validate, and export models directly in your browser.
