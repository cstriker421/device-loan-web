import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Devices } from './Devices';
import { LoanDesk, MyLoans } from './Loans';
import { ApiError } from './api';
import type { Api, Loan } from './api';

afterEach(cleanup);

const devices = [
  { id: 'dm-001', brand: 'Dell', model: 'XPS 13', category: 'laptop' },
  { id: 'dm-002', brand: 'Apple', model: 'iPad', category: 'tablet' },
];
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'loan-1', deviceId: 'dm-001-u1', modelId: 'dm-001', studentId: 'auth0|alice', status: 'reserved',
  reservedAt: '2026-12-10T09:00:00Z', dueAt: '2026-12-12T09:00:00Z', ...over,
});

function fakeApi(over: Partial<Api> = {}): Api {
  return {
    listDevices: vi.fn(async () => devices),
    getAvailability: vi.fn(async () => ({ 'dm-001': 3, 'dm-002': 0 })),
    reserve: vi.fn(async () => loan()),
    listLoans: vi.fn(async () => [loan()]),
    collect: vi.fn(async () => loan({ status: 'collected' })),
    giveBack: vi.fn(async () => loan({ status: 'returned', returnedAt: '2026-12-11T09:00:00Z' })),
    ...over,
  };
}

describe('Devices', () => {
  it('should list devices for anyone, without counts or reserve buttons', async () => {
    const api = fakeApi();
    render(<Devices api={api} signedIn={false} canReserve={false} />);
    expect(await screen.findByText('XPS 13')).toBeTruthy();
    expect(screen.queryByText('3 free')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reserve' })).toBeNull();
    expect(api.getAvailability).not.toHaveBeenCalled();
  });

  it('should show free counts to signed-in users, and disable reserving a model with none free', async () => {
    render(<Devices api={fakeApi()} signedIn canReserve />);
    expect(await screen.findByText('3 free')).toBeTruthy();
    expect(screen.getByText('None free')).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Reserve' }) as HTMLButtonElement[];
    expect(buttons.map((b) => b.disabled)).toEqual([false, true]);
  });

  it('should show "Count unavailable" when the Loan Service could not be asked', async () => {
    render(<Devices api={fakeApi({ getAvailability: vi.fn(async () => ({ 'dm-001': null, 'dm-002': null })) })} signedIn canReserve />);
    expect((await screen.findAllByText('Count unavailable')).length).toBe(2);
  });

  it('should reserve and show the due date on a loan slip', async () => {
    const api = fakeApi();
    render(<Devices api={api} signedIn canReserve />);
    await screen.findByText('3 free');
    fireEvent.click(screen.getAllByRole('button', { name: 'Reserve' })[0]);
    expect(await screen.findByText('Reserved: Dell XPS 13')).toBeTruthy();
    expect(api.reserve).toHaveBeenCalledWith('dm-001', expect.any(String));
  });

  it('should reuse the same idempotency key when a failed reservation is retried', async () => {
    const reserve = vi.fn()
      .mockRejectedValueOnce(new ApiError(0, 'network_error', 'The service could not be reached.'))
      .mockResolvedValueOnce(loan());
    render(<Devices api={fakeApi({ reserve })} signedIn canReserve />);
    await screen.findByText('3 free');
    fireEvent.click(screen.getAllByRole('button', { name: 'Reserve' })[0]);
    expect(await screen.findByText('The service could not be reached.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Reserve' })[0]);
    await screen.findByText('Reserved: Dell XPS 13');
    expect(reserve.mock.calls[0][1]).toBe(reserve.mock.calls[1][1]);
  });
});

describe('Loans', () => {
  it('should show a student their loans with the due date', async () => {
    render(<MyLoans api={fakeApi()} />);
    expect(await screen.findByText('Ready to collect')).toBeTruthy();
    expect(await screen.findByText('Dell XPS 13, unit dm-001-u1')).toBeTruthy();
    expect(screen.getByText(/Due back/)).toBeTruthy();
  });

  it('should let staff hand over a reserved device and refresh the list', async () => {
    const api = fakeApi();
    render(<LoanDesk api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hand over' }));
    expect(await screen.findByText('Handed over unit dm-001-u1.')).toBeTruthy();
    expect(api.collect).toHaveBeenCalledWith('loan-1');
    expect(api.listLoans).toHaveBeenCalledTimes(2);
  });

  it('should show the service message when an action is refused', async () => {
    const api = fakeApi({ collect: vi.fn(async () => { throw new ApiError(409, 'invalid_state', 'The loan is returned, so it cannot be collected.'); }) });
    render(<LoanDesk api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hand over' }));
    expect(await screen.findByText('The loan is returned, so it cannot be collected.')).toBeTruthy();
  });
});
