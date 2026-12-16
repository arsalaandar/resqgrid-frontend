import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { IncidentDrawer, IncidentRows } from "../components/Incidents";
import { ErrorNote, Notice, Pager } from "../components/ui";
import { api } from "../lib/client";
import { useFetch } from "../lib/hooks";
import type { AnyIncident, IncidentSummary } from "../lib/types";

const LIMIT = 20;

function IncidentListPage({
  title,
  intro,
  endpoint,
  empty,
}: {
  title: string;
  intro: string;
  endpoint: string;
  empty: string;
}) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<AnyIncident | null>(null);
  const location = useLocation();
  const justReported = (location.state as { justReported?: number } | null)?.justReported;

  const { data, error, loading, reload } = useFetch(
    () => api<IncidentSummary[]>(endpoint, { query: { limit: LIMIT, offset } }),
    [endpoint, offset],
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="h1">{title}</h1>
          <p className="muted">{intro}</p>
        </div>
        <Link to="/report/new" className="btn btn-primary">
          Report an incident
        </Link>
      </div>

      {justReported && <Notice>Incident #{justReported} was reported with its photos.</Notice>}
      <ErrorNote message={error} />
      {error && (
        <button type="button" className="btn btn-quiet" onClick={reload}>
          Try again
        </button>
      )}

      {loading && !data && <p className="muted">Loading incidents</p>}

      {data && data.length === 0 && offset === 0 && (
        <div className="panel pad empty">
          <p>{empty}</p>
        </div>
      )}

      {data && data.length > 0 && (
        <>
          <IncidentRows items={data} onOpen={setOpen} />
          <Pager offset={offset} limit={LIMIT} count={data.length} onChange={setOffset} />
        </>
      )}

      {open && <IncidentDrawer incident={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}

export function MyReportsPage() {
  return (
    <IncidentListPage
      title="My reports"
      intro="Incidents you have reported. A draft needs at least 3 photos before officials can see it."
      endpoint="/api/v1/incidents/my"
      empty="You haven't reported an incident yet."
    />
  );
}

export function AssignedPage() {
  return (
    <IncidentListPage
      title="Assigned to me"
      intro="Reported incidents in your assigned district and tehsil, newest first."
      endpoint="/api/v1/incidents/assigned"
      empty="No incidents have been reported in your area."
    />
  );
}