import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface MailTemplate {
  id: string;
  key: string;
  name: string;
  subject: string;
  body: string;
}

interface MailDesk {
  replyTo: string;
  templates: MailTemplate[];
  senderReady: boolean;
  missing: string[];
}

export function MailPage() {
  const [desk, setDesk] = useState<MailDesk | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [drafts, setDrafts] = useState<Record<string, { subject: string; body: string }>>({});
  const [custom, setCustom] = useState({ to: '', subject: '', body: '' });

  const load = async () => {
    const response = await apiFetch('/api/v1/mail');
    if (!response.ok) {
      setError('Mail could not be loaded');
      return;
    }
    const data = await response.json() as MailDesk;
    setDesk(data);
    setReplyTo(data.replyTo);
    setDrafts(Object.fromEntries(data.templates.map((template) => [template.key, { subject: template.subject, body: template.body }])));
  };

  useEffect(() => {
    void load();
  }, []);

  const saveReply = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/mail/reply-to', {
      method: 'PUT',
      body: JSON.stringify({ replyTo }),
    });
    if (!response.ok) {
      setError('The reply address could not be saved');
      return;
    }
    setNotice('Reply address saved.');
    await load();
  };

  const saveTemplate = async (key: string) => {
    setError('');
    setNotice('');
    const draft = drafts[key];
    const response = await apiFetch(`/api/v1/mail/templates/${key}`, {
      method: 'PUT',
      body: JSON.stringify(draft),
    });
    if (!response.ok) {
      setError('That outgoing mail could not be saved');
      return;
    }
    setNotice('Outgoing mail saved.');
    await load();
  };

  const sendCustom = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/mail/send', {
      method: 'POST',
      body: JSON.stringify(custom),
    });
    const data = await response.json().catch(() => ({})) as { errors?: string[]; message?: string };
    if (!response.ok) {
      if (typeof data.message === 'string' && data.message.includes('RESEND_')) {
        setError(data.message);
      } else if (Array.isArray(data.errors) && data.errors.length > 0) {
        setError(`Sending is stopped. Missing ${data.errors.join(' and ')}.`);
      } else {
        setError('The message could not be sent');
      }
      return;
    }
    setNotice('Message sent.');
  };

  if (!desk && !error) return <PageSkeleton label="Opening mail" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Guests</div>
          <h1 className="page-title">Mail</h1>
          <p className="page-lead">Edit outgoing mail, set the reply address, and send a custom message.</p>
        </div>
      </div>

      {desk && !desk.senderReady && (
        <div className="banner-error mt-4" role="status">
          Sending is stopped until {desk.missing.join(' and ')} {desk.missing.length === 1 ? 'is' : 'are'} set.
        </div>
      )}
      {error && <div className="banner-error mt-4" role="alert">{error}</div>}
      {notice && <output className="banner-ok mt-4 block">{notice}</output>}

      <section className="card mt-6">
        <h2 className="text-lg font-semibold">Reply address</h2>
        <form className="mt-4 flex flex-wrap gap-3" onSubmit={(event) => void saveReply(event)}>
          <label className="block min-w-64 flex-1 text-sm">Replies go to
            <input className="input mt-1" type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} required />
          </label>
          <button className="btn btn-primary self-end" type="submit">Save reply address</button>
        </form>
      </section>

      {(desk?.templates ?? []).map((template) => (
        <section className="card mt-6" key={template.key}>
          <h2 className="text-lg font-semibold">{template.name}</h2>
          <label className="mt-4 block text-sm">Subject
            <input
              className="input mt-1"
              value={drafts[template.key]?.subject ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [template.key]: { ...drafts[template.key], subject: e.target.value } })}
            />
          </label>
          <label className="mt-3 block text-sm">Message
            <textarea
              className="input mt-1"
              rows={5}
              value={drafts[template.key]?.body ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [template.key]: { ...drafts[template.key], body: e.target.value } })}
            />
          </label>
          <button className="btn mt-3" type="button" onClick={() => void saveTemplate(template.key)}>Save outgoing mail</button>
        </section>
      ))}

      <section className="card mt-6">
        <h2 className="text-lg font-semibold">Custom message</h2>
        <form className="mt-4 grid gap-3" onSubmit={(event) => void sendCustom(event)}>
          <label className="block text-sm">To
            <input className="input mt-1" type="email" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} required />
          </label>
          <label className="block text-sm">Subject
            <input className="input mt-1" value={custom.subject} onChange={(e) => setCustom({ ...custom, subject: e.target.value })} required />
          </label>
          <label className="block text-sm">Message
            <textarea className="input mt-1" rows={5} value={custom.body} onChange={(e) => setCustom({ ...custom, body: e.target.value })} required />
          </label>
          <button className="btn btn-primary" type="submit">Send custom message</button>
        </form>
      </section>
    </div>
  );
}
