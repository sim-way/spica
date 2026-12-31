<p align="center">
  <img src="apps/web/public/spica-full-logo.svg" alt="Spica" width="700" />
</p>

# Spica (@simway/spica)

**Open Domain Model and Projection Toolchain for SDD. Deterministic domain guardrails for AI coding agents. Build real systems, [not AI slop](https://www.slopmanifesto.com/).**

[![npm version](https://img.shields.io/npm/v/@simway/spica.svg)](https://registry.npmjs.org/@simway/spica)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Agent ready](https://img.shields.io/badge/agent-ready-blue.svg)](#)

## Why do I need this?

AI coding agents generate code in seconds, but without domain guardrails they
produce [architectural slop](https://www.slopmanifesto.com/) — hallucinating
invalid states, circular dependencies, and corrupting business rules. Common failures include
shipping before payment, negative balances, and broken status
transitions.

Spica checks your domain rules and state machines offline before code is written,
ensuring your AI builds clean, production-grade systems instead of slop.

## When to Use Spica (and When NOT To)

**Use Spica if:** Complex business rules, state machines, financial or transactional logic, or teams wanting reproducible agent boundaries.

**Do NOT use Spica if:** Simple CRUD apps, blogs, static marketing sites, or applications with zero lifecycle states.

## Try it in 30 Seconds

### Option 1: Standalone Binary (No Node.js required)

For Python, Go, Rust, Java, C++, and minimal container environments without Node.js:

```bash
# macOS / Linux (installs to ~/.local/bin/spica or /usr/local/bin/spica as root)
curl -fsSL https://spica.simway.io/install.sh | bash

# macOS / Linux (Homebrew)
brew install sim-way/tap/spica
```

```powershell
# Windows (PowerShell)
irm https://spica.simway.io/install.ps1 | iex

# Windows (Scoop)
scoop install https://github.com/sim-way/spica/releases/download/v0.0.19-alpha/spica.json
```

Replace `v0.0.19-alpha` with the desired release tag when installing another version.

```bash
# 1. Verify installation (zero Node.js required)
spica --version

# 2. Create a domain-model shell
spica new ECommerce

# 3. Check the domain model
spica validate .spica/ECommerce.adm.json
```

### Option 2: Node.js (`npx`, requires Node.js 20+)

`new` creates a sample domain-model shell. Add more domain rules as needed, then validate.

```bash
# 1. Create a domain-model shell
npx -y @simway/spica new ECommerce

# 2. Check the domain model
npx -y @simway/spica validate .spica/ECommerce.adm.json
```

### Option 3: Zero-Install Browser Studio

No Node.js or terminal? Use the interactive visual studio at [spica.simway.io](https://spica.simway.io) to design, validate, and export models directly in your browser.

## 🤖 Works with Any AI Coding Agent

Before writing or modifying business logic, check the domain model in
`.spica/` and run `npx -y @simway/spica validate`. Never write code against
invalid domain states.

- [Report an issue](https://github.com/sim-way/spica/issues)
- [Apache-2.0 License](LICENSE)
