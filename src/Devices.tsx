import { useRef, useState } from 'react';
import { formatDate } from './api';
import type { Api, Loan } from './api';
import { useLoad } from './useLoad';

type Props = { api: Api; signedIn: boolean; canReserve: boolean };

const countText = (n: number | null | undefined) => (n === null || n === undefined ? 'Count unavailable' : n === 0 ? 'None free' : `${n} free`);

export function Devices({ api, signedIn, canReserve }: Props) {
  const devices = useLoad(api.listDevices, [api]);
  const availability = useLoad(() => (signedIn ? api.getAvailability() : Promise.resolve(undefined)), [api, signedIn]);
  const [reserved, setReserved] = useState<Loan | undefined>();
  const [busy, setBusy] = useState<string | undefined>();
  const [problem, setProblem] = useState<{ modelId: string; message: string } | undefined>();
  // One key per attempt at a model, kept until it succeeds, so a retry can never create a second loan
  const keys = useRef(new Map<string, string>());

  async function reserve(modelId: string) {
    const key = keys.current.get(modelId) ?? crypto.randomUUID();
    keys.current.set(modelId, key);
    setBusy(modelId);
    setProblem(undefined);
    try {
      setReserved(await api.reserve(modelId, key));
      keys.current.delete(modelId);
      void availability.reload();
    } catch (e) {
      setProblem({ modelId, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(undefined);
    }
  }

  if (devices.error) return <p className="notice notice--error" role="alert">Devices could not be loaded: {devices.error}</p>;
  if (!devices.data) return <p className="quiet">Loading devices…</p>;

  const deviceName = (modelId: string) => {
    const d = devices.data?.find((m) => m.id === modelId);
    return d ? `${d.brand} ${d.model}` : modelId;
  };

  return (
    <section aria-labelledby="devices-heading">
      <h2 id="devices-heading">Devices you can borrow</h2>
      <p className="lede">
        {signedIn ? 'Loans last two days. Reserve a device, then collect it from the IT desk.' : 'Sign in to see how many of each device are free and to reserve one.'}
      </p>

      {reserved && (
        <div className="slip" role="status">
          <p className="slip__title">Reserved: {deviceName(reserved.modelId)}</p>
          <p>Collect it from the IT desk. It is due back <strong>{formatDate(reserved.dueAt)}</strong>.</p>
          <p className="quiet">Unit {reserved.deviceId}</p>
        </div>
      )}
      {availability.error && <p className="notice">Free counts could not be loaded: {availability.error}</p>}

      <ul className="devices">
        {devices.data.map((d) => {
          const count = availability.data?.[d.id];
          return (
            <li key={d.id} className="device">
              <div className="device__name">
                <span className="device__model">{d.model}</span>
                <span className="device__meta">{d.brand}, {d.category}</span>
              </div>
              {signedIn && <span className={`tag${count === 0 ? ' tag--none' : ''}`}>{countText(count)}</span>}
              {canReserve && (
                <button type="button" onClick={() => reserve(d.id)} disabled={busy !== undefined || count === 0}>
                  {busy === d.id ? 'Reserving…' : 'Reserve'}
                </button>
              )}
              {problem?.modelId === d.id && <p className="device__problem" role="alert">{problem.message}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
