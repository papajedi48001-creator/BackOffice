import { isAdmin } from '@backoffice/core';
import { moneyContext, MoneyPageMessage } from '../money-page';
import { PhysioDashboard } from './physio-dashboard';
import { loadPhysioPage } from './physio-load';

export const dynamic = 'force-dynamic';

/** Monitor กายภาพบำบัด: แผนก 015 read live from HOSxP (read only) for the chosen range; members given the page or Smart Money managers. */
export default async function PhysioPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const context = await moneyContext({ page: 'physio' });
  if (!context.ok) return <MoneyPageMessage title="Monitor กายภาพบำบัด" reason={context.reason} />;
  const data = await loadPhysioPage(context.database, await searchParams);
  return <PhysioDashboard start={data.start} end={data.end} presets={data.presets} afterFrom={data.afterFrom} showConnectionLink={isAdmin(context.session)} outcome={data.outcome} satisfaction={data.satisfaction} />;
}
