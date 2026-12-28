import { loadCatalog } from '@/lib/graph';
import { HomeWorkspace } from '@/components/home/HomeWorkspace';

export const metadata = {
  title: 'MOIRAI Workspace Home',
  description:
    'Resume your recent technology explorations, guided signal walkthroughs, and saved laboratory runs.',
};

export default function HomeWorkspacePage() {
  const catalog = loadCatalog();
  return <HomeWorkspace catalog={catalog} />;
}
