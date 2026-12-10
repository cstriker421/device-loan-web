import { useState } from 'react';
import { formatDate } from './api';
import type { Api, Loan } from './api';
import { useLoad } from './useLoad';

/** "Dell XPS 13" for a model id, falling back to the id while the list loads */
function useDeviceNames(api: Api) {
  const devices = useLoad(api.listDevices, [api]);
  return (modelId: string) => {
    const d = devices.data?.find((m) => m.id === modelId);
    return d ? `${d.brand} ${d.model}` : modelId;
  };
}

const STATUS_TEXT: Record<Loan['status'], string> = { reserved: 'Ready to collect', collected: 'On loan', returned: 'Returned' };

/** A student's own loans */
export function MyLoans({ api }: { api: Api }) {
  const loans = useLoad(api.listLoans, [api]);
  const nameOf = useDeviceNames(api);
  return (
    <section aria-labelledby="mine-heading">
      <h2 id="mine-heading">My loans</h2>
      {loans.error && <p className="notice notice--error" role="alert">Your loans could not be loaded: {loans.error}</p>}
      {loans.data?.length === 0 && <p className="lede">You have no loans yet. Reserve a device from the Devices tab.</p>}
      <ul className="loans">
        {loans.data?.map((loan) => (
          <li key={loan.id} className={`loan loan--${loan.status}`}>
            <span className="loan__status">{STATUS_TEXT[loan.status]}</span>
            <span>{nameOf(loan.modelId)}, unit {loan.deviceId}</span>
            <span>{loan.status === 'returned' ? `Returned ${formatDate(loan.returnedAt!)}` : `Due back ${formatDate(loan.dueAt)}`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Staff view: hand reserved devices over, take loaned devices back */
export function LoanDesk({ api }: { api: Api }) {
  const loans = useLoad(api.listLoans, [api]);
  const nameOf = useDeviceNames(api);
  const [busy, setBusy] = useState<string | undefined>();
  const [message, setMessage] = useState<{ text: string; error: boolean } | undefined>();

  async function act(loan: Loan) {
    setBusy(loan.id);
    setMessage(undefined);
    try {
      const updated = loan.status === 'reserved' ? await api.collect(loan.id) : await api.giveBack(loan.id);
      setMessage({ text: updated.status === 'collected' ? `Handed over unit ${updated.deviceId}.` : `Took back unit ${updated.deviceId}.`, error: false });
      await loans.reload();
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <section aria-labelledby="desk-heading">
      <h2 id="desk-heading">Loan desk</h2>
      <p className="lede">Hand over a reserved device when the student collects it, and take it back when it is returned.</p>
      {message && <p className={`notice${message.error ? ' notice--error' : ''}`} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {loans.error && <p className="notice notice--error" role="alert">Loans could not be loaded: {loans.error}</p>}
      {loans.data?.length === 0 && <p className="lede">No devices are reserved or out on loan.</p>}
      <ul className="loans">
        {loans.data?.map((loan) => (
          <li key={loan.id} className={`loan loan--${loan.status}`}>
            <span className="loan__status">{STATUS_TEXT[loan.status]}</span>
            <span>{nameOf(loan.modelId)}, unit {loan.deviceId}</span>
            <span>Due back {formatDate(loan.dueAt)}</span>
            <button type="button" onClick={() => act(loan)} disabled={busy !== undefined}>
              {busy === loan.id ? 'Saving…' : loan.status === 'reserved' ? 'Hand over' : 'Take back'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
