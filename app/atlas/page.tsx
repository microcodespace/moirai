import { MoiraiWorkspace } from '@/components/MoiraiWorkspace';
import { computeAtlasLayout, computeSpatialAtlasLayout, loadCatalog } from '@/lib/graph';

export const metadata = {
  title: 'MOIRAI Atlas — Interactive Technology Graph',
  description:
    'Navigate 68 interconnected technologies across hardware, operating systems, software, AI, databases, networking, cloud, and robotics.',
};

export default function AtlasPage() {
  const catalog = loadCatalog();
  const layout = computeAtlasLayout(catalog.nodes);
  const spatialLayout = computeSpatialAtlasLayout(catalog.nodes);

  return <MoiraiWorkspace catalog={catalog} layout={layout} spatialLayout={spatialLayout} />;
}
