import { moneyContext, MoneyPageMessage } from '../money-page';
import { IpdDashboard } from './ipd-dashboard';
import { loadIpdPage } from './ipd-load';

export const dynamic = 'force-dynamic';
const TITLE = 'Monitor IPD';

/** Monitor IPD: stored IP REP / Statement rows by วันจำหน่าย, names live from HOSxP; members given the page or Smart Money managers. */
export default async function IpdPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const context = await moneyContext({ page: 'ipd' });
  if (!context.ok) return <MoneyPageMessage title={TITLE} reason={context.reason} />;
  const data = await loadIpdPage(context.database, context.session, await searchParams);
  if (!data.loaded) return <MoneyPageMessage title={TITLE} reason="forbidden" />;
  return <IpdDashboard start={data.start} end={data.end} presets={data.presets} canManage={context.manages}
    summary={data.loaded.summary} overview={data.loaded.overview} daily={data.loaded.daily} updatedAt={data.loaded.updatedAt} names={data.loaded.names} />;
}
