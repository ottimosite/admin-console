import { useCallback, useEffect, useState } from 'react'
import './admin-audit-inbox.css'

export interface PaidAuditRequest {
  id: string
  workspace_id: string
  website_id: string | null
  target_url: string
  max_pages: number
  status: 'paid'
  amount_total: number
  currency: 'gbp'
  paid_at: string | null
  created_at: string
}

export interface AdminAuditInboxProps { endpoint?: string }
interface DecisionDialog { request: PaidAuditRequest; decision: 'approve' | 'reject' }
const DEFAULT_ENDPOINT = '/.netlify/functions/admin-audit-requests'

function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100)
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

function safeTarget(value: string): { href: string; label: string } | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return { href: url.href, label: url.hostname }
  } catch {
    return null
  }
}

export function AdminAuditInbox({ endpoint = DEFAULT_ENDPOINT }: AdminAuditInboxProps) {
  const [requests, setRequests] = useState<PaidAuditRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [dialog, setDialog] = useState<DecisionDialog>()
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      const response = await fetch(endpoint, { credentials: 'include', headers: { accept: 'application/json' } })
      if (response.status === 401 || response.status === 403) throw new Error('You need administrator access to view paid audit requests.')
      if (!response.ok) throw new Error('We could not load paid audit requests.')
      const payload = await response.json() as { requests?: PaidAuditRequest[] }
      setRequests(Array.isArray(payload.requests) ? payload.requests : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not load paid audit requests.')
    } finally {
      setLoading(false)
    }
  }, [endpoint])

  useEffect(() => { void load() }, [load])

  async function submitDecision() {
    if (!dialog || busy) return
    setBusy(true)
    setError(undefined)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          requestId: dialog.request.id,
          decision: dialog.decision,
          ...(dialog.decision === 'reject' && reason.trim() ? { reason: reason.trim() } : {}),
        }),
      })
      if (response.status === 409) throw new Error('This request has already changed. Refreshing the inbox.')
      if (!response.ok) throw new Error('The decision could not be saved. Please try again.')
      setNotice(dialog.decision === 'approve' ? 'The paid audit was approved and queued.' : 'The paid audit was rejected.')
      setDialog(undefined)
      setReason('')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The decision could not be saved.')
      if (cause instanceof Error && cause.message.startsWith('This request has already changed.')) await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ottimo-admin-inbox" aria-labelledby="ottimo-admin-inbox-title">
      <header className="ottimo-admin-inbox__header">
        <div>
          <span className="eyebrow">Paid audit review</span>
          <h2 id="ottimo-admin-inbox-title">Requests awaiting approval</h2>
          <p>Payment is verified before a request appears here. Approving it creates work for an audit worker.</p>
        </div>
        <button className="ottimo-admin-inbox__refresh" type="button" onClick={() => void load()} disabled={loading}>
          Refresh requests
        </button>
      </header>

      {error && <div className="ottimo-admin-inbox__alert" role="alert">{error}</div>}
      {notice && <div className="ottimo-admin-inbox__notice" role="status">{notice}</div>}

      {loading ? <p className="ottimo-admin-inbox__empty" role="status">Loading requests…</p> : requests.length === 0 ? (
        <div className="ottimo-admin-inbox__empty"><h2>No requests awaiting approval</h2><p>New paid audit requests will appear here after payment is confirmed.</p></div>
      ) : (
        <div className="ottimo-admin-inbox__table-wrap">
          <table className="ottimo-admin-inbox__table">
            <thead><tr><th scope="col">Website</th><th scope="col">Pages</th><th scope="col">Payment</th><th scope="col">Paid</th><th scope="col"><span className="ottimo-admin-inbox__sr-only">Actions</span></th></tr></thead>
            <tbody>{requests.map(item => {
              const target = safeTarget(item.target_url)
              return (
                <tr key={item.id}>
                  <td>
                    {target ? <a href={target.href} target="_blank" rel="noreferrer">{target.label}</a> : <span>Invalid website URL</span>}
                    <span className="ottimo-admin-inbox__subtext">{item.target_url}</span>
                  </td>
                  <td>Up to {item.max_pages}</td>
                  <td>{formatCurrency(item.amount_total, item.currency)}</td>
                  <td>{formatDate(item.paid_at)}</td>
                  <td className="ottimo-admin-inbox__actions">
                    <button type="button" onClick={() => setDialog({ request: item, decision: 'approve' })}>Approve</button>
                    <button type="button" className="ottimo-admin-inbox__reject" onClick={() => setDialog({ request: item, decision: 'reject' })}>Reject</button>
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      )}

      {dialog && <div className="ottimo-admin-inbox__backdrop" role="presentation">
        <section className="ottimo-admin-inbox__dialog" role="dialog" aria-modal="true" aria-labelledby="ottimo-admin-decision-title">
          <h2 id="ottimo-admin-decision-title">{dialog.decision === 'approve' ? 'Approve this paid audit?' : 'Reject this paid audit?'}</h2>
          <p>{safeTarget(dialog.request.target_url)?.label ?? 'Website'} · up to {dialog.request.max_pages} pages · {formatCurrency(dialog.request.amount_total, dialog.request.currency)}</p>
          {dialog.decision === 'reject' && <label>Reason (optional)<textarea value={reason} maxLength={500} onChange={event => setReason(event.target.value)} rows={3} /></label>}
          <div className="ottimo-admin-inbox__dialog-actions">
            <button type="button" onClick={() => { setDialog(undefined); setReason('') }} disabled={busy}>Cancel</button>
            <button type="button" onClick={() => void submitDecision()} disabled={busy}>{busy ? 'Saving…' : dialog.decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}</button>
          </div>
        </section>
      </div>}
    </section>
  )
}