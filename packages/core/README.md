# @simway/spica

The Open Domain Model and Projection Toolchain for Spec-Driven Development.

Spica validates Open ADM models offline and projects them into deterministic
Mermaid, C4, OpenAPI, Kiro, and DDD outputs.

## Quickstart

```bash
npx -y @simway/spica@0.0.19-alpha new ECommerce
npx -y @simway/spica@0.0.19-alpha validate .spica/ECommerce.adm.json
npx -y @simway/spica@0.0.19-alpha build .spica/ECommerce.adm.json -o dist/spica
npx -y @simway/spica@0.0.19-alpha share .spica/ECommerce.adm.json
npx -y @simway/spica@0.0.19-alpha skill install --agent claude --local
```

For the full documentation, visit <https://spica.simway.io>.
