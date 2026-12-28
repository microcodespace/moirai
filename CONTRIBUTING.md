# Contributing to MOIRAI

Thank you for helping improve MOIRAI. Contributions to the technology catalog, relationship explanations, accessibility, and graph algorithms are welcome.

## Adding a technology node

Edit `data/catalog.json` and append an entry to `"nodes"`:

```json
{
  "id": "unique-kebab-case-id",
  "name": "Canonical Technology Name",
  "aliases": ["Acronym", "Common Alternative"],
  "domain": "hardware",
  "layer": 2,
  "summary": "A concise, neutral two-sentence technical description with no hype.",
  "sources": [
    {
      "label": "Official Specification or Documentation",
      "url": "https://example.org/docs",
      "publisher": "Standards Body or Maintainer"
    }
  ]
}
```

Rules enforced by `npm run validate:catalog`:
- `id` must be unique and lowercase kebab-case.
- `domain` must be one of: `hardware`, `os`, `software`, `ai`, `databases`, `networking`, `cloud`, `robotics`.
- `layer` must be an integer from `0` (physical/foundational) to `5` (high-level orchestration/applications).
- `summary` must be concise and factual (at least 20 characters).
- Every node must include at least one real, authoritative `http`/`https` source link. Never invent citations or URLs.

## Adding a relationship edge

Append an entry to `"edges"` in `data/catalog.json`:

```json
{
  "id": "e-source-target-short",
  "source": "source-node-id",
  "target": "target-node-id",
  "type": "uses",
  "explanation": "One clear sentence describing how source relates to target."
}
```

Rules:
- Both `source` and `target` must reference existing node IDs.
- No self-loops or duplicate `(source, type, target)` triples.
- Choose the most accurate relationship type rather than defaulting everything to a generic dependency:
  `implements`, `executes_on`, `transforms_into`, `abstracts`, `enables`, `uses`, `communicates_via`, `orchestrates`, `stores_with`, `controls`.

## Verification before submitting a pull request

```bash
npm run validate:catalog
npm test
npm run lint
npm run build
```
