import { loadCatalog } from '@/lib/graph';
import { LandingPage } from '@/components/landing/LandingPage';

export default function RootLandingPage() {
  const catalog = loadCatalog();
  return <LandingPage catalog={catalog} />;
}
