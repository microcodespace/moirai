import catalogJson from '../data/catalog.json';
import { validateCatalog } from '../lib/graph';

const result = validateCatalog(catalogJson);

if (!result.valid) {
  console.error(`Catalog validation failed (${result.issues.length} issue(s)):`);
  for (const issue of result.issues) {
    console.error(`  - ${issue.path}: ${issue.message}`);
  }
  process.exit(1);
}

console.log(
  `Catalog valid: ${result.stats.nodeCount} nodes, ${result.stats.edgeCount} relationships.`,
);
for (const [domain, count] of Object.entries(result.stats.domainCounts)) {
  console.log(`  ${domain}: ${count}`);
}
